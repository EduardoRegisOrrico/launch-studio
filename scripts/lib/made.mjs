/** The two files beside every sound that was made: what it was made from, and when each word is said. */
import crypto from "node:crypto";
import fs from "node:fs";

const beside = (sound, ending) => sound.replace(/\.[^.]+$/, "") + ending;
export const metaPathFor = (sound) => beside(sound, ".meta.json");
export const captionsPathFor = (sound) => beside(sound, ".captions.json");

export const hashPayload = (value) => crypto.createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 16);

/** The same request for the same file is made once. */
export function isCacheHit(sound, hash, force) {
  if (force || !fs.existsSync(sound) || !fs.existsSync(metaPathFor(sound))) return false;
  try {
    return JSON.parse(fs.readFileSync(metaPathFor(sound), "utf8")).hash === hash;
  } catch {
    return false;
  }
}
