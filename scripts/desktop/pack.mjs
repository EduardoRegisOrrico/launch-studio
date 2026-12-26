/**
 * Packs the studio into one file, out/launch-studio.mcpb, that a person adds to Claude Desktop with
 * a double click. Everything is inside except the browser it draws with, which it downloads once.
 *
 *   pnpm desktop:pack
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";
import { ROOT, VERSION } from "../lib/studio.mjs";
import { KEY_PAGE } from "./projects.mjs";
import { buildBundle } from "./render.mjs";

const PACKER = "@anthropic-ai/mcpb@2.1.2";
const FILES = ["scripts/desktop", "scripts/lib/studio.mjs", "scripts/mastering.json", "src/components/storyboard/schema.mjs", "src/components/storyboard/sounds.mjs", "LICENSE", "THIRD_PARTY.md"];
const PACKAGES = ["@modelcontextprotocol/sdk", "@remotion/renderer", "react", "react-dom", "tailwindcss", "zod"];
/** The part of Remotion that is made for one kind of computer. All of them go in, so there is one file for everyone. */
const COMPUTERS = ["darwin-arm64", "darwin-x64", "win32-x64-msvc", "linux-x64-gnu", "linux-arm64-gnu"];
/** Only needed to write code against these packages, not to run them. */
const LEFT_OUT = ["*.d.ts", "*.d.mts", "*.d.cts", "node_modules/zod/src", "node_modules/.bin", "scripts/desktop/pack.mjs", "scripts/desktop/chat.mjs", "scripts/desktop/chat.md"];

const run = (command, args, cwd) => execFileSync(command, args, { cwd, stdio: ["ignore", "inherit", "inherit"], shell: process.platform === "win32" });
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const installed = (name) => read(path.join(ROOT, "node_modules", name, "package.json")).version;

const stage = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "launch-studio-pack-"));
const at = (...parts) => path.join(stage, ...parts);

async function drawIcon() {
  const browser = await openBrowser("chrome", { logLevel: "error" });
  try {
    const shared = { serveUrl: at("bundle"), puppeteerInstance: browser, inputProps: { svg: fs.readFileSync(path.join(ROOT, "public/brands/launch-studio/logo-mark.svg"), "utf8") } };
    await renderStill({ ...shared, composition: await selectComposition({ ...shared, id: "Icon" }), output: at("icon.png"), imageFormat: "png" });
  } finally {
    await browser.close({ silent: true });
  }
}

/** Remotion writes down where the video code was built, and source maps name every folder. That has no place in a file for everyone. */
function removeTraces() {
  const page = at("bundle", "index.html");
  fs.writeFileSync(page, fs.readFileSync(page, "utf8").replace(/(remotion_(?:cwd|projectName) = )"(?:[^"\\]|\\.)*"/g, '$1"launch-studio"'));
  // The packer leaves out every source map, so Remotion must not find a reference to one.
  const code = at("bundle", "bundle.js");
  fs.writeFileSync(code, fs.readFileSync(code, "utf8").replace(/\/\/[#@] ?sourceMappingURL=[^\s'"]+\s*$/gm, ""));
  const traces = [os.homedir(), ROOT, stage].flatMap((dir) => [dir, dir.replaceAll("\\", "\\\\")]);
  for (const entry of fs.readdirSync(stage, { recursive: true, withFileTypes: true })) {
    const file = path.join(entry.parentPath, entry.name);
    if (file.endsWith(".map")) fs.rmSync(file);
    else if (entry.isFile() && traces.some((trace) => fs.readFileSync(file).includes(trace))) throw new Error(`${path.relative(stage, file)} contains a folder of this computer.`);
  }
}

/** Starts the packed studio once. It proves that nothing is missing, and says which tools it has. */
async function askForTools() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "launch-studio-pack-home-"));
  const client = new Client({ name: "pack", version: VERSION });
  try {
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [at("scripts/desktop/start.mjs")], env: { HOME: home, USERPROFILE: home, LAUNCH_STUDIO_FOLDER: path.join(home, "Videos"), LAUNCH_STUDIO_CACHE: path.join(home, "cache") } }));
    return (await client.listTools()).tools.map(({ name, description }) => ({ name, description }));
  } finally {
    await client.close();
    fs.rmSync(home, { recursive: true, force: true });
  }
}

