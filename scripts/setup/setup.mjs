#!/usr/bin/env node
/** The guided start: this computer, accounts, spending limits, agent. Every step can be skipped or run again. */
import { spawnSync } from "node:child_process";
import { ACCOUNTS, CLIP_PROVIDERS, connectorHelp, hasKeys } from "../lib/accounts.mjs";
import { ROOT, StudioError, loadStudioEnv, localBin, readConfig, runMain, widenPath, writeConfig } from "../lib/studio.mjs";
import { askForKeys, connectAccount } from "./accounts.mjs";
import { ask, choose, interactive } from "./ask.mjs";
import { connectAgents } from "./connect.mjs";
import { checkComputer, hasRenderBrowser, printChecks } from "./doctor.mjs";

async function askDollars(text, fallback) {
  for (;;) {
    const amount = Number((await ask(text, String(fallback))).replace(/^\$/, "").replace(",", "."));
    if (amount >= 0) return amount;
    console.log("Type an amount in dollars, like 2 or 2.50.");
  }
}

widenPath();
await runMain(async () => {
  if (!interactive()) {
    throw new StudioError("setup asks questions and takes keys, so a person runs it in a terminal: pnpm launch setup\nAn agent can run: pnpm launch doctor, and pnpm launch connect --yes");
  }
  loadStudioEnv();

  console.log("Launch Studio setup\n\n1. This computer");
  if (!printChecks(checkComputer())) throw new StudioError("\nFix what is missing, then run setup again.");
  if (!hasRenderBrowser()) {
    console.log("\nDownloading the browser that renders videos (once)...");
    spawnSync(localBin("remotion"), ["browser", "ensure"], { cwd: ROOT, stdio: "inherit" });
  }

  writeConfig({
    language: await choose("2. Language of the placeholder text in new videos", [
      ["en", "English"],
      ["pt-BR", "Português"],
    ]),
  });

  console.log("\n3. Accounts. All optional: videos render without any of them, and there is a free voice.");
  for (const account of Object.values(ACCOUNTS)) {
    const saved = hasKeys(account);
    const how = await choose(`${account.name} makes ${account.makes}.${saved ? " A key is already saved." : ""}`, [
      ["skip", saved ? "Keep it as it is" : "Skip"],
      ["key", "Use an API key (the studio generates by itself, billed by the API)"],
      ["connector", "Sign in from my AI agent (uses my plan on their website)"],
    ]);
    if (how === "connector") console.log(`\n${connectorHelp(account)}`);
    if (how === "key") {
      try {
        console.log(await connectAccount(account.id, askForKeys));
      } catch (error) {
        if (!(error instanceof StudioError)) throw error;
        console.log(`${error.message}\nTo try again later: pnpm launch accounts add ${account.id}`);
      }
    }
  }

  const connected = CLIP_PROVIDERS.filter((id) => hasKeys(ACCOUNTS[id]));
  if (connected.length) {
    const { clips } = readConfig();
    const provider = connected.length === 1 ? connected[0] : await choose("Which one should make clips by default?", connected.map((id) => [id, ACCOUNTS[id].name]));
    console.log("\nSpending limits. No clip goes over these, whatever an agent asks for.");
    writeConfig({
      clips: {
        provider,
        maxUsdPerClip: await askDollars("Most a single clip may cost, in dollars", clips.maxUsdPerClip),
        maxUsdPerDay: await askDollars("Most all clips may cost in a day, in dollars", clips.maxUsdPerDay),
      },
    });
  }

  console.log("\n4. Your AI agents");
  await connectAgents();

  console.log("\nSetup finished. To see the example video: pnpm studio");
});
