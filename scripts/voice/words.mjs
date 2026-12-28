#!/usr/bin/env node
/**
 * Writes down what somebody says in a recording or a clip, with the moment of every word. It runs on this computer
 * and the recording stays here. The first use downloads about 700 MB.
 *
 * Usage:
 *   pnpm audio:words <file> [--out <file.captions.json>]
 *
 * It finds the language by itself: Bulgarian, Croatian, Czech, Danish, Dutch, English, Estonian, Finnish, French,
 * German, Greek, Hungarian, Italian, Latvian, Lithuanian, Maltese, Polish, Portuguese, Romanian, Russian, Slovak,
 * Slovenian, Spanish, Swedish and Ukrainian. If the text is known already, `pnpm launch voice --from` is enough.
 *
 * The model is NVIDIA's Parakeet TDT 0.6B v3 (CC BY 4.0), in the form that sherpa-onnx reads.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { decodeMono } from "../lib/ffmpeg.mjs";
import { captionsPathFor } from "../lib/made.mjs";
import { ROOT, StudioError, parseArgs, runMain, runNpm } from "../lib/studio.mjs";
import { phrases } from "./speech.mjs";

const RATE = 16_000;
/** One fixed state of the repository, and each file by its SHA-256 */
const SOURCE = "https://huggingface.co/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8/resolve/1b9656b62082e659d631466eedad15e7fa75b2e0";
const MODEL = {
  "tokens.txt": "d58544679ea4bc6ac563d1f545eb7d474bd6cfa467f0a6e2c1dc1c7d37e3c35d",
  "joiner.int8.onnx": "cbd02f3696e9944970111fb439d9c3fd365a80374565f13f2b9c7007d253fc98",
  "decoder.int8.onnx": "0222a86147299d4dee90edf95b6d13827edb42ad8b7c9cf0b2582f030937c0b5",
  "encoder.int8.onnx": "75746d7d8c3c386eb12e4a853f97bc821c577f2635aba078777ed3466c5dfd2f",
};
const HOME = process.env.LAUNCH_STUDIO_WORDS ?? path.join(ROOT, ".launch-studio", "words");
const modelFile = (name) => path.join(HOME, "model", name);

async function fetchModel(name, expected) {
  const res = await fetch(`${SOURCE}/${name}`).catch((error) => {
    throw new StudioError(`The download stopped: ${error.cause?.message ?? error.message}. It comes from huggingface.co. Run the command again.`);
  });
  if (!res.ok) throw new StudioError(`The download of ${name} failed: HTTP ${res.status} from huggingface.co.`);
  const hash = crypto.createHash("sha256");
  const temp = `${modelFile(name)}.part`;
  const out = fs.createWriteStream(temp);
  const size = Number(res.headers.get("content-length"));
  let done = 0;
  let told = 0;
  try {
    for await (const chunk of res.body) {
      hash.update(chunk);
      if (!out.write(chunk)) await new Promise((resolve) => out.once("drain", resolve));
      done += chunk.length;
      if (size > 1e8 && done / size >= told + 0.25) console.error(`  ${Math.round((told = Math.floor((4 * done) / size) / 4) * 100)}%`);
    }
    await new Promise((resolve, reject) => out.end((error) => (error ? reject(error) : resolve())));
    if (hash.digest("hex") !== expected) throw new StudioError(`${name} is not the file it should be, so it was thrown away. Run the command again.`);
    fs.renameSync(temp, modelFile(name));
  } finally {
    out.destroy();
    fs.rmSync(temp, { force: true });
  }
}

async function install() {
  fs.mkdirSync(path.join(HOME, "model"), { recursive: true });
  if (!fs.existsSync(path.join(HOME, "node_modules/sherpa-onnx-node"))) {
    for (const file of ["package.json", "package-lock.json"]) fs.copyFileSync(path.join(ROOT, "scripts/voice/words", file), path.join(HOME, file));
    try {
      runNpm("npm", ["ci", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd: HOME, stdio: ["ignore", "ignore", "pipe"] });
    } catch (error) {
      throw new StudioError(`Could not install what listens. It comes from registry.npmjs.org.\n${String(error.stderr ?? error.message).trim().split("\n").slice(-3).join("\n")}`);
    }
  }
  const missing = Object.entries(MODEL).filter(([name]) => !fs.existsSync(modelFile(name)));
  if (missing.length) console.error("Downloading what turns speech into text, about 700 MB. This happens once.");
  for (const [name, expected] of missing) await fetchModel(name, expected);
}

