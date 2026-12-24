#!/usr/bin/env node
/**
 * Makes a video reviewable without playing it. One half-size render produces:
 *  - sheet-N.png    labelled contact sheets of the whole video
 *  - motion-fN.png  consecutive frames around the busiest moments (transitions, zooms)
 *  - report.json    measured problems: dead air, blank frames, empty first frame, loudness
 *
 * Usage:
 *   pnpm audit:video <CompositionId | video.mp4> [--frames 300-450] [--out <dir>]
 */
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { ROOT, localBin } from "./lib/studio.mjs";

const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? undefined : args[i + 1];
};
const target = args[0];
if (!target || target.startsWith("--")) {
  console.error("Usage: pnpm audit:video <CompositionId | video.mp4> [--frames 300-450] [--out <dir>]");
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
if (!isFile) {
  console.log(`Rendering ${target} at half size...`);
  execFileSync(
    localBin("remotion"),
    [
      "render", "src/index.ts", target, video,
      "--scale=0.5", "--crf=18", "--x264-preset=veryfast", "--log=error",
      ...(range ? [`--frames=${range}`] : []),
    ],
    { cwd: ROOT, stdio: "inherit" },
  );
}

const probe = JSON.parse(
  execFileSync("ffprobe", [
    "-v", "error", "-select_streams", "v:0", "-count_packets",
    "-show_entries", "stream=width,height,r_frame_rate,nb_read_packets", "-of", "json", video,
  ]).toString(),
).streams[0];
const [num, den] = probe.r_frame_rate.split("/").map(Number);
const fps = num / den;
const total = Number(probe.nb_read_packets);
const seconds = (n) => Number((n / fps).toFixed(2));

// ---- Measure: every frame as a tiny gray grid, coarse enough to average film grain away.
const GW = 64;
const GH = Math.max(1, Math.round((GW * probe.height) / probe.width));
const CELLS = GW * GH;
const gray = execFileSync(
  "ffmpeg",
  ["-v", "error", "-i", video, "-vf", `scale=${GW}:${GH}:flags=area,format=gray`, "-f", "rawvideo", "-"],
  { maxBuffer: 1 << 30 },
);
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
const runs = (flags, minLength, padStart = 0) => {
  const found = [];
  let start = -1;
  for (let f = 0; f <= flags.length; f++) {
    if (flags[f] && start === -1) start = f;
    if (!flags[f] && start !== -1) {
      const from = Math.max(0, start - padStart);
      if (f - from >= minLength) found.push({ from, to: f - 1 });
      start = -1;
    }
  }
  return found;
};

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

// ---- Audio
const hasAudio =
  execFileSync("ffprobe", ["-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", video])
    .toString()
    .trim() !== "";
let audio = null;
if (hasAudio) {
  const log = spawnSync(
    "ffmpeg",
    ["-nostats", "-i", video, "-vn", "-af", "silencedetect=noise=-50dB:d=1.5,ebur128=peak=true", "-f", "null", "-"],
    { encoding: "utf8" },
  ).stderr;
  const summary = log.slice(log.lastIndexOf("Summary:"));
  const lufs = Number(/I:\s*(-?[\d.]+) LUFS/.exec(summary)?.[1]);
  const truePeak = Number(/Peak:\s*(-?[\d.]+) dBFS/.exec(summary)?.[1]);
  if (lufs > -60) {
    audio = { lufs, truePeak };
    // `pnpm export` sets the final loudness; clipping in the mix can't be undone there.
    if (truePeak > 0) flag("blocker", `The mix clips: true peak ${truePeak} dBTP. Lower the loudest cue.`);
    const gaps = [...log.matchAll(/silence_end: ([\d.]+) \| silence_duration: ([\d.]+)/g)]
      .map((m) => ({ end: Number(m[1]), length: Number(m[2]) }))
      .filter((g) => g.end - g.length > 0.5 && g.end < total / fps - 0.5);
    // Mostly silent means effects without music, where gaps between cues are normal.
    const silent = gaps.reduce((sum, g) => sum + g.length, 0) / (total / fps);
    if (silent < 0.25) {
      for (const g of gaps) {
        const at = (g.end - g.length).toFixed(1);
        flag("polish", `The sound drops out for ${g.length.toFixed(1)}s at ${at}s.`);
      }
    }
  }
}

// ---- Pictures. Homebrew's ffmpeg has no drawtext, so labels use a 3x5 pixel font.
const FONT = {
  0: ["111", "101", "101", "101", "111"], 1: ["010", "110", "010", "010", "111"],
  2: ["111", "001", "111", "100", "111"], 3: ["111", "001", "111", "001", "111"],
  4: ["101", "101", "111", "001", "001"], 5: ["111", "100", "111", "001", "111"],
  6: ["111", "100", "111", "101", "111"], 7: ["111", "001", "010", "010", "010"],
  8: ["111", "101", "111", "101", "111"], 9: ["111", "101", "111", "001", "111"],
  f: ["011", "100", "110", "100", "100"], s: ["011", "100", "010", "001", "110"],
  ".": ["000", "000", "000", "000", "010"], " ": ["000", "000", "000", "000", "000"],
};
const DOT = 3;
const LABEL_H = 7 * DOT;

const thumbW = 480;
const thumbH = Math.round((thumbW * probe.height) / probe.width / 2) * 2;

const writeGrid = (list, columns, file) => {
  const wanted = [...new Set(list)].sort((a, b) => a - b);
  const raw = execFileSync(
    "ffmpeg",
    [
      "-v", "error", "-i", video,
      "-vf", `select='${wanted.map((f) => `eq(n,${f})`).join("+")}',scale=${thumbW}:${thumbH}:flags=lanczos`,
      "-fps_mode", "passthrough", "-f", "rawvideo", "-pix_fmt", "rgb24", "-",
    ],
    { maxBuffer: 1 << 30 },
  );
  const gap = 8;
  const rows = Math.ceil(wanted.length / columns);
  const cellH = thumbH + LABEL_H;
  const width = columns * (thumbW + gap) + gap;
  const height = rows * (cellH + gap) + gap;
  const canvas = Buffer.alloc(width * height * 3, 28);
  wanted.forEach((f, i) => {
    const x0 = gap + (i % columns) * (thumbW + gap);
    const y0 = gap + Math.floor(i / columns) * (cellH + gap);
    for (let y = 0; y < thumbH; y++) {
      const from = (i * thumbH + y) * thumbW * 3;
      raw.copy(canvas, ((y0 + LABEL_H + y) * width + x0) * 3, from, from + thumbW * 3);
    }
    const label = `f${f + firstFrame} ${seconds(f + firstFrame).toFixed(1)}s`;
    [...label].forEach((ch, c) => {
      FONT[ch].forEach((row, r) => {
        [...row].forEach((on, col) => {
          if (on !== "1") return;
          for (let dy = 0; dy < DOT; dy++) {
            const at = ((y0 + r * DOT + dy) * width + x0 + (c * 4 + col) * DOT) * 3;
            canvas.fill(255, at, at + DOT * 3);
          }
        });
      });
    });
  });
  execFileSync(
    "ffmpeg",
    ["-v", "fatal", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${width}x${height}`, "-i", "-", "-frames:v", "1", path.join(outDir, file)],
    { input: canvas },
  );
  return path.join(outDir, file);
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
console.log(problems.length ? "\nMeasured problems:" : "\nNo measured problems.");
for (const p of problems) console.log(`  [${p.severity}] ${p.message}`);
console.log("\nLook at every picture (measurements can't judge design):");
for (const p of report.pictures) console.log(`  ${p}`);
