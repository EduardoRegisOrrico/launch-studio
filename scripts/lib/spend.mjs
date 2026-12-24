import fs from "node:fs";
import path from "node:path";
import { ROOT, StudioError, readConfig } from "./studio.mjs";

/** Every paid clip, one JSON line each. Local and gitignored. */
const ledger = (root) => path.join(root, ".launch-studio", "spend.jsonl");
const day = (date) => new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);

export function spentToday(root = ROOT, now = new Date()) {
  if (!fs.existsSync(ledger(root))) return 0;
  return fs
    .readFileSync(ledger(root), "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line))
    .filter((entry) => day(new Date(entry.at)) === day(now))
    .reduce((sum, entry) => sum + entry.usd, 0);
}

export function recordSpend({ provider, model, video, usd }, root = ROOT) {
  fs.mkdirSync(path.dirname(ledger(root)), { recursive: true });
  fs.appendFileSync(ledger(root), `${JSON.stringify({ at: new Date().toISOString(), provider, model, video, usd })}\n`);
}

export const dollars = (usd) => `$${usd.toFixed(2)}`;

/** The most a clip may really cost: the approval, or what the limits leave if that is less. */
export function spendCeiling(approvedUsd, root = ROOT) {
  const { maxUsdPerClip, maxUsdPerDay } = readConfig(root).clips;
  return Math.max(0, Math.min(approvedUsd, maxUsdPerClip, maxUsdPerDay - spentToday(root)));
}

/** Throws unless a clip that may cost `usd` fits the approval and both limits. */
export function checkSpend({ usd, approvedUsd }, root = ROOT) {
  const { maxUsdPerClip, maxUsdPerDay } = readConfig(root).clips;
  if (!(approvedUsd > 0)) throw new StudioError("Generating needs an approved amount in dollars.");
  if (usd > approvedUsd + 1e-9) {
    throw new StudioError(`This clip can cost ${dollars(usd)}, more than the ${dollars(approvedUsd)} approved. Nothing was generated.`);
  }
  if (usd > maxUsdPerClip) {
    throw new StudioError(`This clip can cost ${dollars(usd)}, over the limit of ${dollars(maxUsdPerClip)} per clip. Change clips.maxUsdPerClip in studio.config.json to allow it.`);
  }
  const today = spentToday(root);
  if (today + usd > maxUsdPerDay + 1e-9) {
    throw new StudioError(`Clips cost ${dollars(today)} today, and this one can cost ${dollars(usd)}: over the limit of ${dollars(maxUsdPerDay)} per day. Change clips.maxUsdPerDay in studio.config.json to allow it.`);
  }
}
