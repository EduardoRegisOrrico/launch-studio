/**
 * Starts the studio for a chat app on this computer, over stdio. Claude Desktop runs this file from
 * the packed extension (scripts/desktop/pack.mjs), with its own Node.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { ROOT } from "../lib/studio.mjs";
import { openFolder } from "./files.mjs";
import { projectReader } from "./projects.mjs";
import { createRenderer, removeLeftovers } from "./render.mjs";
import { createServer } from "./tools.mjs";

// The chat app reads stdout as messages, so everything else has to go to stderr.
console.log = console.info = console.debug = console.error;

/** A setting the person left empty can arrive as its placeholder. */
const setting = (name) => (/^\s*(\$\{.*\})?\s*$/.test(process.env[name] ?? "") ? undefined : process.env[name].trim());

const home = setting("LAUNCH_STUDIO_FOLDER") ?? path.join(os.homedir(), process.platform === "darwin" ? "Movies" : "Videos", "Launch Studio");
const cacheDir = setting("LAUNCH_STUDIO_CACHE") ?? path.join(os.homedir(), process.platform === "darwin" ? "Library/Caches" : process.platform === "win32" ? "AppData/Local" : ".cache", "launch-studio");
fs.mkdirSync(cacheDir, { recursive: true });
removeLeftovers(cacheDir);
if (fs.existsSync(path.join(ROOT, "bundle"))) {
  // Remotion keeps its browser next to the nearest package.json. Here it survives an update of the extension.
  if (!fs.existsSync(path.join(cacheDir, "package.json"))) fs.writeFileSync(path.join(cacheDir, "package.json"), "{}\n");
  process.chdir(cacheDir);
} else process.chdir(ROOT);

const folder = openFolder(home);
const renderer = createRenderer({ folder, cacheDir });
const server = createServer({ folder, renderer, projects: projectReader({ key: setting("LAUNCH_STUDIO_GITHUB_KEY") }) });

let stopping = false;
const stop = async () => {
  if (stopping) return;
  stopping = true;
  await renderer.close();
  process.exit(0);
};
process.stdin.on("end", stop).on("close", stop);
process.on("SIGINT", stop).on("SIGTERM", stop);
await server.connect(new StdioServerTransport());
