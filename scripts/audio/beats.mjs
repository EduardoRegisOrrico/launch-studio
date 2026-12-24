#!/usr/bin/env node
/**
 * Local beat, bar, hit & drop analyzer for Launch Studio background tracks.
 * Inspired by beatframe — decodes audio locally via ffmpeg and writes a
 * deterministic `.timing.json` cue map for beat-locked Remotion edits.
 *
 * Usage:
 *   pnpm audio:beats --in public/projects/<p>/<v>/bg.mp3 [--out ...timing.json] [--fps 30] [--bpm 120]
 *   pnpm audio:beats public/projects/<p>/<v>/bg.mp3
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

function parseArgs(argv) {
  const flags = {};
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith("--")) {
      const eq = token.indexOf("=");
      if (eq !== -1) {
        flags[token.slice(2, eq)] = token.slice(eq + 1);
      } else {
        const key = token.slice(2);
        const next = argv[i + 1];
        if (!next || next.startsWith("--")) {
          flags[key] = true;
        } else {
          flags[key] = next;
          i++;
        }
      }
    } else {
      positional.push(token);
    }
  }
  return { flags, positional };
}

const { flags, positional } = parseArgs(process.argv.slice(2));
const inArg = flags.in || positional[0];

if (!inArg || flags.help || flags.h) {
  console.log(`Beat-Sync Analyzer (Launch Studio)

Usage:
  pnpm audio:beats <audio-file> [--out <timing.json>] [--fps 30] [--bpm <override>] [--beats-per-bar 4]

Options:
  --in <path>             Input audio file (mp3, wav, m4a, etc.)
  --out <path>            Output timing JSON (default: <input>.timing.json)
  --fps <number>          Target Remotion FPS (default: 30)
  --bpm <number>          Optional manual BPM override
  --min-bpm <number>      Minimum BPM search bound (default: 76)
  --max-bpm <number>      Maximum BPM search bound (default: 172)
  --beats-per-bar <int>   Beats per bar / time signature numerator (default: 4)
`);
  process.exit(inArg ? 0 : 1);
}

const inputPath = path.resolve(process.cwd(), inArg);
if (!fs.existsSync(inputPath)) {
  console.error(`Audio file not found: ${inputPath}`);
  process.exit(1);
}

const fps = Math.max(1, Number(flags.fps) || 30);
const beatsPerBar = Math.max(1, Math.round(Number(flags["beats-per-bar"]) || 4));
const minBpm = Math.max(40, Number(flags["min-bpm"]) || 76);
const maxBpm = Math.min(240, Number(flags["max-bpm"]) || 172);
const manualBpm = flags.bpm ? Number(flags.bpm) : null;
const outPath = flags.out
  ? path.resolve(process.cwd(), flags.out)
  : inputPath.replace(/\.[^.]+$/, "") + ".timing.json";

const SAMPLE_RATE = 22050;
const HOP = 256;
const WIN = 512;
const ENV_RATE = SAMPLE_RATE / HOP; // ~86.1328 Hz

function decodeMonoPcm(file) {
  const res = spawnSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-i",
      file,
      "-ac",
      "1",
      "-ar",
      String(SAMPLE_RATE),
      "-f",
      "s16le",
      "pipe:1",
    ],
    { maxBuffer: 256 * 1024 * 1024 },
  );
  if (res.status !== 0) {
    throw new Error(`ffmpeg decode failed:\n${res.stderr?.toString("utf8") || "unknown error"}`);
  }
  const buf = res.stdout;
  const count = Math.floor(buf.length / 2);
  const samples = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    samples[i] = buf.readInt16LE(i * 2) / 32768;
  }
  return samples;
}

/**
 * Computes two complementary envelopes at ENV_RATE:
 * - onset: weighted multi-band positive energy flux (low-end kick + full-band attack)
 * - rms: frame RMS loudness for drop & section detection
 */
