#!/usr/bin/env node
/**
 * ElevenLabs CLI for Launch Studio (repeated requests come from a local cache and cost nothing).
 *
 * Subcommands:
 *   voices                     List voices available in your ElevenLabs account
 *   tts --out <path> --text "..." [--voice <id>] [--model eleven_multilingual_v2] [--stability 0.5] [--similarity 0.75] [--style 0] [--speed 1.0] [--force]
 *   sfx --out <path> --prompt "..." [--duration 1.2] [--influence 0.45] [--force]
 *   music --out <path> --prompt "..." [--seconds 30] [--model music_v1] [--force]
 *   sfx-pack [--force]         Generate a reusable SaaS UI/transition SFX starter pack into public/sfx/
 */
import fs from "node:fs";
import path from "node:path";
import {
  alignmentToWords,
  elevenFetch,
  hashPayload,
  loadStudioEnv,
  parseArgs,
  requireApiKey,
} from "./common.mjs";

loadStudioEnv();
const [, , subcommand, ...rest] = process.argv;
const { flags } = parseArgs(rest);

if (!subcommand || subcommand === "--help" || subcommand === "-h" || flags.help) {
  console.log(`ElevenLabs Studio CLI
Usage:
  pnpm audio:voices
  pnpm audio:tts   --out public/projects/<p>/<v>/vo-01.mp3 --text "..." [--voice <id>] [--model eleven_multilingual_v2] [--speed 1.0]
  pnpm audio:sfx   --out public/sfx/whoosh.mp3 --prompt "soft minimalist UI whoosh" [--duration 0.8] [--influence 0.5]
  pnpm audio:music --out public/projects/<p>/<v>/bg.mp3 --prompt "clean upbeat modern tech ambient instrumental" [--seconds 30]
  pnpm audio:sfx-pack`);
  process.exit(0);
}

const apiKey = requireApiKey();

function metaPathFor(outPath) {
  return outPath.replace(/\.[^.]+$/, "") + ".meta.json";
}

function captionsPathFor(outPath) {
  return outPath.replace(/\.[^.]+$/, "") + ".captions.json";
}

function isCacheHit(outPath, payloadHash, force) {
  if (force) return false;
  const metaPath = metaPathFor(outPath);
  if (!fs.existsSync(outPath) || !fs.existsSync(metaPath)) return false;
  try {
    const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
    return meta.hash === payloadHash;
  } catch {
    return false;
  }
}

async function cmdVoices() {
  const res = await elevenFetch("/v1/voices", { apiKey });
  const data = await res.json();
  const voices = data.voices ?? [];
  const filter = typeof flags.filter === "string" ? flags.filter.toLowerCase() : "";

  const rows = voices
    .filter((v) => {
      if (!filter) return true;
      const hay = `${v.name} ${v.category} ${JSON.stringify(v.labels ?? {})}`.toLowerCase();
      return hay.includes(filter);
    })
    .sort((a, b) => {
      // Put cloned/custom voices first
      const rank = (c) => (c === "cloned" || c === "generated" ? 0 : 1);
      return rank(a.category) - rank(b.category) || a.name.localeCompare(b.name);
    });

  console.log(`Found ${rows.length} voices:\n`);
  for (const v of rows) {
    const labels = v.labels ? Object.values(v.labels).filter(Boolean).join(", ") : "";
    console.log(`  ${v.voice_id}  [${v.category}]  ${v.name}${labels ? ` — ${labels}` : ""}`);
  }
}

async function cmdTts() {
  const text = flags.text;
  const outArg = flags.out;
  const voiceId = flags.voice || process.env.ELEVENLABS_VOICE_ID;
  const modelId = flags.model || process.env.ELEVENLABS_TTS_MODEL || "eleven_multilingual_v2";
  const outputFormat = flags.format || "mp3_44100_128";

  if (!text || !outArg) {
    console.error('Required: --out <path.mp3> --text "Narration text" [--voice <voice_id>]');
    process.exit(1);
  }
  if (!voiceId) {
    console.error("Missing --voice <voice_id> (or set ELEVENLABS_VOICE_ID in .env). Run `pnpm audio:voices` to pick one.");
    process.exit(1);
  }

  const voiceSettings = {
    stability: flags.stability !== undefined ? Number(flags.stability) : 0.5,
    similarity_boost: flags.similarity !== undefined ? Number(flags.similarity) : 0.78,
    style: flags.style !== undefined ? Number(flags.style) : 0.15,
    use_speaker_boost: true,
    ...(flags.speed !== undefined ? { speed: Number(flags.speed) } : {}),
  };

  const outPath = path.resolve(process.cwd(), outArg);
  const payload = {
    voiceId,
    model_id: modelId,
    text,
    output_format: outputFormat,
    voice_settings: voiceSettings,
  };
  const payloadHash = hashPayload(payload);

  if (isCacheHit(outPath, payloadHash, Boolean(flags.force))) {
    console.log(`Cache hit (0 credits used): ${outPath}`);
    return;
  }

  console.log(`Generating narration (${modelId}, voice=${voiceId})...`);
  const res = await elevenFetch(
    `/v1/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps?output_format=${encodeURIComponent(outputFormat)}`,
    {
      method: "POST",
      apiKey,
      body: {
        text,
        model_id: modelId,
        voice_settings: voiceSettings,
      },
    },
  );

  const data = await res.json();
  const audioBuffer = Buffer.from(data.audio_base64, "base64");
  const words = alignmentToWords(data.normalized_alignment ?? data.alignment);
  const durationMs = words.at(-1)?.endMs ?? 0;

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, audioBuffer);

  const captionsPath = captionsPathFor(outPath);
  fs.writeFileSync(
    captionsPath,
    JSON.stringify(
      {
        text,
        voiceId,
        modelId,
        durationMs,
        durationSec: Number((durationMs / 1000).toFixed(3)),
        words,
      },
      null,
      2,
    ),
    "utf8",
  );

  fs.writeFileSync(
    metaPathFor(outPath),
    JSON.stringify({ kind: "tts", hash: payloadHash, voiceId, modelId, durationMs }, null, 2),
    "utf8",
  );

  console.log(`Saved audio:    ${outPath} (${(audioBuffer.length / 1024).toFixed(1)} KB)`);
  console.log(`Saved captions: ${captionsPath} (${words.length} words, ${(durationMs / 1000).toFixed(2)}s)`);
}

