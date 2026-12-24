import dns from "node:dns";
import fs from "node:fs";
import https from "node:https";
import net from "node:net";
import { pipeline } from "node:stream/promises";
import { StudioError } from "../lib/studio.mjs";

/** Addresses on this computer or its network. A link from outside has no business there. */
const PRIVATE = new net.BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 3],
]) {
  PRIVATE.addSubnet(address, prefix, "ipv4");
}
// Public IPv6 addresses all start with 2 or 3. Of those, 6to4 and NAT64-style ranges can wrap a private IPv4.
const PUBLIC_V6 = new net.BlockList();
PUBLIC_V6.addSubnet("2000::", 3, "ipv6");
const WRAPPED_V6 = new net.BlockList();
WRAPPED_V6.addSubnet("2002::", 16, "ipv6");
WRAPPED_V6.addSubnet("2001::", 32, "ipv6");

export function isPublicAddress(address) {
  if (net.isIPv4(address)) return !PRIVATE.check(address, "ipv4");
  return net.isIPv6(address) && PUBLIC_V6.check(address, "ipv6") && !WRAPPED_V6.check(address, "ipv6");
}

const refuse = (host) => new StudioError(`${host} is an address on this computer or its network, not a link to a clip.`);

/** Checked on the address the connection really uses, so a name cannot change its answer in between. */
function publicLookup(host, options, done) {
  dns.lookup(host, options, (error, found, family) => {
    if (error) return done(error);
    const addresses = Array.isArray(found) ? found.map((item) => item.address) : [found];
    if (!addresses.every(isPublicAddress)) return done(refuse(host));
    done(null, found, family);
  });
}

function open(url) {
  if (url.protocol !== "https:") throw new StudioError("The link must start with https://");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(host) && !isPublicAddress(host)) throw refuse(host);
  return new Promise((resolve, reject) => {
    https.get(url, { lookup: publicLookup, timeout: 60_000 }, resolve).on("timeout", function () {
      this.destroy(new Error("the server stopped answering"));
    }).on("error", reject);
  });
}

/** Downloads a link that came from a person or an agent. Every redirect is checked like the first link. */
export async function download(link, file, { maxBytes = 2e9 } = {}) {
  let url = new URL(link);
  for (let hop = 0; hop < 6; hop++) {
    const res = await open(url).catch((error) => {
      throw error instanceof StudioError ? error : new StudioError(`Download failed: ${error.message}`);
    });
    if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
      res.resume();
      url = new URL(res.headers.location, url);
      continue;
    }
    if (res.statusCode !== 200) {
      res.resume();
      throw new StudioError(`Download failed: HTTP ${res.statusCode}. The link may have expired; get a new one from the provider.`);
    }
    let size = 0;
    res.on("data", (chunk) => {
      if ((size += chunk.length) > maxBytes) res.destroy(new StudioError("Download stopped: the file is over 2 GB."));
    });
    await pipeline(res, fs.createWriteStream(file)).catch((error) => {
      throw error instanceof StudioError ? error : new StudioError(`Download failed: ${error.message}`);
    });
    return;
  }
  throw new StudioError("Download failed: the link redirects too many times.");
}
