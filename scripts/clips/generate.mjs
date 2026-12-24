#!/usr/bin/env node
/**
 * Generates a video clip with the person's own Runway or Higgsfield API key.
 *
 * Without --approve-usd it only prints the price. With it, the clip is generated if the price
 * fits the approval and the limits in studio.config.json. Before anything is paid, a
 * <name>.pending.json is written next to the clip: running the same command again picks that
 * request up instead of paying for a second one.
 *
 * Usage:
 *   pnpm clip:generate --video <project>/<slug> --name <clip> --prompt "..."
 *                      [--image <png|jpg|https url>] [--seconds 5] [--aspect 16:9]
 *                      [--provider runway|higgsfield] [--model <id>] [--sound]
 *                      [--param key=value ...] [--approve-usd <n>] [--force]
 */
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveClipProvider } from "../lib/accounts.mjs";
import { dollars, reserveSpend, settleSpend, spendCeiling } from "../lib/spend.mjs";
import { StudioError, parseArgs, readConfig, relative, runMain } from "../lib/studio.mjs";
import { IMAGE_TYPES, sleep } from "../providers/http.mjs";
import { assertFree, clipPaths, importClip } from "./library.mjs";

const WAIT_LIMIT_MS = 30 * 60_000;
const pollMs = () => Number(process.env.LAUNCH_STUDIO_POLL_MS ?? 5000);

/** Fields the studio fills in and prices. Extra params may not replace them, or the price shown would be for another clip. */
const OWN_FIELDS = {
  model: "model",
  prompt: "prompt",
  promptText: "prompt",
  promptImage: "image",
  image_url: "image",
  duration: "seconds",
  ratio: "aspect",
  aspect_ratio: "aspect",
  audio: "sound",
  generate_audio: "sound",
  sound: "sound",
};

/** Checks and completes what the person or agent asked for. */
export function normalizeRequest(input) {
  const account = resolveClipProvider(input.provider);
  const prompt = String(input.prompt ?? "").trim();
  if (!prompt) throw new StudioError('A clip needs a prompt: --prompt "..."');
  const seconds = Number(input.seconds ?? 5);
  if (!(seconds > 0)) throw new StudioError(`The length must be a number of seconds, got "${input.seconds}".`);
  const aspect = input.aspect ?? "16:9";
  if (!/^\d+:\d+$/.test(aspect)) throw new StudioError(`The shape must look like 16:9 or 9:16, got "${aspect}".`);
  let image = input.image;
  if (image && !/^https:\/\//.test(image)) {
    image = path.resolve(image);
    if (!IMAGE_TYPES[path.extname(image).toLowerCase()]) throw new StudioError("The image must be a PNG, JPG or WebP file, or an https link.");
    if (!fs.existsSync(image)) throw new StudioError(`No image at ${image}.`);
  }
  const params = input.params ?? {};
  const taken = Object.keys(params).find((key) => Object.hasOwn(OWN_FIELDS, key));
  if (taken) throw new StudioError(`"${taken}" cannot be an extra parameter. Use ${OWN_FIELDS[taken]} instead, so the price is right.`);
  const model = input.model ?? readConfig().clips.models[account.id];
  return { account, request: { model, prompt, seconds, aspect, image, sound: Boolean(input.sound), params } };
}

const fingerprint = (account, request) => createHash("sha256").update(JSON.stringify([account.id, request])).digest("hex").slice(0, 16);

/** The price, without sending the person's picture anywhere. */
export async function estimateClip(input) {
  const { account, request } = normalizeRequest(input);
  const { usd } = await account.prepare(request, { upload: false });
  return { provider: account.id, model: request.model, seconds: request.seconds, aspect: request.aspect, usd };
}

