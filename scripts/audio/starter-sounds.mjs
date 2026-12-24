#!/usr/bin/env node
/**
 * Builds the studio's starter sounds and the example's song from plain math, so they are free
 * of anyone's license. Files that already exist are kept unless --force is given.
 *
 * Usage: node scripts/audio/starter-sounds.mjs [--out public] [--force]
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { ROOT, parseArgs, runMain } from "../lib/studio.mjs";

const RATE = 48_000;
const TAU = Math.PI * 2;
const midi = (note) => 440 * 2 ** ((note - 69) / 12);

/** Same noise on every run, so the files are reproducible. */
function noiseFrom(seed) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 31 - 1;
  };
}

function render(seconds, sample) {
  const out = new Float32Array(Math.round(seconds * RATE));
  for (let i = 0; i < out.length; i++) out[i] = sample(i / RATE, i);
  return out;
}

/** Brings a sound to a mean level in dB, then rounds off peaks above -1 dB. */
function level(samples, meanDb) {
  const rms = Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);
  const gain = 10 ** (meanDb / 20) / rms;
  const ceiling = 10 ** (-1 / 20);
  return samples.map((x) => ceiling * Math.tanh((x * gain) / ceiling));
}

const fadeOut = (t, end, length = 0.01) => Math.min(1, Math.max(0, (end - t) / length));

/** A knock on wood: a few short resonances and a tiny scrape at the start. */
function knock({ seconds, pitch, decay, seed }) {
  const noise = noiseFrom(seed);
  const partials = [[1, 1, 1], [2.71, 0.5, 0.6], [5.15, 0.24, 0.35]];
  return render(seconds, (t) => {
    const body = partials.reduce((sum, [ratio, gain, life]) => sum + gain * Math.sin(TAU * pitch * ratio * t) * Math.exp(-t / (decay * life)), 0);
    return (body + noise() * 0.5 * Math.exp(-t / 0.0015)) * Math.min(1, t / 0.0004) * fadeOut(t, seconds);
  });
}

function pop({ from, to, seed }) {
  const seconds = 0.1;
  const noise = noiseFrom(seed);
  let phase = 0;
  return render(seconds, (t) => {
    phase += (TAU * (from + (to - from) * (1 - Math.exp(-t / 0.018)))) / RATE;
    return (Math.sin(phase) + 0.25 * Math.sin(2 * phase) + noise() * 0.2 * Math.exp(-t / 0.002)) * Math.exp(-t / 0.024) * Math.min(1, t / 0.001) * fadeOut(t, seconds);
  });
}

const bell = (t, frequency, life) => (t < 0 ? 0 : Math.sin(TAU * frequency * t + 1.4 * Math.exp(-t / 0.09) * Math.sin(TAU * frequency * 3 * t)) * Math.exp(-t / life) * Math.min(1, t / 0.002));

const chime = () => render(0.72, (t) => (bell(t, midi(76), 0.2) + 0.9 * bell(t - 0.09, midi(83), 0.24)) * fadeOut(t, 0.72, 0.08));

/** Air moving past: noise through a filter that opens and closes. */
function whoosh() {
  const noise = noiseFrom(7);
  const seconds = 0.32;
  let low = 0;
  let band = 0;
  return render(seconds, (t) => {
    const x = t / seconds;
    const f = 2 * Math.sin((Math.PI * (500 + 2600 * Math.sin(Math.PI * x) ** 2)) / RATE);
    low += f * band;
    band += f * (noise() - low - 0.7 * band);
    return band * Math.sin(Math.PI * x ** 0.8) ** 2;
  });
}

// ---------------------------------------------------------------- The example's song

const BEAT = 0.5; // 120 beats per minute
const BAR = BEAT * 4;
const CHORDS = [[50, 57, 61, 64, 66], [47, 54, 57, 62, 66], [43, 55, 59, 62, 66], [45, 52, 57, 61, 64]]; // Dmaj9, Bm7, Gmaj7, A
const FINAL_HIT = 18.5 * BAR; // 37 s: beat 3 of bar 19, twelve bars after bar 7's
const LENGTH = 42;