/** Parts of at most `longest` seconds, cut where it is quietest, so that no word is cut in two. */
export function parts(samples, longest = 40, shortest = 20) {
  const step = RATE / 50;
  const found = [];
  let from = 0;
  while (samples.length - from > longest * RATE) {
    let cut = from + longest * RATE;
    let least = Number.POSITIVE_INFINITY;
    for (let at = from + shortest * RATE; at < from + longest * RATE; at += step) {
      let power = 0;
      for (let i = at - 5 * step; i < at + 5 * step; i++) power += samples[i] ** 2;
      if (power < least) [least, cut] = [power, at];
    }
    found.push([from, cut]);
    from = cut;
  }
  return [...found, [from, samples.length]];
}

/** The model writes in pieces of words. One that starts with a space starts a word, and a comma takes no time. */
export function joinWords({ tokens, timestamps, durations }, offset = 0) {
  const words = [];
  tokens.forEach((piece, i) => {
    const text = piece.trim();
    if (!text) return;
    const spoken = /[\p{L}\p{N}]/u.test(text);
    const startMs = Math.round((offset + timestamps[i]) * 1000);
    const endMs = Math.round((offset + timestamps[i] + (durations?.[i] ?? 0.08)) * 1000);
    if (words.length && (!piece.startsWith(" ") || !spoken)) {
      words.at(-1).word += text;
      if (spoken) words.at(-1).endMs = endMs;
    } else words.push({ word: text, startMs, endMs });
  });
  return words;
}

export async function listen(file) {
  await install();
  const { OfflineRecognizer } = createRequire(path.join(HOME, "package.json"))("sherpa-onnx-node");
  const recognizer = new OfflineRecognizer({
    featConfig: { sampleRate: RATE, featureDim: 80 },
    modelConfig: { transducer: { encoder: modelFile("encoder.int8.onnx"), decoder: modelFile("decoder.int8.onnx"), joiner: modelFile("joiner.int8.onnx") }, tokens: modelFile("tokens.txt"), modelType: "nemo_transducer", numThreads: 4, provider: "cpu", debug: 0 },
  });
  const samples = await decodeMono(file, RATE);
  const words = parts(samples).flatMap(([from, to]) => {
    const stream = recognizer.createStream();
    stream.acceptWaveform({ sampleRate: RATE, samples: samples.slice(from, to) });
    recognizer.decode(stream);
    return joinWords(recognizer.getResult(stream), from / RATE);
  });
  return { words, durationMs: Math.round((samples.length / RATE) * 1000) };
}

async function main() {
  const { positional, flags } = parseArgs(process.argv.slice(2));
  const [file] = positional;
  if (!file || positional.length > 1) throw new StudioError("Usage: pnpm audio:words <file> [--out <file.captions.json>]");
  if (!fs.existsSync(file)) throw new StudioError(`There is no file at ${file}.`);
  const { words, durationMs } = await listen(path.resolve(file));
  if (!words.length) throw new StudioError("Nobody speaks in this file, or it is a language it does not know.");
  const out = path.resolve(typeof flags.out === "string" ? flags.out : captionsPathFor(file));
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, `${JSON.stringify({ text: words.map(({ word }) => word).join(" "), durationMs, durationSec: durationMs / 1000, words }, null, 2)}\n`);
  for (const line of phrases(words)) console.log(`${(line.startMs / 1000).toFixed(2).padStart(7)}  ${line.text}`);
  console.log(`Saved ${out} (${words.length} words). Read it against the recording before it becomes captions: names are often wrong.`);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await runMain(main);