async function generateSfx({ outArg, prompt, duration, influence, force }) {
  const outPath = path.resolve(process.cwd(), outArg);
  const body = {
    text: prompt,
    ...(duration !== undefined ? { duration_seconds: Number(duration) } : {}),
    prompt_influence: influence !== undefined ? Number(influence) : 0.45,
  };
  const payloadHash = hashPayload({ endpoint: "sound-generation", ...body });

  if (isCacheHit(outPath, payloadHash, Boolean(force))) {
    console.log(`Cache hit (0 credits used): ${outPath}`);
    return;
  }

  console.log(`Generating SFX -> ${outArg} ("${prompt}")...`);
  const res = await elevenFetch("/v1/sound-generation?output_format=mp3_44100_128", {
    method: "POST",
    apiKey,
    body,
  });
  const buf = Buffer.from(await res.arrayBuffer());
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, buf);
  fs.writeFileSync(
    metaPathFor(outPath),
    JSON.stringify({ kind: "sfx", hash: payloadHash, prompt, duration: body.duration_seconds ?? null }, null, 2),
    "utf8",
  );
  console.log(`Saved SFX: ${outPath} (${(buf.length / 1024).toFixed(1)} KB)`);
}

async function cmdSfx() {
  if (!flags.out || !flags.prompt) {
    console.error('Required: --out <path.mp3> --prompt "soft UI click" [--duration 0.6] [--influence 0.5]');
    process.exit(1);
  }
  await generateSfx({
    outArg: flags.out,
    prompt: flags.prompt,
    duration: flags.duration,
    influence: flags.influence,
    force: flags.force,
  });
}

async function cmdSfxPack() {
  const pack = [
    {
      file: "public/sfx/click-soft.mp3",
      prompt: "Clean subtle modern macOS mouse click, crisp minimalist UI interaction, dry studio sound, no reverb",
      duration: 0.5,
      influence: 0.6,
    },
    {
      file: "public/sfx/whoosh-subtle.mp3",
      prompt: "Soft airy minimalist UI transition whoosh, sleek modern software motion graphic swoosh, gentle low-end",
      duration: 0.7,
      influence: 0.55,
    },
    {
      file: "public/sfx/pop-badge.mp3",
      prompt: "Subtle clean glass UI pop notification sound, modern Apple-style soft tactile blip, crisp and pleasant",
      duration: 0.5,
      influence: 0.6,
    },
    {
      file: "public/sfx/chime-success.mp3",
      prompt: "Minimalist warm two-note harmonic UI completion chime, sleek SaaS product reveal sound, soft marimba synth",
      duration: 1.2,
      influence: 0.55,
    },
    {
      file: "public/sfx/typing-soft.mp3",
      prompt: "Soft clean mechanical laptop keyboard typing burst, rhythmic minimalist software demo sound, dry close mic",
      duration: 2.0,
      influence: 0.55,
    },
  ];

  for (const item of pack) {
    await generateSfx({
      outArg: item.file,
      prompt: item.prompt,
      duration: item.duration,
      influence: item.influence,
      force: flags.force,
    });
  }
  console.log("\nReusable SFX pack ready in public/sfx/!");
}

async function cmdMusic() {
  if (!flags.out || !flags.prompt) {
    console.error('Required: --out <path.mp3> --prompt "clean modern ambient tech instrumental" [--seconds 30]');
    process.exit(1);
  }

  const seconds = Math.max(3, Math.min(600, Number(flags.seconds) || 30));
  const modelId = flags.model || "music_v1";
  const outPath = path.resolve(process.cwd(), flags.out);
  const body = {
    prompt: flags.prompt,
    music_length_ms: Math.round(seconds * 1000),
    model_id: modelId,
    force_instrumental: flags.vocals ? false : true,
  };
  const payloadHash = hashPayload({ endpoint: "music", ...body });

  if (isCacheHit(outPath, payloadHash, Boolean(flags.force))) {
    console.log(`Cache hit (0 credits used): ${outPath}`);
    return;
  }

  console.log(`Generating ${seconds}s instrumental music (${modelId})...`);
  const res = await elevenFetch("/v1/music?output_format=mp3_44100_128", {
    method: "POST",
    apiKey,
    body,
  });
  const buf = Buffer.from(await res.arrayBuffer());
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, buf);
  fs.writeFileSync(
    metaPathFor(outPath),
    JSON.stringify({ kind: "music", hash: payloadHash, prompt: flags.prompt, seconds, modelId }, null, 2),
    "utf8",
  );
  console.log(`Saved music: ${outPath} (${(buf.length / 1024).toFixed(1)} KB)`);
}

switch (subcommand) {
  case "voices":
    await cmdVoices();
    break;
  case "tts":
    await cmdTts();
    break;
  case "sfx":
    await cmdSfx();
    break;
  case "sfx-pack":
    await cmdSfxPack();
    break;
  case "music":
    await cmdMusic();
    break;
  default:
    console.error(`Unknown subcommand: ${subcommand}`);
    process.exit(1);
}
