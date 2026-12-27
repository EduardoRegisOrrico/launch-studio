#!/usr/bin/env node
/** Checks what the studio needs on this computer. Usage: pnpm launch doctor [--online] */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spentToday } from "../lib/spend.mjs";
import { ROOT, localBin, readConfig, runMain } from "../lib/studio.mjs";
import { isInstalled as hasFreeVoice } from "../voice/engine.mjs";
import { printAccounts } from "./accounts.mjs";

const has = (command) => spawnSync(command, ["-version"], { stdio: "ignore" }).status === 0;

/** Remotion renders with a browser of its own, which it downloads the first time it is needed. */
export const hasRenderBrowser = () => {
  const dir = path.join(ROOT, "node_modules/.remotion/chrome-headless-shell");
  return fs.existsSync(dir) && fs.readdirSync(dir).length > 0;
};

/** What stops the studio from working, each with its fix. `later` things sort themselves out. */
export function checkComputer() {
  const major = Number(process.versions.node.split(".")[0]);
  return [
    { name: `Node ${process.versions.node}`, ok: major >= 20, fix: "Install Node 20 or newer: https://nodejs.org" },
    { name: "Dependencies", ok: fs.existsSync(localBin("remotion")), fix: "Run: pnpm install" },
    { name: "ffmpeg and ffprobe", ok: has("ffmpeg") && has("ffprobe"), fix: "Install ffmpeg: https://ffmpeg.org/download.html (macOS: brew install ffmpeg)" },
    { name: "Starter sounds", ok: fs.existsSync(path.join(ROOT, "public/sfx/wood/click.wav")), fix: "Run: node scripts/audio/starter-sounds.mjs" },
    { name: "Render browser", ok: hasRenderBrowser(), later: true, fix: "The first render downloads it. To do it now: pnpm exec remotion browser ensure" },
    { name: "Free voice", ok: hasFreeVoice(), later: true, fix: "The first narration downloads it (about 150 MB)" },
  ];
}

export function printChecks(checks) {
  for (const { name, ok, later, fix } of checks) console.log(`  ${ok ? "ok     " : later ? "later  " : "MISSING"} ${name}${ok ? "" : `. ${fix}`}`);
  return checks.every(({ ok, later }) => ok || later);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await runMain(async () => {
    console.log("This computer");
    const ready = printChecks(checkComputer());
    console.log("\nAccounts (all optional)");
    const accounts = await printAccounts({ online: process.argv.includes("--online") });
    const { clips } = readConfig();
    console.log(`\nSpending on clips: up to $${clips.maxUsdPerClip} each and $${clips.maxUsdPerDay} a day. Today: $${spentToday().toFixed(2)}.`);
    if (!ready || accounts.some(({ works }) => works === false)) process.exitCode = 1;
  });
}