export async function generateClip(input, { log = console.log } = {}) {
  const { account, request } = normalizeRequest(input);
  const paths = clipPaths(input.video, input.name);
  const force = Boolean(input.force);
  const hash = fingerprint(account, request);
  const save = (state) => {
    fs.mkdirSync(paths.dir, { recursive: true });
    fs.writeFileSync(paths.pending, `${JSON.stringify(state, null, 2)}\n`);
  };

  let job = fs.existsSync(paths.pending) ? JSON.parse(fs.readFileSync(paths.pending, "utf8")) : null;
  if (job && job.hash !== hash) {
    throw new StudioError(
      `A different clip called "${input.name}" is still being made (${relative(paths.pending)}). Run its command again to collect it, pick another name, or delete that file to give it up.`,
    );
  }
  // Also true when the last run was killed while it waited for the answer.
  const sentBefore = Boolean(job);
  if (!job) {
    assertFree(paths, force);
    const prepared = await account.prepare(request);
    const id = randomUUID();
    reserveSpend({ id, provider: account.id, model: request.model, video: input.video, usd: prepared.usd, approvedUsd: input.approvedUsd });
    job = { hash, provider: account.id, ...prepared, idempotencyKey: id, startedAt: new Date().toISOString() };
    save(job);
  } else if (!job.id && !account.safeToResubmit) {
    throw new StudioError(
      `The last try was cut off while ${account.name} was answering, so the clip may already exist and be charged. Look at your ${account.name} account. If it is there, download it and use pnpm clip:add. If not, delete ${relative(paths.pending)} and try again.`,
    );
  } else {
    log(`Picking up the ${account.name} request from ${job.startedAt}. Nothing new is charged.`);
  }

  if (!job.id) {
    const expected = job.usd;
    const allowed = spendCeiling(input.approvedUsd ?? expected, job.idempotencyKey);
    let sent;
    try {
      sent = await account.submit(job, { image: request.image, idempotencyKey: job.idempotencyKey });
    } catch (error) {
      // A "no" to a second try says nothing about the first one, which may have been made and charged.
      if (sentBefore) {
        throw new StudioError(
          `${error.message}\nAn earlier try got no answer, so the clip may already exist and be charged. Run the same command again later to collect it, or look at your ${account.name} account. If it is not there, delete ${relative(paths.pending)} to give it up.`,
        );
      }
      // A clear "no" means nothing was made. Silence, a timeout or a server error means we cannot
      // know, so the money stays set aside.
      const refused = error instanceof StudioError && !error.unreachable && error.status !== 408 && !(error.status >= 500);
      if (refused) {
        settleSpend(job.idempotencyKey, 0);
        fs.rmSync(paths.pending, { force: true });
      }
      throw error;
    }
    job = { ...job, ...sent };
    save(job);
    settleSpend(job.idempotencyKey, job.usd);
    if (job.usd > expected + 1e-9 && job.usd > allowed + 1e-9) {
      // The amount stays in today's total either way: a clip that had already started is not refunded.
      const price = `${account.name} priced this clip at ${dollars(job.usd)}, more than the ${dollars(allowed)} allowed`;
      try {
        await account.cancel(job);
      } catch (error) {
        throw new StudioError(`${price}, and it could not be cancelled (${error.message}). It is probably being made and charged. Run the same command again to collect it.`);
      }
      fs.rmSync(paths.pending, { force: true });
      throw new StudioError(`${price}, so it was cancelled right away. Check your ${account.name} balance: a clip that had already started is not refunded, so it still counts toward today's limit.`);
    }
    log(`${account.name} accepted the clip (${request.model}, ${request.seconds}s, up to ${dollars(job.usd)}).`);
  }

  const deadline = Date.now() + WAIT_LIMIT_MS;
  let last;
  let misses = 0;
  for (;;) {
    let result;
    try {
      result = await account.poll(job);
      misses = 0;
    } catch (error) {
      // The clip is paid for. A dropped connection must not lose it.
      if (!(error.unreachable || error.status >= 500 || error.status === 429) || ++misses > 10) throw error;
      result = { state: "working", detail: "connection problem, trying again" };
    }
    if (result.state === "done") {
      const cost = result.usd ?? job.usd;
      settleSpend(job.idempotencyKey, cost);
      const report = await importClip({
        from: result.url,
        video: input.video,
        name: input.name,
        origin: { provider: account.id, model: request.model, prompt: request.prompt, usd: cost, requestId: job.id },
        force: true,
        fromProvider: true,
      });
      fs.rmSync(paths.pending, { force: true });
      return `${report}\nCost: ${dollars(cost)}`;
    }
    if (result.state === "failed") {
      if (result.usd !== undefined) settleSpend(job.idempotencyKey, result.usd);
      fs.rmSync(paths.pending, { force: true });
      const charge = result.usd === undefined ? "Check your account for the charge" : result.usd > 0 ? `Charged ${dollars(result.usd)}` : "Not charged";
      throw new StudioError(`${account.name} could not make the clip: ${result.reason}. ${charge}.`);
    }
    if (result.detail !== last) log(`${account.name}: ${(last = result.detail)}`);
    if (Date.now() > deadline) throw new StudioError(`${account.name} is still working after 30 minutes. Run the same command later to collect the clip.`);
    await sleep(pollMs());
  }
}

/** --param resolution=720p --param seed=7: numbers and booleans keep their type. */
export function parseParams(value) {
  return Object.fromEntries(
    [value ?? []].flat().map((pair) => {
      const eq = String(pair).indexOf("=");
      if (eq < 1) throw new StudioError(`--param takes key=value, got "${pair}".`);
      const raw = pair.slice(eq + 1);
      return [pair.slice(0, eq), /^(-?\d+(\.\d+)?|true|false)$/.test(raw) ? JSON.parse(raw) : raw];
    }),
  );
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await runMain(async () => {
    const { flags } = parseArgs(process.argv.slice(2));
    const input = { ...flags, params: parseParams(flags.param), approvedUsd: flags["approve-usd"] === undefined ? undefined : Number(flags["approve-usd"]) };
    const pending = fs.existsSync(clipPaths(input.video, input.name).pending);
    if (input.approvedUsd === undefined && !pending) {
      const { provider, model, seconds, aspect, usd } = await estimateClip(input);
      console.log(`${provider} ${model}, ${seconds}s, ${aspect}: up to ${dollars(usd)}.\nNothing was generated. To make it, run this again with --approve-usd ${(Math.ceil(usd * 100) / 100).toFixed(2)}`);
      return;
    }
    console.log(await generateClip(input));
  });
}
