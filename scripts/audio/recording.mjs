/** Turns a recording into a take: decoded, cut to the sound itself, clean at both ends, at full level. */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { Filter, RATE, db, peakSecond } from "./synth.mjs";

const run = promisify(execFile);
const HOP = RATE / 1000;

/** One array of samples per channel. A stereo file with the same sound on both sides becomes mono. */
export async function decode(file) {
  // Made stereo by ffmpeg, a mono file would lose 3 dB.
  const { stdout: count } = await run("ffprobe", ["-v", "error", "-select_streams", "a:0", "-show_entries", "stream=channels", "-of", "csv=p=0", file]);
  const mono = parseInt(count) === 1;
  const { stdout } = await run("ffmpeg", ["-v", "error", "-i", file, "-map", "0:a:0", "-ac", mono ? "1" : "2", "-ar", String(RATE), "-f", "f32le", "pipe:1"], { encoding: "buffer", maxBuffer: 2 ** 30 });
  const both = new Float32Array(stdout.buffer.slice(stdout.byteOffset, stdout.byteOffset + stdout.length));
  if (mono) return [Float64Array.from(both)];
  const left = Float64Array.from({ length: both.length / 2 }, (_, i) => both[2 * i]);
  const right = Float64Array.from({ length: both.length / 2 }, (_, i) => both[2 * i + 1]);
  return left.every((x, i) => Math.abs(x - right[i]) < 1e-4) ? [left] : [left, right];
}

const slice = (channels, from, to) => channels.map((side) => side.slice(Math.max(0, from), to));

/** Rumble below what any speaker here plays would only use up level. */
const clean = (channels) =>
  channels.map((side) => {
    const filter = new Filter();
    return side.map((x) => filter.run(x, 28).high);
  });

/** The strongest sample of each millisecond. */
function envelope(channels) {
  const steps = new Float64Array(Math.ceil(channels[0].length / HOP));
  for (const side of channels) side.forEach((x, i) => (steps[Math.floor(i / HOP)] = Math.max(steps[Math.floor(i / HOP)], Math.abs(x))));
  return steps;
}

/** The first and last millisecond of the sound. With `one`, the last of its first event. */
export function bounds(channels, { one = false, tight = false, designed = false } = {}) {
  const steps = envelope(channels);
  const top = Math.max(...steps);
  if (!(top > 0)) throw new Error("The recording is silent.");
  // The quietest part of a recording is the room it was made in. A designed sound has no room.
  const room = designed ? 0 : [...steps].sort((a, b) => a - b)[Math.floor(steps.length / (one ? 5 : 12))];
  const heard = (below, most) => Math.min(top * db(most), Math.max(top * db(below), room * 2));
  const start = steps.findIndex((x) => x > heard(one || tight ? -28 : -44, one || tight ? -20 : -34));
  const quiet = heard(one ? -36 : -56, one ? -24 : -40);
  let end = start;
  for (let i = start; i < steps.length; i++) {
    if (steps[i] > quiet) end = i;
    // A button goes down and comes up within this gap. A second click takes longer.
    else if (one && i - end > 170) break;
  }
  return [start, end];
}

/** The press and the release of a button that was recorded slowly, as one click of the usual length. */
export function click(recording) {
  const [, down] = bounds(recording, { one: true });
  const rest = recording.map((side) => side.slice((down + 60) * HOP));
  // What bounces quietly after the press is not the release: that is about as loud.
  const steps = envelope(rest);
  const top = Math.max(...steps);
  const up = steps.findIndex((x) => x > top * db(-14));
  // A hand on the mouse is heard before it clicks, so the press starts at its first loud moment.
  const all = envelope(recording);
  const from = all.findIndex((x) => x > Math.max(...all) * db(-14));
  const pressed = recording.map((side) => side.slice(Math.max(0, from - 4) * HOP, (down + 40) * HOP));
  return press(pressed, rest.map((side) => side.slice((up - 3) * HOP, (up + 160) * HOP)), 0.08);
}

/** Puts the release of a key after its press, as long as a finger rests on it. */
export function press(down, up, held = 0.092) {
  const [from] = bounds(down, { one: true });
  const [upFrom] = bounds(up, { one: true });
  const offset = from * HOP + Math.round(held * RATE);
  const sides = Math.max(down.length, up.length);
  const length = Math.max(down[0].length, offset + up[0].length - upFrom * HOP);
  return Array.from({ length: sides }, (_, side) => {
    const out = new Float64Array(length);
    out.set(down[side % down.length]);
    up[side % up.length].slice(upFrom * HOP).forEach((x, i) => (out[offset + i] += x));
    return out;
  });
}

function shape(channels, fadeIn, fadeOut) {
  const { length } = channels[0];
  const [a, b] = [fadeIn, fadeOut].map((seconds) => Math.max(1, Math.min(length / 2, Math.round(seconds * RATE))));
  return channels.map((side) => side.map((x, i) => x * Math.min(1, i / a) * Math.min(1, (length - 1 - i) / b) ** 1.5));
}

/** The end is folded into the start, so the bed repeats without a seam. */
function loop(channels, seconds = 1.5) {
  const n = Math.round(Math.min(seconds * RATE, channels[0].length / 4));
  return channels.map((side) => {
    const out = side.slice(0, side.length - n);
    for (let i = 0; i < n; i++) out[i] = side[i] * Math.sin((i / n) * Math.PI / 2) + side[side.length - n + i] * Math.cos((i / n) * Math.PI / 2);
    return out;
  });
}

function level(channels, peak) {
  const top = channels.reduce((most, side) => side.reduce((high, x) => Math.max(high, Math.abs(x)), most), 0);
  return channels.map((side) => side.map((x) => (x / top) * db(peak)));
}

/** See `sounds.mjs` for `one`, `most` and `around`. With `tight`, what is heard before the first loud moment is cut. */
export function prepare(recording, { one = false, tight = false, designed = false, most = Infinity, around, bed = false } = {}) {
  let channels = clean(recording);
  if (bed) {
    // The first and last half second often hold a hand on the recorder.
    const skip = Math.min(RATE / 2, channels[0].length / 20);
    return level(loop(slice(channels, skip, Math.min(channels[0].length - skip, skip + (most + 1.5) * RATE))), -6);
  }
  if (around) {
    const at = peakSecond(channels);
    channels = shape(slice(channels, Math.round((at - around[0]) * RATE), Math.round((at + around[1]) * RATE)), 0.12, 0.2);
  }
  const [start, end] = bounds(channels, { one, tight, designed });
  const from = Math.max(0, (start - 3) * HOP);
  const natural = (end + (one ? 45 : 60)) * HOP;
  const to = Math.min(channels[0].length, natural, from + most * RATE);
  return level(shape(slice(channels, from, to), 0.002, to < natural && to < channels[0].length ? 0.35 : 0.04), -1.5);
}
