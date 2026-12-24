import fs from "node:fs";
import path from "node:path";
import { StudioError } from "../lib/studio.mjs";
import { IMAGE_TYPES, requestJson } from "./http.mjs";

/** Higgsfield API: https://docs.higgsfield.ai. Failed and moderated requests are not charged. */
const base = () => process.env.HIGGSFIELD_API_BASE ?? "https://api.higgsfield.ai";

const call = (route, { idempotencyKey, ...options } = {}) =>
  requestJson("Higgsfield", route.startsWith("http") ? route : `${base()}${route}`, {
    ...options,
    headers: {
      Authorization: `Key ${process.env.HF_API_KEY_ID}:${process.env.HF_API_KEY_SECRET}`,
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
  });

/** "alibaba/happy-wan" becomes ".../text-to-video" or ".../image-to-video". Full endpoint ids pass through. */
export function endpointFor({ model, image }) {
  if (!/^[a-z0-9][a-z0-9./-]*$/i.test(model) || model.includes("..")) throw new StudioError(`"${model}" is not a Higgsfield model id.`);
  return /-to-video|\/video-|reference$|last-frame$/.test(model) ? model : `${model}/${image ? "image" : "text"}-to-video`;
}

/** Stands for the person's picture when only the price is asked. The address Higgsfield's own docs use. */
const STAND_IN_IMAGE = "https://example.com/first-frame.jpg";

/** Models name their sound switch differently. Clips play muted under the studio's own audio. */
export function soundParams(model, sound) {
  if (/^kling-video\/v(2\.6|3\.0)\//.test(model)) return { sound: sound ? "on" : "off" };
  if (/^(alibaba\/(happy-wan|wan-3)|bytedance\/seedance|lightricks\/|pixverse\/)/.test(model)) return { generate_audio: sound };
  return {};
}

async function uploadImage(file) {
  const target = await call("/files/generate-upload-url", { method: "POST", body: { content_type: IMAGE_TYPES[path.extname(file).toLowerCase()] } });
  // The storage link is signed: it must not get the API key.
  const res = await fetch(target.upload_url, { method: "PUT", headers: target.upload_headers, body: fs.readFileSync(file) });
  if (!res.ok) throw new StudioError(`Higgsfield did not accept the image upload (HTTP ${res.status}).`);
  return target.public_url;
}

export const higgsfield = {
  id: "higgsfield",
  name: "Higgsfield",
  /** The same Idempotency-Key returns the original request instead of a second charge. */
  safeToResubmit: true,

  async check() {
    const end = new Date();
    const query = new URLSearchParams({ start: new Date(end - 86_400_000).toISOString(), end: end.toISOString(), timeframe: "day" });
    await call(`/models/usage?${query}`);
    return "key works (balance: console.higgsfield.ai)";
  },

  async models() {
    throw new StudioError("Higgsfield has no model list in its API. Browse https://docs.higgsfield.ai/docs/models and pass the endpoint id, for example alibaba/happy-wan or bytedance/seedance-2.5.");
  },

  /** Asks Higgsfield for the price, which also validates the request. Free. With upload: false, a local picture stays on this computer. */
  async prepare(request, { upload = true } = {}) {
    const endpoint = endpointFor(request);
    const isLink = /^https:\/\//.test(request.image);
    const image = request.image && (isLink ? request.image : upload ? await uploadImage(request.image) : STAND_IN_IMAGE);
    const body = {
      prompt: request.prompt,
      duration: request.seconds,
      ...(image ? { image_url: image } : { aspect_ratio: request.aspect }),
      ...soundParams(endpoint, request.sound),
      ...request.params,
    };
    const { usd } = await call(`/estimate/${endpoint}`, { method: "POST", body });
    if (!(Number(usd) >= 0)) throw new StudioError(`Higgsfield did not give a price for ${endpoint}.`);
    return { endpoint, body, usd: Number(usd) };
  },

  async submit({ endpoint, body, usd }, { idempotencyKey }) {
    const answer = await call(`/${endpoint}`, { method: "POST", body, idempotencyKey });
    return { id: answer.request_id, usd };
  },

  async poll({ id }) {
    const answer = await call(`/requests/${encodeURIComponent(id)}/status`);
    if (answer.status === "completed") {
      if (!answer.video?.url) throw new StudioError("Higgsfield finished, but the result has no video. Use a video model.");
      return { state: "done", url: answer.video.url };
    }
    if (["failed", "nsfw", "canceled"].includes(answer.status)) {
      return { state: "failed", reason: answer.status === "nsfw" ? "blocked by content moderation" : answer.status, usd: 0 };
    }
    return { state: "working", detail: answer.status.replace("_", " ") };
  },
};
