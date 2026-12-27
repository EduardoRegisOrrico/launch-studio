#!/usr/bin/env node
/**
 * Narration: the free voice of this computer, a voice from ElevenLabs, or a recording. All three write the
 * same files, the sound and <name>.captions.json with the moment of every word.
 *
 * Usage:
 *   pnpm launch voices [--filter calm]
 *   pnpm launch voice --out <file.mp3> --text "..." [--voice F4] [--lang en] [--speed 1] [--force]
 *     --force             says it again, in a slightly different way
 *     --voice <id>        an ElevenLabs voice speaks instead, and uses credits
 *     --from <recording>  someone already said the text: finds the words in that file
 */
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DEFAULT_VOICE, LANGUAGES, VOICES } from "../../src/components/storyboard/voices.mjs";
import { wav } from "../audio/synth.mjs";
import { decodeMono, ffmpeg } from "../lib/ffmpeg.mjs";
import { captionsPathFor, hashPayload, isCacheHit, metaPathFor } from "../lib/made.mjs";
import { ROOT, StudioError, loadStudioEnv, parseArgs, readConfig, runMain } from "../lib/studio.mjs";
import { RATE } from "./engine.mjs";
import { follow, level, speak } from "./speech.mjs";

const elevenlabs = (command, args) => {
  process.exitCode = spawnSync(process.execPath, [path.join(ROOT, "scripts/elevenlabs/cli.mjs"), command, ...args], { stdio: "inherit" }).status ?? 1;
};
const connected = () => Boolean(process.env.ELEVENLABS_API_KEY || process.env.ELEVEN_API_KEY);

function voices(args, { filter }) {
  console.log(`The free voice, made on this computer. Languages: ${LANGUAGES.join(" ")}\n`);
  for (const [name, about] of Object.entries(VOICES)) if (typeof filter !== "string" || about.includes(filter.toLowerCase())) console.log(`  ${name}  ${about}${name === DEFAULT_VOICE ? " (used when you do not choose)" : ""}`);
  if (connected()) {
    console.log("\nYour ElevenLabs account");
    return elevenlabs("voices", args);
  }
  console.log("\nElevenLabs has more natural voices, on the owner's own account: pnpm launch accounts add elevenlabs");
}

async function voice(args, { text, out, voice: asked, lang, speed: pace = 1, from, force }) {
  if (typeof text !== "string" || !text.trim() || typeof out !== "string") throw new StudioError('Required: --out <file.mp3> --text "What is said" [--voice F4] [--lang en]');
  const theirs = asked ?? (connected() ? process.env.ELEVENLABS_VOICE_ID : undefined);
  if (theirs && !Object.hasOwn(VOICES, theirs) && !from) return elevenlabs("tts", args);

  const speaker = Object.hasOwn(VOICES, theirs ?? "") ? theirs : DEFAULT_VOICE;
  const language = lang ?? readConfig().language.slice(0, 2);
  const speed = Number(pace);
  if (!LANGUAGES.includes(language)) throw new StudioError(`The free voice does not speak "${language}". Choose --lang from: ${LANGUAGES.join(" ")}.`);
  if (!(speed >= 0.8 && speed <= 1.3)) throw new StudioError("--speed goes from 0.8 to 1.3.");
  if (from && !fs.existsSync(from)) throw new StudioError(`There is no file at ${from}.`);
  const file = path.resolve(out);
  if (from && path.resolve(from) === file) throw new StudioError("--out has to be another file than --from.");

  const facts = from ? { recording: crypto.createHash("sha256").update(fs.readFileSync(from)).digest("hex"), language } : { speaker, language, speed };
  const hash = hashPayload({ text, ...facts });
  if (isCacheHit(file, hash, Boolean(force))) return console.log(`Already made: ${file}`);

  let made;
  if (from) {
    const samples = level(await decodeMono(from, RATE));
    const { lines, matches } = follow(samples, [text], language);
    if (!matches) console.warn("The recording does not seem to say exactly this text, so the captions may be wrong. Compare them word by word.");
    made = { samples, words: lines[0] };
  } else made = speak(text, { speaker, language, speed, take: force ? crypto.randomInt(1, 2 ** 31) : undefined });

  fs.mkdirSync(path.dirname(file), { recursive: true });
  const raw = /\.wav$/i.test(file) ? file : `${file}.wav`;
  fs.writeFileSync(raw, wav([made.samples], RATE));
  if (raw !== file) {
    await ffmpeg(["-i", raw, "-b:a", "192k", file]);
    fs.rmSync(raw);
  }
  const durationMs = Math.round((made.samples.length / RATE) * 1000);
  fs.writeFileSync(captionsPathFor(file), JSON.stringify({ text, ...(from ? {} : { voice: speaker }), language, durationMs, durationSec: durationMs / 1000, words: made.words }, null, 2));
  fs.writeFileSync(metaPathFor(file), JSON.stringify({ kind: "voice", hash, ...facts }, null, 2));
  console.log(`Saved audio:    ${file} (${(durationMs / 1000).toFixed(2)}s)\nSaved captions: ${captionsPathFor(file)} (${made.words.length} words)`);
  if (!from) console.log("Say where you post it that a computer made the voice, such as \"Voice made with AI\": the free voice asks for that.");
}

await runMain(async () => {
  loadStudioEnv();
  const [command, ...args] = process.argv.slice(2);
  const { flags } = parseArgs(args);
  await (command === "voices" ? voices : voice)(args, flags);
});
