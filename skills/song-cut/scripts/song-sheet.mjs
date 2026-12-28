#!/usr/bin/env node
/**
 * Song sheet: the exact tempo of a song, what each bar does, and how close a video's changes sit to its beats.
 *
 *   node song-sheet.mjs <audio or video> [--bpm 120] [--one 7.93] [--from 40 --to 72] [--fps 30] [--json out.json]
 *
 *   node song-sheet.mjs out/mix.wav --events 14,29,f240 [--fps 60]
 *
 * --one     a moment that starts a bar, such as the drop. Without it, the bar lines are a guess.
 * --events  frames of the video (or seconds, written 4.5s) that should sit on the beat. Use the sound of the video.
 *
 * Every tempo from 60 to 180 BPM is scored against all hits of the file at once, so the result is good to about
 * 0.05 BPM. The grid is then fitted again in short windows: if it drifts, the song changes tempo or was cut.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? fallback : args[i + 1];
};
const file = args.find((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
if (!file || !fs.existsSync(file)) {
  console.error("Usage: node song-sheet.mjs <audio or video> [--bpm N] [--one sec] [--from sec --to sec] [--fps 30] [--json out.json]");
  process.exit(1);
}
const fps = Number(flag("fps", 30));
const from = Number(flag("from", 0));
const to = flag("to");
const hint = flag("bpm") ? Number(flag("bpm")) : undefined;
const one = flag("one") ? Number(flag("one")) - from : undefined;

const RATE = 11025;
const HOP = 55; // 5 ms
const decoded = spawnSync(
  "ffmpeg",
  ["-v", "error", "-ss", String(from), ...(to ? ["-t", String(Number(to) - from)] : []), "-i", file,
    "-vn", "-ac", "1", "-ar", String(RATE), "-f", "f32le", "-"],
  { maxBuffer: 1 << 30 },
);
if (decoded.status !== 0) {
  console.error(String(decoded.stderr) || "ffmpeg could not read the file");
  process.exit(1);
}
const wave = new Float32Array(decoded.stdout.buffer, decoded.stdout.byteOffset, decoded.stdout.length >> 2);
const seconds = wave.length / RATE;
if (seconds < 4) {
  console.error("Too short: a tempo needs at least 4 seconds of sound.");
  process.exit(1);
}

/** Two passes of a second-order Butterworth filter. */
const filtered = (input, type, hz) => {
  const w = (2 * Math.PI * hz) / RATE;
  const alpha = Math.sin(w) / Math.SQRT2;
  const c = Math.cos(w);
  const edge = type === "low" ? (1 - c) / 2 : (1 + c) / 2;
  const mid = type === "low" ? 1 - c : -(1 + c);
  let out = input;
  for (let pass = 0; pass < 2; pass++) {
    const y = new Float32Array(out.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < out.length; i++) {
      const x = out[i];
      const v = (edge * x + mid * x1 + edge * x2 + 2 * c * y1 - (1 - alpha) * y2) / (1 + alpha);
      x2 = x1; x1 = x; y2 = y1; y1 = v;
      y[i] = v;
    }
    out = y;
  }
  return out;
};
const low = filtered(filtered(wave, "high", 38), "low", 110);
const middle = filtered(filtered(wave, "high", 200), "low", 2000);
const high = filtered(wave, "high", 3000);

/** Loudness every 5 ms, from 10 ms of sound. */
const levels = (signal) => {
  const out = new Float64Array(Math.floor(signal.length / HOP) - 2);
  for (let i = 0; i < out.length; i++) {
    let sum = 0;
    for (let k = i * HOP; k < (i + 2) * HOP; k++) sum += signal[k] ** 2;
    out[i] = Math.sqrt(sum / (2 * HOP));
  }
  return out;
};
/** How sharply the loudness rises, scaled to its own spread. */
const rises = (level) => {
  const raw = level.map((v, i) => (i === 0 ? 0 : Math.max(0, Math.log(v + 3e-3) - Math.log(level[i - 1] + 3e-3))));
  const smooth = raw.map((_, i) => {
    let sum = 0;
    for (let k = -2; k <= 2; k++) sum += raw[i + k] ?? 0;
    return sum;
  });
  const mean = smooth.reduce((a, b) => a + b, 0) / smooth.length;
  const spread = Math.sqrt(smooth.reduce((a, b) => a + (b - mean) ** 2, 0) / smooth.length) || 1;
  return smooth.map((v) => Math.min(6, (v - mean) / spread));
};
const lowRise = rises(levels(low));
const midRise = rises(levels(middle));
const highRise = rises(levels(high));
const hits = lowRise.map((v, i) => v + 0.5 * midRise[i] + 0.5 * highRise[i]);

