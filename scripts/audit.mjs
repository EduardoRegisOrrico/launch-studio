#!/usr/bin/env node
/**
 * Makes a video reviewable without playing it. One half-size render produces:
 *  - sheet-N.png    labelled contact sheets of the whole video
 *  - motion-fN.png  consecutive frames around the busiest moments (transitions, zooms)
 *  - report.json    measured problems: dead air, blank frames, an empty first frame, movement that stutters or shakes,
 *                   loudness, a voice that is too close to the music, and sound that a phone can't play
 *
 * Usage:
 *   pnpm audit:video <CompositionId | video.mp4> [--frames 300-450] [--loop] [--out <dir>]
 *     --loop   the film plays in a circle, so its last frame has to lead into its first
 */
import { execFile, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { measureSound, readGrid, readPictures, runs, writeSheet } from "./lib/frames.mjs";
import { lost, loudness, MONO, PHONE, voiceAbove, without } from "./lib/hearing.mjs";
import { movement, shakes, stutters } from "./lib/motion.mjs";
import { ROOT, localBin } from "./lib/studio.mjs";

const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? undefined : args[i + 1];
};
const target = args[0];
if (!target || target.startsWith("--")) {
  console.error("Usage: pnpm audit:video <CompositionId | video.mp4> [--frames 300-450] [--loop] [--out <dir>]");
  process.exit(1);
}

const isFile = /\.(mp4|mov|webm)$/i.test(target);
const range = option("frames");
const firstFrame = !isFile && range ? Number(range.split("-")[0]) : 0;
const name = path.basename(target).replace(/\.[^.]+$/, "").toLowerCase();
const outDir = path.resolve(option("out") ?? path.join("out", "audit", name));
fs.mkdirSync(outDir, { recursive: true });
for (const old of fs.readdirSync(outDir)) {
  if (/^(sheet-\d+|motion-f\d+)\.png$|^report\.json$/.test(old)) fs.rmSync(path.join(outDir, old));
}

const video = isFile ? path.resolve(target) : path.join(outDir, "proxy.mp4");
/** How far the voice is above everything else. A finished file can't be taken apart, so there it stays unknown. */
let voice = null;
if (!isFile) {
  console.log(`Rendering ${target} at half size...`);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "launch-studio-audit-"));
  let failed = false;
  try {
    const bundle = path.join(work, "bundle");
    execFileSync(localBin("remotion"), ["bundle", "src/index.ts", `--out-dir=${bundle}`, "--log=error"], { cwd: ROOT, stdio: "inherit" });
    const render = (file, options, env) =>
      promisify(execFile)(localBin("remotion"), ["render", bundle, target, file, ...options, ...(range ? [`--frames=${range}`] : []), "--log=error"], { cwd: ROOT, maxBuffer: 1 << 26, env: { ...process.env, ...env } });
    const part = async (name) => {
      const file = path.join(work, `${name}.wav`);
      await render(file, ["--codec=wav", "--concurrency=2"], { REMOTION_STEM: name });
      return loudness(file);
    };
    const [, spoken] = await Promise.all([render(video, ["--scale=0.5", "--crf=18", "--x264-preset=veryfast"]), part("voice")]);
    if (Math.max(...spoken) > -50) {
      // Sound that isn't played with the kit is in every part. It counts as the rest, because nobody knows what it is.
      const [rest, unknown] = await Promise.all([part("rest"), part("nothing")]);
      voice = voiceAbove(without(spoken, unknown), rest);
    }
  } catch (error) {
    console.error(`${error.stderr ?? ""}`.trim() || error.message);
    failed = true;
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
  if (failed) process.exit(1);
}

const probe = JSON.parse(
  execFileSync("ffprobe", [
    "-v", "error", "-select_streams", "v:0",
    "-show_entries", "stream=width,height,r_frame_rate", "-of", "json", video,
  ]).toString(),
).streams[0];
const [num, den] = probe.r_frame_rate.split("/").map(Number);
const fps = num / den;
const seconds = (n) => Number((n / fps).toFixed(2));