function computeEnvelopes(samples) {
  // 1-pole low-pass (~220Hz) to separate kick/bass transients from mid/highs
  const rc = 1 / (2 * Math.PI * 220);
  const dt = 1 / SAMPLE_RATE;
  const alpha = dt / (rc + dt);

  const low = new Float32Array(samples.length);
  const high = new Float32Array(samples.length);
  let lp = 0;
  for (let i = 0; i < samples.length; i++) {
    lp += alpha * (samples[i] - lp);
    low[i] = lp;
    high[i] = samples[i] - lp;
  }

  const numFrames = Math.max(1, Math.floor((samples.length - WIN) / HOP) + 1);
  const lowEnergy = new Float32Array(numFrames);
  const highEnergy = new Float32Array(numFrames);
  const rms = new Float32Array(numFrames);

  for (let f = 0; f < numFrames; f++) {
    const start = f * HOP;
    let sumAll = 0;
    let sumLow = 0;
    let sumHigh = 0;
    for (let j = 0; j < WIN; j++) {
      const idx = start + j;
      const s = samples[idx] ?? 0;
      const l = low[idx] ?? 0;
      const h = high[idx] ?? 0;
      sumAll += s * s;
      sumLow += l * l;
      sumHigh += h * h;
    }
    rms[f] = Math.sqrt(sumAll / WIN);
    lowEnergy[f] = Math.log1p(12 * Math.sqrt(sumLow / WIN));
    highEnergy[f] = Math.log1p(12 * Math.sqrt(sumHigh / WIN));
  }

  // Positive flux weighted 60% low-end + 40% high-end
  const rawOnset = new Float32Array(numFrames);
  for (let f = 1; f < numFrames; f++) {
    const dLow = Math.max(0, lowEnergy[f] - lowEnergy[f - 1]);
    const dHigh = Math.max(0, highEnergy[f] - highEnergy[f - 1]);
    rawOnset[f] = dLow * 0.62 + dHigh * 0.38;
  }

  // Local mean subtraction (adaptive threshold whitening)
  const radius = Math.round(ENV_RATE * 0.2);
  const onset = new Float32Array(numFrames);
  let maxOnset = 1e-6;
  for (let f = 0; f < numFrames; f++) {
    const lo = Math.max(0, f - radius);
    const hi = Math.min(numFrames - 1, f + radius);
    let mean = 0;
    for (let k = lo; k <= hi; k++) mean += rawOnset[k];
    mean /= hi - lo + 1;
    const val = Math.max(0, rawOnset[f] - mean * 0.9);
    onset[f] = val;
    if (val > maxOnset) maxOnset = val;
  }
  for (let f = 0; f < numFrames; f++) onset[f] /= maxOnset;

  return { onset, rms, numFrames };
}

function estimateBpm(onset) {
  if (manualBpm && Number.isFinite(manualBpm) && manualBpm > 30) {
    return manualBpm;
  }
  const minLag = Math.max(1, Math.floor((60 * ENV_RATE) / maxBpm));
  const maxLag = Math.min(
    Math.floor(onset.length / 2),
    Math.ceil((60 * ENV_RATE) / minBpm),
  );

  let bestLag = minLag;
  let bestScore = -1;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0;
    const limit = onset.length - lag;
    for (let i = 0; i < limit; i++) {
      sum += onset[i] * onset[i + lag];
    }
    const corr = sum / Math.max(1, limit);

    // Musical tempo prior centered around 120 BPM (prevents half/double-time errors)
    const bpm = (60 * ENV_RATE) / lag;
    const octDist = Math.log2(bpm / 120);
    const prior = Math.exp(-0.5 * (octDist / 0.45) ** 2);

    // Harmonic reinforcement at 2x lag (bar feel)
    let harmonic = 0;
    if (lag * 2 < onset.length) {
      const hLimit = onset.length - lag * 2;
      for (let i = 0; i < hLimit; i++) {
        harmonic += onset[i] * onset[i + lag * 2];
      }
      harmonic /= Math.max(1, hLimit);
    }

    const score = (corr + 0.35 * harmonic) * (0.65 + 0.35 * prior);
    if (score > bestScore) {
      bestScore = score;
      bestLag = lag;
    }
  }

  return Number(((60 * ENV_RATE) / bestLag).toFixed(2));
}