const at = (series, sec) => {
  const x = (sec * RATE) / HOP;
  const i = Math.floor(x);
  return i < 0 || i + 1 >= series.length ? 0 : series[i] + (series[i + 1] - series[i]) * (x - i);
};
/** Best start of a grid with this tempo between two times. */
const fit = (series, bpm, start, end) => {
  const beat = 60 / bpm;
  let best = { score: -Infinity, first: 0, bpm };
  for (let offset = 0; offset < beat; offset += 0.005) {
    let sum = 0;
    let count = 0;
    for (let sec = offset + Math.ceil((start - offset) / beat) * beat; sec < end; sec += beat) {
      sum += at(series, sec);
      count++;
    }
    const score = sum / Math.sqrt(Math.max(1, count));
    if (score > best.score) best = { score, first: offset, bpm };
  }
  return best;
};
const search = (series, min, max, step, start = 0, end = seconds) => {
  const all = [];
  for (let bpm = min; bpm <= max + 1e-9; bpm += step) all.push(fit(series, bpm, start, end));
  return all.sort((a, b) => b.score - a.score);
};

const coarse = hint ? search(hits, hint * 0.985, hint * 1.015, 0.1) : search(hits, 60, 180, 0.1);
const candidates = [];
for (const c of coarse) {
  if (candidates.every((k) => Math.abs(k.bpm / c.bpm - 1) > 0.02)) candidates.push(c);
  if (candidates.length === 4) break;
}
// The same song can be counted at half or double speed. Prefer the speed people tap their foot to.
const tapped = (c) => c.bpm >= 76 && c.bpm <= 155;
const octave = (a, b) => [0.5, 2].some((k) => Math.abs((a.bpm * k) / b.bpm - 1) < 0.02);
const chosen = tapped(candidates[0])
  ? candidates[0]
  : (candidates.find((c) => tapped(c) && octave(c, candidates[0]) && c.score > candidates[0].score * 0.6) ?? candidates[0]);
const best = search(hits, chosen.bpm - 0.2, chosen.bpm + 0.2, 0.02)[0];
const beat = 60 / best.bpm;

// Does one grid hold for the whole file?
const span = Math.max(6, beat * 12);
const drifts = [];
for (let start = 0; start + span <= seconds; start += span / 2) {
  // How far does this window have to slide to fit best? Up to a quarter of a beat either way.
  let local = { ms: 0, score: -Infinity };
  for (let ms = -250 * beat; ms <= 250 * beat; ms += 5) {
    let sum = 0;
    for (let sec = best.first + Math.ceil((start - best.first) / beat) * beat; sec < start + span; sec += beat) {
      sum += at(hits, sec + ms / 1000);
    }
    if (sum > local.score) local = { ms, score: sum };
  }
  drifts.push({ sec: start + span / 2, ms: local.ms });
}
const worst = drifts.reduce((a, b) => (Math.abs(b.ms) > Math.abs(a.ms) ? b : a), { sec: 0, ms: 0 });
const typical = drifts.map((d) => Math.abs(d.ms)).sort((a, b) => a - b)[Math.floor(drifts.length / 2)] ?? 0;

const db = (signal, start, end) => {
  const a = Math.max(0, Math.floor(start * RATE));
  const b = Math.min(signal.length, Math.floor(end * RATE));
  if (b <= a) return -120;
  let sum = 0;
  for (let i = a; i < b; i++) sum += signal[i] ** 2;
  return 10 * Math.log10(sum / (b - a) + 1e-12);
};

/** `--one` says WHICH beat starts a bar. Where that beat is exactly comes from the whole song, not from one hit. */
const beatNear = (sec) => best.first + Math.round((sec - best.first) / beat) * beat;
const offBeat = one === undefined ? 0 : Math.round((one - beatNear(one)) * 1000);

// Which of the four beats is "one"? Songs bring instruments in on it, so the biggest rises in low end start there.
const phases = [0, 1, 2, 3].map((phase) => {
  let rise = 0;
  for (let sec = best.first + phase * beat; sec + 2 * beat < seconds; sec += 4 * beat) {
    if (sec < beat) continue;
    const back = Math.min(sec, 2 * beat);
    const jump = (signal) => Math.max(0, db(signal, sec, sec + beat) - Math.max(-60, db(signal, sec - back, sec)));
    rise += jump(low) ** 2 + jump(wave) ** 2;
  }
  return { phase, rise };
}).sort((a, b) => b.rise - a.rise);
const barSec = 4 * beat;
if (one !== undefined) best.first = beatNear(one);
// The 2 ms keep a bar line at 0 from being printed as the end of the bar before it.
const firstBar = one === undefined ? best.first + phases[0].phase * beat : ((((best.first + 0.002) % barSec) + barSec) % barSec) - 0.002;

const bars = [];
for (let sec = firstBar - Math.ceil(firstBar / barSec) * barSec; sec < seconds - beat; sec += barSec) {
  const end = sec + barSec;
  bars.push({ sec, level: db(wave, sec, end), low: db(low, sec, end) });
}
const lows = bars.map((b) => b.low).sort((a, b) => a - b);
const usualLow = lows[Math.floor(lows.length * 0.6)];
bars.forEach((bar, i) => {
  const before = bars[i - 1];
  bar.note =
    before && (bar.low - before.low > 9 || (bar.low - before.low > 4 && bar.level - before.level > 4)) ? "DROP: the low end comes in"
    : before && before.low - bar.low > 9 ? "break: the low end leaves"
    : bar.low < usualLow - 9 ? "no low end"
    : "";
});