// ---- Measure
const GW = 64;
const GH = Math.max(1, Math.round((GW * probe.height) / probe.width));
const CELLS = GW * GH;
const gray = readGrid(video, { width: GW, height: GH });
// The frames that can be seen. A file trimmed without re-encoding holds more than it shows.
const total = gray.length / CELLS;
const cell = (f, i) => gray[f * CELLS + i];
const change = (a, b) => {
  let sum = 0;
  let max = 0;
  for (let i = 0; i < CELLS; i++) {
    const d = Math.abs(cell(a, i) - cell(b, i));
    sum += d;
    if (d > max) max = d;
  }
  return { mean: sum / CELLS, max };
};
/** Strongest step between neighbouring cells: content has edges, a lit background doesn't. */
const edge = (f) => {
  let max = 0;
  for (let i = 0; i < CELLS; i++) {
    if ((i + 1) % GW) max = Math.max(max, Math.abs(cell(f, i) - cell(f, i + 1)));
    if (i + GW < CELLS) max = Math.max(max, Math.abs(cell(f, i) - cell(f, i + GW)));
  }
  return max;
};

const DEAD_SEC = 1.2;
const BLANK_EDGE = 6;
/** Compared over half a second, so a slow push counts as movement. */
const STILL_WINDOW = Math.round(fps / 2);
const STILL_MAX = 3;

const frames = Array.from({ length: total }, (_, f) => f);
const motion = frames.map((f) => (f === 0 ? 0 : change(f, f - 1).mean));
const isBlank = frames.map((f) => edge(f) < BLANK_EDGE);
const isStill = frames.map(
  (f) => f >= STILL_WINDOW && change(f, f - STILL_WINDOW).max <= STILL_MAX,
);

const problems = [];
const flag = (severity, message) => problems.push({ severity, message });
const span = ({ from, to }) =>
  `f${from + firstFrame}–f${to + firstFrame} (${seconds(from + firstFrame)}–${seconds(to + firstFrame)}s)`;

if (firstFrame === 0 && isBlank[0]) {
  const ready = isBlank.indexOf(false);
  flag(
    "polish",
    `Frame 0 is empty${ready > 0 ? ` until f${ready}` : ""}. Feeds use it as the thumbnail: start the first element at a negative delay.`,
  );
}
for (const run of runs(isBlank, Math.round(fps * 0.2))) {
  if (run.from > 0) flag("blocker", `Empty screen ${span(run)}.`);
}
for (const run of runs(isStill, Math.round(fps * DEAD_SEC), STILL_WINDOW)) {
  const isEnding = run.to >= total - 2;
  const length = seconds(run.to - run.from + 1);
  if (isEnding && length <= 2.5) continue; // a held end card is normal
  flag(length > 2.5 ? "blocker" : "polish", `Nothing moves for ${length}s at ${span(run)}.`);
}

const steps = movement(gray, CELLS);
const uneven = stutters(gray, CELLS, fps);
for (const stretch of uneven) {
  flag("polish", `Movement stutters at ${span(stretch)}: about ${stretch.pictures} new pictures a second in a film of ${Math.round(fps)}. If it is a clip, play it ${Number((fps / stretch.pictures).toFixed(2))} times as fast as now, and each picture is there once. For slow motion, bring in a clip that was filmed faster (--fps 60).`);
}
for (const stretch of shakes(steps, fps)) {
  if (uneven.some(({ from, to }) => from <= stretch.to && to >= stretch.from)) continue;
  flag("polish", `Movement shakes at ${span(stretch)}: big and small steps take turns. Positions may be rounded to whole pixels, or two moves work against each other.`);
}
if (args.includes("--loop")) {
  const seam = change(total - 1, 0).mean;
  const near = Math.max(0.5, ...steps.slice(1, Math.round(fps / 2)), ...steps.slice(-Math.round(fps / 2)));
  if (seam > 2 * near) flag("blocker", `The loop jumps: from the last frame to the first the picture changes ${(seam / near).toFixed(1)} times as much as it does around them. Put the scene in <SeamlessLoop>.`);
}

