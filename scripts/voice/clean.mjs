#!/usr/bin/env node
/**
 * Takes the noise out from behind a voice: a fan, a street, the hum of a room. It runs on this computer and the
 * recording stays here. The first use downloads about 11 MB, and what `pnpm audio:words` uses too.
 *
 * Usage:
 *   pnpm audio:clean <file> [--out <file.wav>] [--by 24]
 *     --by    how much quieter the noise gets, in dB. Less sounds more natural, and 100 takes out all it can (default 24)
 *
 * For a clip that somebody filmed, `pnpm clip:own --clean` does this on the way in. It is made for speech: music and
 * the sound of a place count as noise. The model is DPDFNet-2 by CEVA (Apache 2.0).
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { EARS, fetchOnce, loadEars } from "../lib/fetched.mjs";
import { decodeMono, ffmpeg } from "../lib/ffmpeg.mjs";
import { StudioError, parseArgs, relative, runMain } from "../lib/studio.mjs";

const RATE = 48_000;
const MODEL = {
  url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/speech-enhancement-models/dpdfnet2_48khz_hr.onnx",
  sha256: "0b399f8a58dc4d70d8cd97541f5c39869406145193b957d00a03b66070944928",
};
export const CLEAN_BY = 24;

/** One channel of 16 bit sound */
function wav(samples, rate) {
  const bytes = Buffer.alloc(44 + samples.length * 2);
  bytes.write("RIFF", 0, "latin1");
  bytes.writeUInt32LE(36 + samples.length * 2, 4);
  bytes.write("WAVEfmt ", 8, "latin1");
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(rate, 24);
  bytes.writeUInt32LE(rate * 2, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write("data", 36, "latin1");
  bytes.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((sample, i) => bytes.writeInt16LE(Math.round(Math.max(-1, Math.min(1, sample)) * 32767), 44 + 2 * i));
  return bytes;
}

/** The sound of a file without the noise behind the voice, as a WAV of the same length. `part` as in `decodeMono`. */
export async function cleanVoice(file, out, { by = CLEAN_BY, ...part } = {}) {
  if (!(by >= 1 && by <= 100)) throw new StudioError("--by goes from 1 to 100 dB.");
  const model = await fetchOnce(MODEL.url, path.join(EARS, "model", path.basename(MODEL.url)), MODEL.sha256);
  const { OfflineSpeechDenoiser } = loadEars();
  const samples = await decodeMono(file, RATE, part);
  if (!samples.length) throw new StudioError(`${path.basename(file)} has no sound.`);
  const denoiser = new OfflineSpeechDenoiser({ model: { dpdfnet: { model, attenuationLimitDb: by }, numThreads: 2, provider: "cpu", debug: 0 } });
  const cleaned = denoiser.run({ samples, sampleRate: RATE });
  // As long as it was, so that a picture stays with it
  const same = new Float32Array(samples.length);
  same.set(cleaned.samples.subarray(0, samples.length));
  fs.writeFileSync(out, wav(same, cleaned.sampleRate));
  return out;
}

async function main() {
  const { positional, flags } = parseArgs(process.argv.slice(2));
  const [file] = positional;
  if (!file || positional.length > 1) throw new StudioError("Usage: pnpm audio:clean <file> [--out <file.wav>] [--by 24]");
  if (!fs.existsSync(file)) throw new StudioError(`There is no file at ${file}.`);
  const out = path.resolve(typeof flags.out === "string" ? flags.out : `${file.replace(/\.[^./\\]+$/, "")}-clean.wav`);
  if (out === path.resolve(file)) throw new StudioError("--out can't be the recording itself. It stays as it is.");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "launch-studio-clean-"));
  try {
    const cleaned = await cleanVoice(path.resolve(file), path.join(dir, "clean.wav"), { by: flags.by === undefined ? undefined : Number(flags.by) });
    if (/\.wav$/i.test(out)) fs.copyFileSync(cleaned, out);
    else await ffmpeg(["-i", cleaned, "-b:a", "192k", out]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log(`Saved ${relative(out)}. Listen to it next to the original: when the voice sounds thin or under water, use a smaller --by.`);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await runMain(main);
