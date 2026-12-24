#!/usr/bin/env node
/** Lists the video models your account can use. Usage: pnpm clip:models [--provider runway] [--input text|image] */
import { resolveClipProvider } from "../lib/accounts.mjs";
import { parseArgs, runMain } from "../lib/studio.mjs";

await runMain(async () => {
  const { flags } = parseArgs(process.argv.slice(2));
  const account = resolveClipProvider(flags.provider);
  for (const item of await account.models()) {
    if (flags.input && item.input !== flags.input) continue;
    const price = item.maxUsdPerSecond === null ? "no price listed" : `up to $${item.maxUsdPerSecond.toFixed(3)}/s`;
    console.log(`  ${item.model.padEnd(28)} from ${item.input.padEnd(6)} ${price}`);
  }
});