function buildBeatGrid(onset, rms, bpm, durationSec) {
  const beatPeriod = 60 / bpm;
  const periodBins = beatPeriod * ENV_RATE;

  // Sweep phase across one full beat period to align grid to strongest transients
  const steps = Math.max(16, Math.round(periodBins * 2));
  let bestPhaseBins = 0;
  let bestEnergy = -1;
  for (let s = 0; s < steps; s++) {
    const phase = (s / steps) * periodBins;
    let energy = 0;
    for (let k = 0; ; k++) {
      const idx = Math.round(phase + k * periodBins);
      if (idx >= onset.length) break;
      const localMax = Math.max(
        onset[Math.max(0, idx - 1)] ?? 0,
        onset[idx] ?? 0,
        onset[Math.min(onset.length - 1, idx + 1)] ?? 0,
      );
      energy += localMax;
    }
    if (energy > bestEnergy) {
      bestEnergy = energy;
      bestPhaseBins = phase;
    }
  }

  const beats = [];
  const snapRadius = Math.max(1, Math.round(0.035 * ENV_RATE));
  for (let k = 0; ; k++) {
    const idealBin = bestPhaseBins + k * periodBins;
    if (idealBin >= onset.length) break;

    let bestBin = Math.round(idealBin);
    let peak = onset[bestBin] ?? 0;
    const lo = Math.max(0, Math.round(idealBin) - snapRadius);
    const hi = Math.min(onset.length - 1, Math.round(idealBin) + snapRadius);
    for (let b = lo; b <= hi; b++) {
      if (onset[b] > peak) {
        peak = onset[b];
        bestBin = b;
      }
    }

    const sec = Number((bestBin / ENV_RATE).toFixed(3));
    if (sec > durationSec) break;
    beats.push({
      index: k,
      sec,
      frame: Math.round(sec * fps),
      strength: Number(peak.toFixed(3)),
      rms: Number((rms[bestBin] ?? 0).toFixed(4)),
    });
  }

  // Loudness of the whole beat, not just its kick: this is what a sound has to be heard over.
  beats.forEach((beat, i) => {
    const from = Math.round(beat.sec * ENV_RATE);
    const to = Math.min(rms.length, Math.round((beats[i + 1]?.sec ?? durationSec) * ENV_RATE));
    let power = 0;
    for (let b = from; b < to; b++) power += rms[b] ** 2;
    const level = 10 * Math.log10(power / Math.max(1, to - from) + 1e-6);
    beat.levelDb = Number(level.toFixed(1));
  });

  // Pick downbeat phase (0..beatsPerBar-1) with highest weighted energy
  let downbeatPhase = 0;
  let bestBarScore = -1;
  for (let p = 0; p < beatsPerBar; p++) {
    let sum = 0;
    let count = 0;
    for (let i = p; i < beats.length; i += beatsPerBar) {
      sum += beats[i].strength * 0.7 + beats[i].rms * 0.3;
      count++;
    }
    const avg = count > 0 ? sum / count : 0;
    if (avg > bestBarScore) {
      bestBarScore = avg;
      downbeatPhase = p;
    }
  }

  const bars = [];
  let barNumber = 1;
  for (let i = downbeatPhase; i < beats.length; i += beatsPerBar) {
    const b = beats[i];
    bars.push({
      bar: barNumber++,
      beatIndex: b.index,
      sec: b.sec,
      frame: b.frame,
      strength: b.strength,
    });
  }

  return { beats, bars, downbeatPhase };
}

function detectHits(onset) {
  const minGapBins = Math.round(0.55 * ENV_RATE);
  const candidates = [];
  for (let i = 2; i < onset.length - 2; i++) {
    const v = onset[i];
    if (
      v >= 0.42 &&
      v >= onset[i - 1] &&
      v >= onset[i + 1] &&
      v >= onset[i - 2] &&
      v >= onset[i + 2]
    ) {
      candidates.push({ bin: i, strength: v });
    }
  }

  // Greedy peak selection keeping strongest hits separated by minGapBins
  candidates.sort((a, b) => b.strength - a.strength);
  const kept = [];
  for (const c of candidates) {
    if (kept.every((k) => Math.abs(k.bin - c.bin) >= minGapBins)) {
      kept.push(c);
    }
  }
  kept.sort((a, b) => a.bin - b.bin);

  return kept.map((h, i) => {
    const sec = Number((h.bin / ENV_RATE).toFixed(3));
    return {
      index: i + 1,
      sec,
      frame: Math.round(sec * fps),
      strength: Number(h.strength.toFixed(3)),
    };
  });
}

