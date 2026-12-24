import fs from "node:fs";
import path from "node:path";
import { StudioError } from "../lib/studio.mjs";
import { IMAGE_TYPES, requestJson } from "./http.mjs";

/** Runway developer API: https://docs.dev.runwayml.com. Its credits are separate from the Runway app's. */
const base = () => process.env.RUNWAY_API_BASE ?? "https://api.dev.runwayml.com";
const USD_PER_CREDIT = 0.01;

const call = (route, options = {}) =>
  requestJson("Runway", `${base()}${route}`, {
    ...options,
    headers: { Authorization: `Bearer ${process.env.RUNWAYML_API_SECRET}`, "X-Runway-Version": "2024-11-06" },
  });

const endpointFor = (request) => (request.image ? "/v1/image_to_video" : "/v1/text_to_video");

async function catalog() {
  const { models } = await call("/v1/model_catalog?includeSchema=true&includePrice=true");
  return models.flatMap((model) => model.entries.map((entry) => ({ ...entry, name: model.name })));
}

const parseRatio = (value) => {
  const [w, h] = String(value).split(":").map(Number);
  return w > 0 && h > 0 ? { value, aspect: w / h, short: Math.min(w, h), pixels: w > 100 } : null;
};

/** The model's own size closest to 1080p in the wanted shape. */
export function pickRatio(options, aspect) {
  const wanted = parseRatio(aspect).aspect;
  const fits = options.map(parseRatio).filter((ratio) => ratio && Math.abs(ratio.aspect / wanted - 1) < 0.03);
  const score = (ratio) => (ratio.pixels ? Math.abs(ratio.short - 1080) : 0);
  const best = fits.sort((a, b) => score(a) - score(b))[0];
  if (best) return best.value;
  // Some image models only offer "same shape as the image".
  return options.find((option) => option === "auto_1080p") ?? options.find((option) => /^(auto|adaptive)/.test(option));
}

function numberRule(schema) {
  const rules = [schema, ...(schema?.anyOf ?? [])].filter((rule) => rule?.enum || rule?.minimum !== undefined);
  return rules.find((rule) => (rule.enum ?? [rule.minimum]).every((value) => typeof value === "number"));
}

/** Turns the studio's request into this model's fields, from the schema Runway publishes for it. */
export function buildBody(entry, request) {
  const schema = entry.inputSchema?.properties ?? {};
  const body = { model: entry.requestName, promptText: request.prompt };

  const rule = numberRule(schema.duration);
  if (rule?.enum && !rule.enum.includes(request.seconds)) {
    throw new StudioError(`${entry.requestName} makes clips of ${rule.enum.join(", ")} seconds, not ${request.seconds}.`);
  }
  if (rule && !rule.enum && (request.seconds < rule.minimum || request.seconds > rule.maximum)) {
    throw new StudioError(`${entry.requestName} makes clips of ${rule.minimum} to ${rule.maximum} seconds, not ${request.seconds}.`);
  }
  body.duration = request.seconds;

  const sizes = schema.ratio?.enum;
  if (sizes) {
    body.ratio = pickRatio(sizes, request.aspect);
    if (!body.ratio) throw new StudioError(`${entry.requestName} has no ${request.aspect} size. It offers: ${sizes.join(", ")}.`);
  }
  if (schema.resolution?.enum?.includes("1080p")) body.resolution = "1080p";
  if (schema.audio) body.audio = request.sound;
  return { ...body, ...request.params };
}

/** The most this request can cost in credits, or null when Runway publishes no rate for it. */
export function maxCredits(price, seconds) {
  if (!price || !["credits_per_second", "credits_per_output_second", "credits_per_generation"].includes(price.unit)) return null;
  const rates = [price.credits, price.maximumCredits ?? 0, ...(price.rates ?? []).map((rate) => rate.credits)];
  const quantity = price.unit === "credits_per_generation" ? 1 : seconds / (price.unitsPerCharge ?? 1);
  return Math.ceil(Math.max(Math.max(...rates) * quantity, price.minimumCredits ?? 0) - 1e-9);
}

