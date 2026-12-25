/**
 * Reads a video's frames and sound as numbers, and puts frames on labelled contact sheets.
 * Shared by audit.mjs (our own videos) and study.mjs (reference videos).
 */
import { execFileSync, spawnSync } from "node:child_process";

const BIG = { maxBuffer: 1 << 30 };

/**
 * Every frame as a tiny grid, coarse enough to average film grain away. `passthrough` keeps the frames
 * as they are in the file, so a frame has the same number here and in `readPictures`.
 * `before` is an ffmpeg filter that runs first, ending in a comma.
 */
export const readGrid = (video, { width, height, pixels = "gray", before = "" }) =>
  execFileSync(
    "ffmpeg",
    ["-v", "error", "-i", video, "-vf", `${before}scale=${width}:${height}:flags=area,format=${pixels}`, "-fps_mode", "passthrough", "-f", "rawvideo", "-"],
    BIG,
  );

/** The asked frames as RGB pictures. Frame numbers must be sorted, without repeats. */
export function readPictures(video, frames, { width, height, before = "" }) {
  // ffmpeg refuses a sum of more than 100 terms, but takes a sum of shorter sums.
  const sums = [];
  for (let i = 0; i < frames.length; i += 50) sums.push(frames.slice(i, i + 50).map((f) => `eq(n,${f})`).join("+"));
  const raw = execFileSync(
    "ffmpeg",
    [
      "-v", "error", "-i", video,
      "-vf", `${before}select='${sums.map((sum) => `(${sum})`).join("+")}',scale=${width}:${height}:flags=lanczos`,
      "-fps_mode", "passthrough", "-f", "rawvideo", "-pix_fmt", "rgb24", "-",
    ],
    BIG,
  );
  const size = width * height * 3;
  return frames.map((_, i) => raw.subarray(i * size, (i + 1) * size));
}

/** Stretches of frames where a flag stays on, at least `minLength` long. */
export function runs(flags, minLength, padStart = 0) {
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
}

/** Loudness, true peak and silences. Null when there is no sound, or nothing to hear in it. */
export function measureSound(video, { minSilence }) {
  const track = execFileSync("ffprobe", ["-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", video]);
  if (track.toString().trim() === "") return null;
  const log = spawnSync(
    "ffmpeg",
    ["-nostats", "-i", video, "-vn", "-af", `silencedetect=noise=-50dB:d=${minSilence},ebur128=peak=true`, "-f", "null", "-"],
    { encoding: "utf8", ...BIG },
  ).stderr;
  const summary = log.slice(log.lastIndexOf("Summary:"));
  const lufs = Number(/I:\s*(-?[\d.]+) LUFS/.exec(summary)?.[1]);
  const truePeak = Number(/Peak:\s*(-?[\d.]+) dBFS/.exec(summary)?.[1]);
  if (!(lufs > -60)) return null;
  const silences = [...log.matchAll(/silence_end: ([\d.]+) \| silence_duration: ([\d.]+)/g)].map((m) => ({
    end: Number(m[1]),
    length: Number(m[2]),
  }));
  return { lufs, truePeak, silences };
}

// Homebrew's ffmpeg has no drawtext, so labels use a 3x5 pixel font.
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

/** Writes one PNG with the pictures in rows, each under its label. Labels take digits, f, s, dots and spaces. */
export function writeSheet(file, cells, { width: thumbW, height: thumbH, columns }) {
  const gap = 8;
  const rows = Math.ceil(cells.length / columns);
  const cellH = thumbH + LABEL_H;
  const width = columns * (thumbW + gap) + gap;
  const height = rows * (cellH + gap) + gap;
  const canvas = Buffer.alloc(width * height * 3, 28);
  cells.forEach(({ picture, label }, i) => {
    const x0 = gap + (i % columns) * (thumbW + gap);
    const y0 = gap + Math.floor(i / columns) * (cellH + gap);
    for (let y = 0; y < thumbH; y++) {
      const from = y * thumbW * 3;
      picture.copy(canvas, ((y0 + LABEL_H + y) * width + x0) * 3, from, from + thumbW * 3);
    }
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
    ["-v", "fatal", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${width}x${height}`, "-i", "-", "-frames:v", "1", file],
    { input: canvas },
  );
  return file;
}