// Short holes: at least 12 dB under the half second around them.
const holes = [];
for (let sec = 0.3; sec < seconds - 0.4; sec += 0.02) {
  const around = Math.max(db(wave, sec - 0.5, sec - 0.02), db(wave, sec + 0.1, sec + 0.6));
  if (around - db(wave, sec, sec + 0.06) > 14 && around > -40) {
    const last = holes.at(-1);
    if (last && sec - last.to < 0.08) last.to = sec + 0.06;
    else holes.push({ from: sec, to: sec + 0.06 });
  }
}

const r = (n, d = 2) => Number(n.toFixed(d));
const abs = (sec) => r(sec + from, 3) + 0; // + 0 turns -0 into 0
const verdict = typical < 15 ? "one steady grid" : typical < 35 ? "nearly steady, check by ear" : "NOT steady: no single tempo fits, or there is no beat";
console.log(`${file}${from || to ? `  (${from}-${to ?? "end"} s)` : ""}
Tempo        ${r(best.bpm)} BPM   beat ${r(beat * 1000, 1)} ms = ${r(beat * fps)} frames   bar ${r(barSec, 3)} s = ${r(barSec * fps, 1)} frames at ${fps} fps
First beat   ${abs(best.first)} s   first bar line ${abs(firstBar)} s${one === undefined ? " (a guess: pass --one <sec> with a moment that starts a bar)" : Math.abs(offBeat) > 60 ? `   CHECK: --one is ${Math.abs(offBeat)} ms ${offBeat > 0 ? "after" : "before"} the nearest beat` : ""}
Grid         ${verdict}; typical drift ${r(typical, 0)} ms, worst ${r(worst.ms, 0)} ms at ${abs(worst.sec)} s
Other tempos ${candidates.filter((c) => c !== chosen).map((c) => `${r(c.bpm, 1)} (${Math.round((100 * c.score) / chosen.score)}% as strong)`).join(", ")}
Holes        ${holes.length ? [...holes].sort((a, b) => b.to - b.from - (a.to - a.from)).slice(0, 8).sort((a, b) => a.from - b.from).map((h) => `${abs(h.from)}-${abs(h.to)}`).join("  ") : "none"}
Whole bars   ${[8, 10, 12, 14, 16].map((n) => `${n} bars ${r(n * barSec, 1)} s`).join("   ")}

bar   starts   level  low end`);
bars.forEach((b, i) => console.log(`${String(i + 1).padStart(3)} ${abs(b.sec).toFixed(3).padStart(9)} ${b.level.toFixed(0).padStart(6)} ${b.low.toFixed(0).padStart(8)}   ${b.note}`));

const events = flag("events");
if (events) {
  const half = beat / 2;
  const offsets = events.split(",").map((raw) => {
    const text = raw.trim();
    const sec = text.endsWith("s") ? Number(text.slice(0, -1)) : Number(text.replace(/^f/, "")) / fps;
    const count = (sec - from - best.first) / half;
    return { text, sec, ms: 1000 * half * (count - Math.round(count)) };
  });
  const middleOf = (list) => {
    const s = [...list].sort((a, b) => a - b);
    return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2;
  };
  const distance = middleOf(offsets.map((o) => Math.abs(o.ms)));
  const side = middleOf(offsets.map((o) => o.ms));
  const early = -1200 / fps;
  const late = 500 / fps; // half a frame: in a dense song the beat itself is only known to about 15 ms
  console.log(`\nevent     time   distance to the nearest half beat`);
  for (const o of offsets) {
    const say = o.ms > late ? "LATE" : o.ms < early ? "more than a frame early, or not meant for the beat" : "ok";
    console.log(`${o.text.padEnd(8)} ${o.sec.toFixed(3).padStart(6)}   ${`${o.ms > 0 ? "+" : ""}${o.ms.toFixed(0)} ms`.padStart(8)}   ${say}`);
  }
  console.log(`Typical distance ${distance.toFixed(0)} ms (random times would give ${(half * 250).toFixed(0)}). As a group: ${Math.abs(side) < 5 ? "on the beat" : `${Math.abs(side).toFixed(0)} ms ${side < 0 ? "early" : "late"}`}.`);
}

const json = flag("json");
if (json) {
  fs.writeFileSync(json, `${JSON.stringify({
    source: file, bpm: r(best.bpm), firstBeatSec: abs(best.first), firstBarSec: abs(firstBar), typicalDriftMs: r(typical, 1),
    holes: holes.map((h) => [abs(h.from), abs(h.to)]),
    bars: bars.map((b) => ({ sec: abs(b.sec), level: r(b.level, 1), low: r(b.low, 1), note: b.note })),
  }, null, 2)}\n`);
  console.log(`\nWritten: ${json}`);
}
