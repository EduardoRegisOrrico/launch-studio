/** Models are downloaded once, on their first use, and each file has to be the one it was when the studio was written. */
import crypto from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { ROOT, StudioError, runNpm } from "./studio.mjs";

/** Saves `url` as `file`, unless it is there. `sha256` is what the file has to be. */
export async function fetchOnce(url, file, sha256) {
  if (fs.existsSync(file)) return file;
  const [name, host] = [path.basename(file), new URL(url).host];
  const res = await fetch(url).catch((error) => {
    throw new StudioError(`The download stopped: ${error.cause?.message ?? error.message}. It comes from ${host}. Run the command again.`);
  });
  if (!res.ok) throw new StudioError(`The download of ${name} failed: HTTP ${res.status} from ${host}.`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const hash = crypto.createHash("sha256");
  const temp = `${file}.part`;
  const out = fs.createWriteStream(temp);
  const size = Number(res.headers.get("content-length"));
  let done = 0;
  let told = 0;
  try {
    for await (const chunk of res.body) {
      hash.update(chunk);
      if (!out.write(chunk)) await new Promise((resolve) => out.once("drain", resolve));
      done += chunk.length;
      if (size > 1e8 && done / size >= told + 0.25) console.error(`  ${Math.round((told = Math.floor((4 * done) / size) / 4) * 100)}%`);
    }
    await new Promise((resolve, reject) => out.end((error) => (error ? reject(error) : resolve())));
    if (hash.digest("hex") !== sha256) throw new StudioError(`${name} is not the file it should be, so it was thrown away. Run the command again.`);
    fs.renameSync(temp, file);
  } finally {
    out.destroy();
    fs.rmSync(temp, { force: true });
  }
  return file;
}

/** What listens and what cleans: sherpa-onnx, installed outside of the studio's own packages */
export const EARS = process.env.LAUNCH_STUDIO_WORDS ?? path.join(ROOT, ".launch-studio", "words");

export function loadEars() {
  if (!fs.existsSync(path.join(EARS, "node_modules/sherpa-onnx-node"))) {
    fs.mkdirSync(EARS, { recursive: true });
    for (const file of ["package.json", "package-lock.json"]) fs.copyFileSync(path.join(ROOT, "scripts/voice/words", file), path.join(EARS, file));
    try {
      runNpm("npm", ["ci", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd: EARS, stdio: ["ignore", "ignore", "pipe"] });
    } catch (error) {
      throw new StudioError(`Could not install what listens. It comes from registry.npmjs.org.\n${String(error.stderr ?? error.message).trim().split("\n").slice(-3).join("\n")}`);
    }
  }
  return createRequire(path.join(EARS, "package.json"))("sherpa-onnx-node");
}