const manifest = (tools) => ({
  manifest_version: "0.3",
  name: "launch-studio",
  display_name: "Launch Studio",
  version: VERSION,
  description: "Make a launch video for your product by asking for it. It uses your project's own design.",
  long_description:
    "Tell Claude which project the video is for: a folder on this computer or a GitHub address. Launch Studio reads its colors, fonts, logo and screens, shows you pictures of the plan, and makes the finished MP4 with sound on this computer.\n\nThe first time, it downloads the browser it draws with, about 100 MB. Videos are made with Remotion, which is free for people and companies of up to 3; larger companies need a license from remotion.dev.",
  author: { name: "The Launch Studio authors" },
  repository: { type: "git", url: "https://github.com/EduardoRegisOrrico/launch-studio" },
  license: "MIT",
  icon: "icon.png",
  keywords: ["video", "launch", "changelog", "product"],
  server: {
    type: "node",
    entry_point: "scripts/desktop/start.mjs",
    mcp_config: {
      command: "node",
      args: ["${__dirname}/scripts/desktop/start.mjs"],
      env: { LAUNCH_STUDIO_FOLDER: "${user_config.folder}", LAUNCH_STUDIO_GITHUB_KEY: "${user_config.github_key}" },
    },
  },
  user_config: {
    folder: { type: "directory", title: "Where to save videos (optional)", description: "Leave it empty to use a Launch Studio folder in Movies on a Mac, or in Videos on Windows and Linux.", required: false },
    github_key: { type: "string", title: "GitHub key for private projects (optional)", description: `Not needed for public projects or folders on this computer. Make a read-only key at ${KEY_PAGE}`, sensitive: true, required: false },
  },
  tools,
  tools_generated: true, // one more appears with a GitHub key
  compatibility: { platforms: ["darwin", "win32", "linux"], runtimes: { node: ">=20" } },
});

try {
  console.log("1/4  Copying the studio and its packages");
  for (const file of FILES) fs.cpSync(path.join(ROOT, file), at(file), { recursive: true });
  const versions = Object.fromEntries(PACKAGES.map((name) => [name, installed(name)]));
  for (const computer of COMPUTERS) versions[`@remotion/compositor-${computer}`] = versions["@remotion/renderer"];
  fs.writeFileSync(at("package.json"), JSON.stringify({ name: "launch-studio", version: VERSION, private: true, type: "module", license: "MIT", dependencies: versions }, null, 2));
  // --force, because most of these computers are not this one.
  run("npm", ["install", "--force", "--ignore-scripts", "--no-audit", "--no-fund", "--no-package-lock", "--loglevel=error"], stage);

  console.log("2/4  Building the video code");
  await buildBundle(at("bundle"));
  await drawIcon();

  console.log("3/4  Starting it once");
  createRequire(at("package.json")).resolve("tailwindcss/index.css");
  fs.writeFileSync(at("manifest.json"), JSON.stringify(manifest(await askForTools()), null, 2));
  fs.writeFileSync(at(".mcpbignore"), LEFT_OUT.join("\n"));
  removeTraces();

  console.log("4/4  Packing");
  const file = path.join(ROOT, "out", "launch-studio.mcpb");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  run("npx", ["--yes", PACKER, "pack", stage, file], stage);
  console.log(`\n${file}\n${(fs.statSync(file).size / 1e6).toFixed(0)} MB. Double-click it to add it to Claude Desktop.`);
} finally {
  fs.rmSync(stage, { recursive: true, force: true });
}