function song() {
  const left = new Float32Array(LENGTH * RATE);
  const right = new Float32Array(LENGTH * RATE);
  const add = (at, seconds, pan, wet, sample) => {
    const start = Math.round(at * RATE);
    const count = Math.min(Math.round(seconds * RATE), left.length - start);
    for (let i = 0; i < count; i++) {
      const x = sample(i / RATE, i);
      left[start + i] += x * Math.cos((pan * Math.PI) / 2);
      right[start + i] += x * Math.sin((pan * Math.PI) / 2);
      send[start + i] += x * wet;
    }
  };
  const send = new Float32Array(LENGTH * RATE);

  const pad = (at, seconds, notes, gain) =>
    notes.forEach((note, n) => {
      for (const [detune, pan] of [[-0.05, 0.2], [0.05, 0.8]]) {
        const f = midi(note + detune);
        add(at, seconds + 0.5, pan, 0.4, (t) => {
          const shape = Math.min(1, t / 0.35) * Math.min(1, Math.max(0, (seconds + 0.5 - t) / 0.5));
          return gain * shape * (Math.sin(TAU * f * t + n) + 0.32 * Math.sin(TAU * 2 * f * t) + 0.12 * Math.sin(TAU * 3 * f * t));
        });
      }
    });
  const pluck = (at, note, gain, pan) => {
    const f = midi(note);
    add(at, 0.9, pan, 0.5, (t) => gain * Math.sin(TAU * f * t + 1.1 * Math.exp(-t / 0.05) * Math.sin(TAU * 2 * f * t)) * Math.exp(-t / 0.2) * Math.min(1, t / 0.003));
  };
  const bass = (at, note, seconds, gain) => {
    const f = midi(note);
    add(at, seconds, 0.5, 0, (t) => gain * (Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * 2 * f * t)) * Math.min(1, t / 0.008) * Math.min(1, (seconds - t) / 0.05));
  };
  const kick = (at, gain) => {
    let phase = 0;
    add(at, 0.35, 0.5, 0.03, (t) => {
      phase += (TAU * (46 + 95 * Math.exp(-t / 0.028))) / RATE;
      return gain * (Math.sin(phase) * Math.exp(-t / 0.12) + 0.25 * Math.sin(TAU * 1900 * t) * Math.exp(-t / 0.003));
    });
  };
  const hiss = noiseFrom(21);
  const hat = (at, gain) => {
    let last = 0;
    add(at, 0.06, 0.6, 0.1, (t) => {
      const x = hiss();
      const high = x - last;
      last = x;
      return gain * high * Math.exp(-t / 0.014);
    });
  };

  const ARP = [0, 2, 3, 4, 3, 2, 4, 3];
  for (let bar = 0; bar * BAR < FINAL_HIT; bar++) {
    const at = bar * BAR;
    const chord = CHORDS[bar % 4];
    const seconds = Math.min(BAR, FINAL_HIT - at);
    const full = bar >= 6;
    pad(at, seconds, chord.slice(1), full ? 0.034 : 0.03);
    for (let beat = 0; beat < seconds / BEAT; beat++) {
      if (bar > 0 || beat === 0) kick(at + beat * BEAT, beat === 0 ? 0.62 : 0.42);
      if (bar > 0) for (const half of [0.25]) hat(at + beat * BEAT + half, full ? 0.09 : 0.05);
    }
    for (let step = 0; step < (seconds / BEAT) * 2; step++) pluck(at + (step * BEAT) / 2, chord[ARP[step]] + 12, step % 4 === 0 ? 0.13 : 0.085, 0.3 + 0.4 * (step % 2));
    if (bar > 0) for (const [beat, long] of [[0, 1.4], [1.5, 0.4], [2, 1.4], [3.5, 0.4]]) if (beat * BEAT < seconds) bass(at + beat * BEAT, chord[0] - 12, long * BEAT, full ? 0.2 : 0.15);
  }
  kick(FINAL_HIT, 0.75);
  bass(FINAL_HIT, 38, 3.2, 0.2);
  pad(FINAL_HIT, 3, [57, 61, 64, 66, 69], 0.036);
  [74, 78, 81, 85].forEach((note, i) => pluck(FINAL_HIT + i * 0.02, note, 0.12, 0.3 + i * 0.13));

  reverb(send, left, right);
  const peak = Math.max(...[left, right].map((channel) => channel.reduce((max, x) => Math.max(max, Math.abs(x)), 0)));
  const gain = 10 ** (-2 / 20) / peak;
  return [left, right].map((channel) => channel.map((x, i) => x * gain * Math.min(1, (LENGTH - i / RATE) / 1.5)));
}

