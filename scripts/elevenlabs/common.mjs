import crypto from "node:crypto";
import { loadStudioEnv, parseArgs } from "../lib/studio.mjs";

export { loadStudioEnv, parseArgs };

export function requireApiKey() {
  loadStudioEnv();
  const key = process.env.ELEVENLABS_API_KEY || process.env.ELEVEN_API_KEY;
  if (!key) {
    console.error("ElevenLabs is not connected. The owner can run: pnpm launch accounts add elevenlabs");
    process.exit(1);
  }
  return key;
}

export function hashPayload(obj) {
  return crypto
    .createHash("sha256")
    .update(JSON.stringify(obj))
    .digest("hex")
    .slice(0, 16);
}

/**
 * Converts ElevenLabs character-level alignment into word-level timing cues
 * ready for <SyncedCaptions /> in Remotion.
 */
export function alignmentToWords(alignment) {
  if (
    !alignment ||
    !Array.isArray(alignment.characters) ||
    !Array.isArray(alignment.character_start_times_seconds) ||
    !Array.isArray(alignment.character_end_times_seconds)
  ) {
    return [];
  }

  const chars = alignment.characters;
  const starts = alignment.character_start_times_seconds;
  const ends = alignment.character_end_times_seconds;

  const words = [];
  let buf = "";
  let wordStart = null;
  let wordEnd = 0;

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (/\s/.test(ch)) {
      if (buf.length > 0 && wordStart !== null) {
        words.push({
          word: buf,
          startMs: Math.round(wordStart * 1000),
          endMs: Math.round(wordEnd * 1000),
        });
        buf = "";
        wordStart = null;
      }
    } else {
      if (wordStart === null) wordStart = starts[i] ?? 0;
      buf += ch;
      wordEnd = ends[i] ?? wordStart;
    }
  }

  if (buf.length > 0 && wordStart !== null) {
    words.push({
      word: buf,
      startMs: Math.round(wordStart * 1000),
      endMs: Math.round(wordEnd * 1000),
    });
  }

  return words;
}

export async function elevenFetch(endpoint, { method = "GET", body, apiKey }) {
  const res = await fetch(`${process.env.ELEVENLABS_API_BASE ?? "https://api.elevenlabs.io"}${endpoint}`, {
    method,
    headers: {
      "xi-api-key": apiKey,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(
      `ElevenLabs API ${res.status} on ${endpoint}: ${detail.slice(0, 400)}`,
    );
  }
  return res;
}