// ---- Audio
const sound = measureSound(video, { minSilence: 1.5 });
if (sound) {
  // `pnpm export` sets the final loudness; clipping in the mix can't be undone there.
  if (sound.truePeak > 0) flag("blocker", `The mix clips: true peak ${sound.truePeak} dBTP. Lower the loudest cue.`);
  const mix = loudness(video);
  /** A second of what was rendered as a second of the film */
  const inFilm = (second) => Number((second + firstFrame / fps).toFixed(1));
  for (const { from, to, by } of lost(mix, loudness(video, PHONE), { most: 16 })) flag("polish", `On a phone the sound at ${inFilm(from)}–${inFilm(to)}s is ${by} LU quieter, so nearly gone: it is all bass. Lay something higher on top of it.`);
  for (const { from, to, by } of lost(mix, loudness(video, MONO), { most: 8 })) flag("blocker", `In mono the sound at ${inFilm(from)}–${inFilm(to)}s loses ${by} LU: left and right cancel each other. Phones play in mono.`);
  if (voice && voice.worst.by < 10) {
    const bad = voice.worst.by < 6;
    flag(bad ? "blocker" : "polish", `The voice is only ${voice.worst.by} LU above everything else at ${inFilm(voice.worst.at)}s. It needs 10, and 15 is good. Multiply \`duckVolume\` by ${(10 ** ((voice.worst.by - 15) / 20)).toFixed(2)}, and check that the music has the \`words\`.`);
  }
  const gaps = sound.silences.filter((g) => g.end - g.length > 0.5 && g.end < total / fps - 0.5);
  // Mostly silent means effects without music, where gaps between cues are normal.
  const silent = gaps.reduce((sum, g) => sum + g.length, 0) / (total / fps);
  if (silent < 0.25) {
    for (const g of gaps) {
      const at = inFilm(g.end - g.length).toFixed(1);
      flag("polish", `The sound drops out for ${g.length.toFixed(1)}s at ${at}s.`);
    }
  }
}
const audio = sound && { lufs: sound.lufs, truePeak: sound.truePeak, ...(voice ? { voice } : {}) };

// ---- Pictures
const thumb = { width: 480, height: Math.round((480 * probe.height) / probe.width / 2) * 2 };

const writeGrid = (list, columns, file) => {
  const wanted = [...new Set(list)].sort((a, b) => a - b);
  const pictures = readPictures(video, wanted, thumb);
  const cells = wanted.map((f, i) => ({ picture: pictures[i], label: `f${f + firstFrame} ${seconds(f + firstFrame).toFixed(1)}s` }));
  return writeSheet(path.join(outDir, file), cells, { ...thumb, columns });
};

const vertical = probe.height > probe.width;
const columns = vertical ? 6 : 4;
const perSheet = vertical ? 12 : 20;
const step = Math.max(Math.round(fps / 2), Math.ceil(total / (perSheet * 3)));
const sampled = [...frames.filter((f) => f % step === 0), total - 1];
const pictures = [];
for (let i = 0; i < sampled.length; i += perSheet) {
  pictures.push(writeGrid(sampled.slice(i, i + perSheet), columns, `sheet-${i / perSheet + 1}.png`));
}

// Busiest moments: peaks of frame-to-frame change, at least 2/3 s apart.
const peaks = [];
for (const f of [...frames].sort((a, b) => motion[b] - motion[a])) {
  if (motion[f] < 1.2 || peaks.length === 6) break;
  if (peaks.every((p) => Math.abs(p - f) > fps * 0.66)) peaks.push(f);
}
for (const peak of peaks.sort((a, b) => a - b)) {
  const strip = Array.from({ length: 8 }, (_, i) => peak - 8 + i * 2).filter((f) => f >= 0 && f < total);
  pictures.push(writeGrid(strip, vertical ? 8 : 4, `motion-f${peak + firstFrame}.png`));
}

const report = {
  target,
  fps,
  frames: total,
  durationSec: seconds(total),
  audio,
  busiest: peaks.map((p) => p + firstFrame),
  problems,
  pictures: pictures.map((p) => path.relative(process.cwd(), p)),
};
fs.writeFileSync(path.join(outDir, "report.json"), `${JSON.stringify(report, null, 2)}\n`);

console.log(`\n${target}: ${total} frames, ${seconds(total)}s at ${fps} fps`);
console.log(audio ? `Mix: ${audio.lufs} LUFS, true peak ${audio.truePeak} dBTP (before mastering)` : "Mix: silent");
if (voice) console.log(`Voice: ${voice.by} LU above everything else, and ${voice.worst.by} where it is closest (${(voice.worst.at + firstFrame / fps).toFixed(1)}s)`);
console.log(problems.length ? "\nMeasured problems:" : "\nNo measured problems.");
for (const p of problems) console.log(`  [${p.severity}] ${p.message}`);
console.log("\nLook at every picture (measurements can't judge design):");
for (const p of report.pictures) console.log(`  ${p}`);