function detectDropsAndSections(rms, bars) {
  const winBins = Math.round(1.6 * ENV_RATE);
  const drops = [];
  let lastDropBin = -winBins * 2;

  let maxRms = 1e-6;
  for (let i = 0; i < rms.length; i++) {
    if (rms[i] > maxRms) maxRms = rms[i];
  }

  for (let i = winBins; i < rms.length - winBins; i += Math.round(ENV_RATE * 0.1)) {
    let before = 0;
    let after = 0;
    for (let k = i - winBins; k < i; k++) before += rms[k];
    for (let k = i; k < i + winBins; k++) after += rms[k];
    before /= winBins;
    after /= winBins;

    const delta = (after - before) / maxRms;
    const ratio = after / Math.max(before, 0.005);

    if (delta > 0.14 && ratio > 1.38 && i - lastDropBin > winBins * 2) {
      // Snap drop to nearest bar if within 0.6s
      const rawSec = i / ENV_RATE;
      let snappedSec = rawSec;
      for (const bar of bars) {
        if (Math.abs(bar.sec - rawSec) < 0.6) {
          snappedSec = bar.sec;
          break;
        }
      }
      const sec = Number(snappedSec.toFixed(3));
      drops.push({
        index: drops.length + 1,
        sec,
        frame: Math.round(sec * fps),
        intensity: Number(Math.min(1, delta * 2.5).toFixed(3)),
      });
      lastDropBin = i;
    }
  }

  // Coarse 2-bar energy sections
  const sections = [];
  for (let i = 0; i < bars.length; i += 2) {
    const startSec = bars[i].sec;
    const endSec = bars[i + 2]?.sec ?? rms.length / ENV_RATE;
    const startBin = Math.floor(startSec * ENV_RATE);
    const endBin = Math.min(rms.length, Math.ceil(endSec * ENV_RATE));
    let sum = 0;
    for (let b = startBin; b < endBin; b++) sum += rms[b];
    const avgNorm = (sum / Math.max(1, endBin - startBin)) / maxRms;
    const energy = avgNorm < 0.35 ? "low" : avgNorm < 0.68 ? "medium" : "high";
    sections.push({
      startBar: bars[i].bar,
      startSec: Number(startSec.toFixed(3)),
      startFrame: Math.round(startSec * fps),
      endSec: Number(endSec.toFixed(3)),
      endFrame: Math.round(endSec * fps),
      energy,
      level: Number(avgNorm.toFixed(3)),
    });
  }

  return { drops, sections };
}

function buildCueMap(bars, beats, hits, drops) {
  const cues = {};
  for (const b of bars) {
    cues[`bar:${b.bar}`] = { sec: b.sec, frame: b.frame };
    // Also populate mid-bar cues (e.g. bar:2+2beats)
    for (let offset = 1; offset < beatsPerBar; offset++) {
      const target = beats[b.beatIndex + offset];
      if (target) {
        cues[`bar:${b.bar}+${offset}beat${offset === 1 ? "" : "s"}`] = {
          sec: target.sec,
          frame: target.frame,
        };
      }
    }
  }
  for (const h of hits) {
    cues[`hit:${h.index}`] = { sec: h.sec, frame: h.frame };
  }
  for (const d of drops) {
    cues[`drop:${d.index}`] = { sec: d.sec, frame: d.frame };
  }
  return cues;
}

const samples = decodeMonoPcm(inputPath);
const durationSec = Number((samples.length / SAMPLE_RATE).toFixed(3));
const durationFrames = Math.round(durationSec * fps);

const { onset, rms } = computeEnvelopes(samples);
const bpm = estimateBpm(onset);
const { beats, bars, downbeatPhase } = buildBeatGrid(onset, rms, bpm, durationSec);
const hits = detectHits(onset);
const { drops, sections } = detectDropsAndSections(rms, bars);
const cues = buildCueMap(bars, beats, hits, drops);

const result = {
  source: path.relative(process.cwd(), inputPath),
  fps,
  bpm,
  beatsPerBar,
  downbeatPhase,
  durationSec,
  durationFrames,
  bars,
  beats,
  hits,
  drops,
  sections,
  cues,
};

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(result, null, 2), "utf8");

console.log(`Beat analysis complete -> ${path.relative(process.cwd(), outPath)}`);
console.log(
  `  BPM: ${bpm} | Duration: ${durationSec}s (${durationFrames}f @ ${fps}fps) | Bars: ${bars.length} | Beats: ${beats.length} | Hits: ${hits.length} | Drops: ${drops.length}`,
);
console.log("\nFirst bars:");
for (const b of bars.slice(0, 8)) {
  console.log(`  bar:${b.bar.toString().padEnd(2)}  ${b.sec.toFixed(2)}s  (f${b.frame})`);
}
if (drops.length > 0) {
  console.log("\nDrops:");
  for (const d of drops) {
    console.log(`  drop:${d.index}  ${d.sec.toFixed(2)}s  (f${d.frame}, intensity=${d.intensity})`);
  }
}
if (hits.length > 0) {
  console.log("\nTop hits:");
  for (const h of [...hits].sort((a, b) => b.strength - a.strength).slice(0, 6)) {
    console.log(`  hit:${h.index.toString().padEnd(2)}  ${h.sec.toFixed(2)}s  (f${h.frame}, strength=${h.strength})`);
  }
}