async function uploadImage(file) {
  const type = IMAGE_TYPES[path.extname(file).toLowerCase()];
  const { uploadUrl, fields, runwayUri } = await call("/v1/uploads", { method: "POST", body: { filename: path.basename(file), type: "ephemeral" } });
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  form.append("file", new Blob([fs.readFileSync(file)], { type }), path.basename(file));
  const res = await fetch(uploadUrl, { method: "POST", body: form });
  if (!res.ok) throw new StudioError(`Runway did not accept the image upload (HTTP ${res.status}).`);
  return runwayUri;
}

export const runway = {
  id: "runway",
  name: "Runway",
  /** A lost answer cannot be asked for again without risking a second charge. */
  safeToResubmit: false,

  async check() {
    const { creditBalance } = await call("/v1/organization");
    return `${creditBalance} API credits ($${(creditBalance * USD_PER_CREDIT).toFixed(2)})`;
  },

  async models() {
    return (await catalog())
      .filter((entry) => entry.state === "available" && ["/v1/text_to_video", "/v1/image_to_video"].includes(entry.path))
      .map((entry) => {
        const credits = maxCredits(entry.price, 10);
        return {
          model: entry.requestName,
          input: entry.path === "/v1/text_to_video" ? "text" : "image",
          /** Ten seconds, so that rounding and minimums do not distort the comparison */
          maxUsdPerSecond: credits === null ? null : (credits * USD_PER_CREDIT) / 10,
        };
      });
  },

  /** Checks the request against the live catalog. Free. */
  async prepare(request) {
    const route = endpointFor(request);
    const entries = (await catalog()).filter((entry) => entry.path === route);
    const entry = entries.find((item) => item.requestName === request.model && item.state === "available");
    if (!entry) {
      const names = entries.filter((item) => item.state === "available").map((item) => item.requestName);
      throw new StudioError(`Runway has no "${request.model}" for ${request.image ? "image" : "text"} to video on this account. Available: ${names.join(", ")}.`);
    }
    const body = buildBody(entry, request);
    const credits = maxCredits(entry.price, request.seconds);
    if (credits === null) throw new StudioError(`Runway publishes no price for ${request.model}, so its cost cannot be checked first. Pick another model.`);
    return { endpoint: route, body, usd: credits * USD_PER_CREDIT };
  },

  async submit({ endpoint, body }, { image, maxUsd }) {
    let promptImage = image;
    if (image && !/^https:\/\//.test(image)) {
      promptImage = await uploadImage(image).catch((error) => {
        // Nothing has been ordered yet, so a failed upload is a clean "no".
        throw new StudioError(`Could not send the image to Runway: ${error.message}`);
      });
    }
    const task = await call(endpoint, { method: "POST", body: { ...body, ...(promptImage ? { promptImage } : {}) } });
    const usd = task.estimatedCost.credits * USD_PER_CREDIT;
    if (usd > maxUsd + 1e-9) {
      await call(`/v1/tasks/${task.id}`, { method: "DELETE" }).catch(() => {});
      throw new StudioError(`Runway priced this clip at $${usd.toFixed(2)}, more than the $${maxUsd.toFixed(2)} allowed, so it was cancelled right away. Check your Runway balance: a clip that had already started is not refunded.`);
    }
    return { id: task.id, usd };
  },

  async poll({ id }) {
    const task = await call(`/v1/tasks/${id}`);
    if (task.status === "SUCCEEDED") return { state: "done", url: task.output[0], usd: task.cost ? task.cost.credits * USD_PER_CREDIT : undefined };
    if (task.status === "FAILED" || task.status === "CANCELLED") {
      return { state: "failed", reason: task.failure ?? "cancelled", usd: task.cost ? task.cost.credits * USD_PER_CREDIT : undefined };
    }
    return { state: "working", detail: task.status.toLowerCase() };
  },
};
