import { StudioError } from "../lib/studio.mjs";

/** fetch with JSON in and out, and errors that say what the service answered. */
export async function requestJson(service, url, { method = "GET", headers = {}, body, timeoutMs = 60_000 } = {}) {
  let res;
  try {
    res = await fetch(url, {
      method,
      headers: { ...headers, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    throw Object.assign(new StudioError(`Could not reach ${service}: ${error.cause?.message ?? error.message}`), { unreachable: true });
  }
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // not JSON: the raw text goes in the error below
  }
  if (!res.ok) {
    const detail = data?.error ?? data?.detail ?? data?.message ?? text;
    const message = typeof detail === "string" ? detail : JSON.stringify(detail);
    throw Object.assign(new StudioError(`${service} answered ${res.status}: ${message.slice(0, 500)}`), { status: res.status });
  }
  return data;
}

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const IMAGE_TYPES = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };
