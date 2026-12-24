import fs from "node:fs";
import path from "node:path";
import { ROOT, StudioError, readConfig } from "./studio.mjs";

/**
 * Every paid clip, as JSON lines. Local and gitignored. A clip is written down before it is
 * ordered, at the most it can cost; later lines with the same id replace that amount.
 */
const ledger = (root) => path.join(root, ".launch-studio", "spend.jsonl");
const day = (date) => new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);

function entries(root) {
  if (!fs.existsSync(ledger(root))) return [];
  const byId = new Map();
  const lines = fs.readFileSync(ledger(root), "utf8").split("\n").filter(Boolean);
  lines.map((line) => JSON.parse(line)).forEach((entry, index) => byId.set(entry.id ?? index, entry));
  return [...byId.values()];
}

function write(entry, root) {
  fs.mkdirSync(path.dirname(ledger(root)), { recursive: true });
  fs.appendFileSync(ledger(root), `${JSON.stringify(entry)}\n`);
}

/** Dollars counted against today's limit. `except` leaves one clip out. */
export function spentToday(root = ROOT, { now = new Date(), except } = {}) {
  return entries(root)
    .filter((entry) => day(new Date(entry.at)) === day(now) && !(except && entry.id === except))
    .reduce((sum, entry) => sum + entry.usd, 0);
}

export const dollars = (usd) => `$${usd.toFixed(2)}`;

/** The most clip `id` may really cost: the approval, or what the limits leave if that is less. */
export function spendCeiling(approvedUsd, id, root = ROOT) {
  const { maxUsdPerClip, maxUsdPerDay } = readConfig(root).clips;
  return Math.max(0, Math.min(approvedUsd, maxUsdPerClip, maxUsdPerDay - spentToday(root, { except: id })));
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

/** Only one process at a time checks the limits and writes, so two clips cannot both take the last dollars. */
function locked(root, work) {
  const lock = `${ledger(root)}.lock`;
  fs.mkdirSync(path.dirname(lock), { recursive: true });
  const giveUp = Date.now() + 10_000;
  for (;;) {
    try {
      fs.closeSync(fs.openSync(lock, "wx"));
      break;
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      if (Date.now() > giveUp) throw new StudioError(`Another clip is checking the spending limits and did not finish. If none is running, delete ${lock} and try again.`);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
    }
  }
  try {
    return work();
  } finally {
    fs.rmSync(lock, { force: true });
  }
}

/** Checks the limits and sets the money aside in one step, before anything is ordered. */
export function reserveSpend({ id, provider, model, video, usd, approvedUsd }, root = ROOT) {
  locked(root, () => {
    checkSpend({ usd, approvedUsd }, root);
    write({ id, at: new Date().toISOString(), provider, model, video, usd }, root);
  });
}

/** Replaces the amount set aside for a clip with what it really costs. 0 means it was not charged. */
export function settleSpend(id, usd, root = ROOT) {
  const entry = entries(root).find((item) => item.id === id);
  if (entry && entry.usd !== usd) write({ ...entry, usd }, root);
}
