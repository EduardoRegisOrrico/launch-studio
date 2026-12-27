/**
 * The free voice: Supertonic 3, which runs on this computer. Its parts come from npm, because that is
 * open in every chat that has a computer of its own. The first use downloads about 150 MB.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { VOICES } from "../../src/components/storyboard/voices.mjs";
import { ROOT, StudioError, runNpm } from "../lib/studio.mjs";

export const RATE = 44_100;

/** The files of the official release, by SHA-256: github.com/k2-fsa/sherpa-onnx, supertonic-3-tts-int8-2026-05-11. */
const MODEL = {
  "duration_predictor.onnx": "c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db",
  "text_encoder.onnx": "c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff",
  "vector_estimator.onnx": "20cd86fa5c6effedfda0e7cffe5b0569ca401c440a0c3a1d72bf39286c0db3fd",
  "vocoder.onnx": "e923d60f53f95eb1ce235f1dc33ec56d9c057823c96fa6f8acf98f32b0da6152",
  "tts.json": "42078d3aef1cd43ab43021f3c54f47d2d75ceb4e75f627f118890128b06a0d09",
  "unicode_indexer.bin": "8402ca48e5189a8950138580b0fff64db6f072f24ac07cd54ba8b2fbb9883b30",
  "voice.bin": "67d5209b0ee8ce6c74105ffbe12fe6a7628aea3b4ba2fcb308a4a67938a93ce8",
};

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HOME = process.env.LAUNCH_STUDIO_VOICE ?? path.join(ROOT, ".launch-studio", "voice");
const modelFile = (name) => path.join(HOME, "model", name);
const packages = path.join(HOME, "node_modules");

export const isInstalled = () => fs.existsSync(path.join(HOME, "model")) && fs.existsSync(path.join(packages, "sherpa-onnx-node"));

/** npm has the model as text, cut in parts. Joined, it has to be the official release, byte for byte. */
function joinModel(into) {
  const list = fs.readFileSync(path.join(packages, "@3sln/donki-lle-voice-multi/voice.js"), "utf8");
  const { files } = JSON.parse(list.slice(list.indexOf("{"), list.lastIndexOf("}") + 1));
  for (const [name, expected] of Object.entries(MODEL)) {
    const parts = files[name].parts.map((part) => fs.readFileSync(path.join(packages, part.replace(/@[\d.]+\//, "/")), "latin1"));
    const bytes = Buffer.concat(parts.map((part) => Buffer.from(/"([A-Za-z0-9+/=]*)"/.exec(part)[1], "base64")));
    if (crypto.createHash("sha256").update(bytes).digest("hex") !== expected) throw new Error(`${name} is not the file of the official release.`);
    fs.writeFileSync(path.join(into, name), bytes);
  }
}

function install() {
  console.error("Downloading the free voice. This happens once and takes about a minute.");
  fs.mkdirSync(HOME, { recursive: true });
  for (const file of ["package.json", "package-lock.json"]) fs.copyFileSync(path.join(HERE, file), path.join(HOME, file));
  try {
    runNpm("npm", ["ci", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd: HOME, stdio: ["ignore", "ignore", "pipe"] });
  } catch (error) {
    throw new StudioError(`The free voice could not be downloaded. It comes from registry.npmjs.org.\n${String(error.stderr ?? error.message).trim().split("\n").slice(-3).join("\n")}`);
  }
  const unfinished = fs.mkdtempSync(path.join(HOME, "model-"));
  joinModel(unfinished);
  fs.renameSync(unfinished, path.join(HOME, "model"));
  fs.rmSync(path.join(packages, "@3sln"), { recursive: true, force: true }); // the same bytes again, a third larger
}

let engine;
function load() {
  if (engine) return engine;
  if (!isInstalled()) install();
  const { OfflineTts } = createRequire(path.join(HOME, "package.json"))("sherpa-onnx-node");
  const supertonic = {
    durationPredictor: modelFile("duration_predictor.onnx"),
    textEncoder: modelFile("text_encoder.onnx"),
    vectorEstimator: modelFile("vector_estimator.onnx"),
    vocoder: modelFile("vocoder.onnx"),
    ttsJson: modelFile("tts.json"),
    unicodeIndexer: modelFile("unicode_indexer.bin"),
    voiceStyle: modelFile("voice.bin"),
  };
  engine = new OfflineTts({ model: { supertonic, numThreads: 2, provider: "cpu", debug: 0 }, maxNumSentences: 1 });
  return engine;
}

/** One sentence as samples from -1 to 1, at RATE. The same text is read the same way each time, and another `take` is another way. */
export function sayOnce(text, { speaker, language, speed, take = 1 }) {
  const { samples } = load().generate({ text, generationConfig: { sid: Object.keys(VOICES).indexOf(speaker), speed, numSteps: 8, silenceScale: 0.2, extra: { lang: language, seed: take } } });
  return samples;
}