/** A small room: parallel echoes that lose their highs, slightly different on each side. */
function reverb(send, ...sides) {
  sides.forEach((side, s) => {
    for (const ms of [29.7, 37.1, 41.1, 43.7]) {
      const line = new Float32Array(Math.round(((ms + s * 0.7) / 1000) * RATE));
      let soft = 0;
      for (let i = 0; i < send.length; i++) {
        const echo = line[i % line.length];
        soft += 0.45 * (echo - soft);
        line[i % line.length] = send[i] + soft * 0.8;
        side[i] += echo * 0.16;
      }
    }
  });
}

// ---------------------------------------------------------------- Files

function wav(channels) {
  const frames = channels[0].length;
  const data = Buffer.alloc(44 + frames * channels.length * 2);
  data.write("RIFF", 0);
  data.writeUInt32LE(data.length - 8, 4);
  data.write("WAVEfmt ", 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(channels.length, 22);
  data.writeUInt32LE(RATE, 24);
  data.writeUInt32LE(RATE * channels.length * 2, 28);
  data.writeUInt16LE(channels.length * 2, 32);
  data.writeUInt16LE(16, 34);
  data.write("data", 36);
  data.writeUInt32LE(data.length - 44, 40);
  for (let i = 0; i < frames; i++) channels.forEach((channel, c) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, channel[i])) * 32767), 44 + (i * channels.length + c) * 2));
  return data;
}

/** Mean levels match what src/kit/sfx.tsx is calibrated for. */
const SOUNDS = {
  "sfx/wood/click.wav": () => level(knock({ seconds: 0.12, pitch: 620, decay: 0.02, seed: 3 }), -18.9),
  ...Object.fromEntries(
    [1180, 1320, 1240, 1410, 1130, 1360, 1290, 1460].map((pitch, i) => [`sfx/wood/key-${i + 1}.wav`, () => level(knock({ seconds: 0.05, pitch, decay: 0.009, seed: 40 + i }), -16.6)]),
  ),
  "sfx/wood/pop-1.wav": () => level(pop({ from: 380, to: 640, seed: 5 }), -19.8),
  "sfx/wood/pop-2.wav": () => level(pop({ from: 420, to: 730, seed: 6 }), -19.8),
  "sfx/chime-success.wav": () => level(chime(), -17.9),
  "sfx/whoosh-subtle.wav": () => level(whoosh(), -16.2),
};

await runMain(async () => {
  const { flags } = parseArgs(process.argv.slice(2));
  const out = path.resolve(ROOT, flags.out ?? "public");
  const wanted = (file) => (flags.force || !fs.existsSync(file)) && fs.mkdirSync(path.dirname(file), { recursive: true }) !== null;
  let made = 0;
  for (const [name, build] of Object.entries(SOUNDS)) {
    const file = path.join(out, name);
    if (!wanted(file)) continue;
    fs.writeFileSync(file, wav([build()]));
    made++;
  }
  const music = path.join(out, "projects/example/starter-song.mp3");
  if (wanted(music)) {
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", "pipe:0", "-b:a", "192k", music], { input: wav(song()), maxBuffer: 1 << 28 });
    made++;
  }
  console.log(made ? `Made ${made} sounds in ${out}` : "Every sound is already there. Use --force to make them again.");
});
