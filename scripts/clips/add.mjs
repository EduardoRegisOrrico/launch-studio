#!/usr/bin/env node
/**
 * Brings a clip made elsewhere (a connector, a provider's website, a file) into a video's folder.
 * `pnpm media:clean` keeps everything in generated/, because each clip cost credits.
 *
 * Usage:
 *   pnpm clip:add --from <url|file> --video <project>/<slug> --name <clip>
 *                 --provider <name> --model <id> --prompt "..." [--credits <n>] [--force]
 */
import path from "node:path";
import { StudioError, parseArgs, runMain } from "../lib/studio.mjs";
import { importClip } from "./library.mjs";

const REQUIRED = ["from", "video", "name", "provider", "model", "prompt"];

await runMain(async () => {
  const { flags } = parseArgs(process.argv.slice(2));
  const missing = REQUIRED.filter((key) => typeof flags[key] !== "string");
  if (missing.length) {
    throw new StudioError(
      `Missing: ${missing.map((key) => `--${key}`).join(", ")}\n` +
        'Usage: pnpm clip:add --from <url|file> --video <project>/<slug> --name <clip> --provider <name> --model <id> --prompt "..." [--credits <n>] [--force]',
    );
  }
  const { provider, model, prompt } = flags;
  console.log(
    await importClip({
      from: /^https?:\/\//.test(flags.from) ? flags.from : path.resolve(flags.from),
      video: flags.video,
      name: flags.name,
      origin: { provider, model, prompt, ...(flags.credits !== undefined ? { credits: Number(flags.credits) } : {}) },
      force: Boolean(flags.force),
    }),
  );
});
