/**
 * Speech with the moment of every word, for captions and cuts: read by the free voice, or found in a
 * recording of a text we know, such as the person's own voice or a file from ElevenLabs.
 */
import { DEFAULT_VOICE } from "../../src/components/storyboard/voices.mjs";
import { StudioError } from "../lib/studio.mjs";
import { RATE, sayOnce } from "./engine.mjs";

/** @typedef {{ word: string, startMs: number, endMs: number }} Word */

/** Pause between two sentences, in seconds. */
const PAUSE = 0.32;
const STEP = Math.round(RATE / 100);

/** Loudness of every hundredth of a second, as the average of its samples' power. */
function envelope(samples) {
  const power = new Float32Array(Math.ceil(samples.length / STEP));
  for (let i = 0; i < samples.length; i++) power[Math.floor(i / STEP)] += samples[i] ** 2 / STEP;
  return power.map(Math.sqrt);
}

/** Which hundredths have speech in them. A recording is quieter or louder than another, so it is relative. */
function voiced(samples) {
  const level = envelope(samples);
  const usual = level.slice().sort((a, b) => b - a)[Math.floor(level.length / 10)];
  return [...level].map((x) => x > usual * 0.06);
}

/** Hundredths of silence between two words. From LONG on it is surely a pause. A "t" or a "p" has a shorter silence inside. */
const SHORT = 6;
const LONG = 12;
/** A mark in the text where a voice usually pauses. */
const STOPS = /[,;:.!?…]["”»)]?$/;

/** The silences between the first and the last sound, in seconds. */
function pausesIn(speech, shortest) {
  const pauses = [];
  for (let i = speech.indexOf(true), quiet = 0; i <= speech.lastIndexOf(true); i++) {
    if (!speech[i]) quiet++;
    else {
      if (quiet >= shortest) pauses.push({ from: (i - quiet) / 100, to: i / 100, length: quiet });
      quiet = 0;
    }
  }
  return pauses;
}

/** Japanese has no spaces between words. */
const split = (text, language) => (language === "ja" ? [...new Intl.Segmenter("ja", { granularity: "word" }).segment(text)].reduce((all, { segment, isWordLike }) => (isWordLike || !all.length ? [...all, segment] : [...all.slice(0, -1), all.at(-1) + segment]), []) : text.trim().split(/\s+/));

/** How long a word takes to say, compared with others. A digit is said as a whole word. */
const length = (word) => (word.match(/[\p{L}\p{M}]/gu)?.length ?? 0) + 4 * (word.match(/\p{N}/gu)?.length ?? 0) + 1.2;
const total = (words) => words.reduce((sum, word) => sum + length(word), 0);

/**
 * The moment of each word in one sentence. The engine does not say, so the words are spread between
 * the pauses it makes at punctuation. Against Whisper, starts are off by 0.1 s, half of the time by less.
 */
function timeWords(words, samples) {
  const speech = voiced(samples);
  const start = speech.indexOf(true) / 100;
  const end = (speech.lastIndexOf(true) + 1) / 100;
  const pauses = pausesIn(speech, SHORT);
  const groups = words.reduce((all, word) => (all.length && !STOPS.test(all.at(-1).at(-1)) ? [...all.slice(0, -1), [...all.at(-1), word]] : [...all, [word]]), []);
  const timed = [];
  let from = start;
  let said = 0;
  groups.forEach((group, i) => {
    said += total(group);
    const guess = start + ((end - start) * said) / total(words);
    const middle = ({ from: a, to: b }) => Math.abs((a + b) / 2 - guess);
    // Some commas get only a short pause. Those count close by, and the longest wins.
    const near = pauses.filter((each) => each.from > from + 0.1 && middle(each) < (each.length < LONG ? 0.25 : 0.8)).sort((a, b) => middle(a) - middle(b));
    const pause = i === groups.length - 1 ? { from: end, to: end } : (near.find((each) => each.length >= LONG) ?? near.sort((a, b) => b.length - a.length)[0]);
    const until = pause?.from ?? guess;
    const pace = (until - from) / total(group);
    for (const word of group) {
      timed.push({ word, start: from, end: from + length(word) * pace });
      from += length(word) * pace;
    }
    from = pause?.to ?? guess;
  });
  return timed;
}

const round = ({ word, start, end }) => ({ word, startMs: Math.round(start * 1000), endMs: Math.round(end * 1000) });

/** Sentences to read one at a time. A very short one is read with its neighbor, or it sounds cut out. */
function sentences(text, language) {
  const all = [...new Intl.Segmenter(language, { granularity: "sentence" }).segment(text.replace(/\s+/g, " ").trim())].map(({ segment }) => segment.trim()).filter(Boolean);
  return all.reduce((kept, each) => (kept.length && Math.min(kept.at(-1).length, each.length) < 16 ? [...kept.slice(0, -1), `${kept.at(-1)}${language === "ja" ? "" : " "}${each}`] : [...kept, each]), []);
}

/**
 * Brings speech to one level, so every line sits the same over the music.
 * Only the parts with a voice count, and the loudest moment stays below full scale.
 */
export function level(samples, target = -20) {
  const heard = envelope(samples).filter((x) => x > 0.003);
  const loudness = 10 * Math.log10(heard.reduce((sum, x) => sum + x * x, 0) / (heard.length || 1));
  const peak = samples.reduce((most, x) => Math.max(most, Math.abs(x)), 1e-6);
  const gain = Math.min(10 ** ((target - loudness) / 20), 0.89 / peak);
  return samples.map((x) => x * gain);
}

/** Reads a text with the free voice. @returns {{ samples: Float32Array, words: Word[] }} */
export function speak(text, { speaker, language, speed = 1, take }) {
  const parts = [];
  const words = [];
  let at = 0;
  for (const sentence of sentences(text, language)) {
    const samples = sayOnce(sentence, { speaker, language, speed, take });
    const speech = voiced(samples);
    if (!speech.includes(true)) throw new StudioError(`The voice could not read "${sentence}". Write it with letters and simple punctuation.`);
    const cut = samples.slice(Math.max(0, speech.indexOf(true) - 3) * STEP, (speech.lastIndexOf(true) + 8) * STEP);
    if (at) {
      parts.push(new Float32Array(Math.round((PAUSE / speed) * RATE)));
      at += parts.at(-1).length / RATE;
    }
    parts.push(cut);
    for (const { word, start, end } of timeWords(split(sentence, language), cut)) words.push(round({ word, start: at + start, end: at + end }));
    at += cut.length / RATE;
  }
  const samples = new Float32Array(parts.reduce((sum, part) => sum + part.length, 0));
  parts.reduce((offset, part) => (samples.set(part, offset), offset + part.length), 0);
  return { samples: level(samples), words };
}

// ---------------------------------------------------------------- Finding a text in a recording

const WINDOW = 1024;
const HOP = 704; // 16 ms
const BANDS = 26;
const SHAPES = 13;

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [re[i], re[j], im[i], im[j]] = [re[j], re[i], im[j], im[i]];
  }
  for (let size = 2; size <= n; size <<= 1) {
    for (let k = 0; k < size / 2; k++) {
      const c = Math.cos((-2 * Math.PI * k) / size);
      const s = Math.sin((-2 * Math.PI * k) / size);
      for (let p = k; p < n; p += size) {
        const q = p + size / 2;
        const x = re[q] * c - im[q] * s;
        const y = re[q] * s + im[q] * c;
        [re[q], im[q]] = [re[p] - x, im[p] - y];
        re[p] += x;
        im[p] += y;
      }
    }
  }
}

const mel = (hz) => 2595 * Math.log10(1 + hz / 700);
/** Edges of the bands an ear hears as equally wide, as places in the spectrum. */
const EDGES = Array.from({ length: BANDS + 2 }, (_, i) => ((700 * (10 ** ((mel(80) + ((mel(7600) - mel(80)) * i) / (BANDS + 1)) / 2595) - 1)) * WINDOW) / RATE);

/** What each moment sounds like, without the pitch: the same word is close to itself in any voice. */
function soundOf(samples) {
  const frames = Array.from({ length: Math.max(1, Math.floor((samples.length - WINDOW) / HOP) + 1) }, (_, t) => {
    const re = Float64Array.from({ length: WINDOW }, (_, i) => ((samples[t * HOP + i] ?? 0) - 0.97 * (samples[t * HOP + i - 1] ?? 0)) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (WINDOW - 1))));
    const im = new Float64Array(WINDOW);
    fft(re, im);
    const bands = Array.from({ length: BANDS }, (_, b) => {
      let sum = 1e-6;
      for (let i = Math.ceil(EDGES[b]); i < EDGES[b + 2]; i++) sum += (re[i] ** 2 + im[i] ** 2) * (i < EDGES[b + 1] ? (i - EDGES[b]) / (EDGES[b + 1] - EDGES[b]) : (EDGES[b + 2] - i) / (EDGES[b + 2] - EDGES[b + 1]));
      return Math.log(sum);
    });
    return Float32Array.from({ length: SHAPES }, (_, k) => bands.reduce((sum, band, b) => sum + band * Math.cos((Math.PI * k * (b + 0.5)) / BANDS), 0));
  });
  // Microphones and voices differ by a constant and a spread. Loudness counts double: it tells speech from pauses.
  for (let k = 0; k < SHAPES; k++) {
    const mean = frames.reduce((sum, frame) => sum + frame[k], 0) / frames.length;
    const spread = Math.sqrt(frames.reduce((sum, frame) => sum + (frame[k] - mean) ** 2, 0) / frames.length) || 1;
    for (const frame of frames) frame[k] = ((frame[k] - mean) / spread) * (k ? 1 : 2);
  }
  return frames;
}

/** Stretches one row of moments over another so that they sound alike (dynamic time warping). */
function warp(ours, theirs) {
  const width = theirs.length;
  const cost = new Float32Array(ours.length * width);
  const came = new Uint8Array(ours.length * width);
  for (let i = 0; i < ours.length; i++) {
    for (let j = 0; j < width; j++) {
      let apart = 0;
      for (let k = 0; k < SHAPES; k++) apart += (ours[i][k] - theirs[j][k]) ** 2;
      const before = [i && j ? cost[(i - 1) * width + j - 1] : i || j ? Infinity : 0, i ? cost[(i - 1) * width + j] : Infinity, j ? cost[i * width + j - 1] : Infinity];
      const best = before.indexOf(Math.min(...before));
      cost[i * width + j] = before[best] + Math.sqrt(apart);
      came[i * width + j] = best;
    }
  }
  const at = new Float64Array(ours.length);
  for (let i = ours.length - 1, j = width - 1; i >= 0 && j >= 0; ) {
    at[i] = j; // the walk goes backwards, so the first moment that fits stays
    const step = came[i * width + j];
    if (step !== 2) i--;
    if (step !== 1) j--;
  }
  return { at, apart: cost.at(-1) };
}

/**
 * A script that is right sounds closer to the recording than the same script played backwards. Measured on 132
 * pairs of voices: this notices every other text and every changed order, and a missing sentence
 * two times out of three. A right script only fails when someone speaks very slowly with long pauses.
 */
const SAME_TEXT = 0.915;

/**
 * Finds texts in one recording that says them in this order, by stretching the free voice over it.
 * `matches` is false when the recording seems to say something else.
 * @returns {{ lines: Word[][], matches: boolean }}
 */
export function follow(samples, texts, language) {
  let at = 0;
  const read = texts.map((text) => {
    const line = { ...speak(text, { speaker: DEFAULT_VOICE, language }), from: at };
    at += line.samples.length + Math.round(PAUSE * RATE);
    return line;
  });
  const ours = new Float32Array(at);
  for (const line of read) ours.set(line.samples, line.from);
  const [reading, recording] = [soundOf(ours), soundOf(samples)];
  const { at: heardAt, apart } = warp(reading, recording);
  const backwards = warp(reading.toReversed(), recording);

  const speech = voiced(samples);
  const moment = (from, ms) => (heardAt[Math.max(0, Math.min(heardAt.length - 1, Math.round((from + (ms / 1000) * RATE) / HOP)))] * HOP) / RATE;
  const lines = read.map(({ words, from }) => words.map(({ word, startMs, endMs }) => ({ word, start: moment(from, startMs), end: moment(from, endMs) })));
  const all = lines.flat();
  const pauses = pausesIn(speech, LONG);
  all.forEach((each, i) => {
    const before = all[i - 1];
    if (before) {
      // After a comma the word starts where the pause ends, also when the stretching put it a moment too early.
      const pause = STOPS.test(before.word) && pauses.find(({ from, to }) => each.start > from - 0.15 && each.start < to);
      if (pause) [before.end, each.start] = [Math.max(before.start + 0.05, Math.min(before.end, pause.from)), pause.to];
      each.start = Math.max(each.start, before.start + 0.05);
      each.end = Math.max(each.end, each.start + 0.05);
    }
    // A pause belongs to neither of the words around it.
    const limit = all[i + 1]?.start ?? speech.length / 100;
    while (each.start < limit - 0.05 && !speech[Math.round(each.start * 100)]) each.start += 0.01;
    while (each.end > each.start + 0.05 && !speech[Math.round(each.end * 100) - 1]) each.end -= 0.01;
    each.end = Math.max(each.end, each.start + 0.05);
  });
  return { lines: lines.map((words) => words.map(round)), matches: apart / backwards.apart < SAME_TEXT };
}

const ENDS = /[.!?。！？…]["”»)]?$/;

/** Words as short lines to read, each with its moment. A line never crosses into the next sentence. A long sentence is cut into parts of about the same length, after a comma if there is one near. */
export function phrases(words, language, longest = 42) {
  const space = language === "ja" ? "" : " ";
  const textOf = (part) => part.map(({ word }) => word).join(space);
  const parts = words.reduce((all, word) => (all.length && !(ENDS.test(all.at(-1).at(-1).word) && textOf(all.at(-1)).length > 12) ? [...all.slice(0, -1), [...all.at(-1), word]] : [...all, [word]]), []);
  return parts.flatMap((part) => {
    const count = Math.ceil(textOf(part).length / longest);
    const cuts = [0];
    for (let i = 1; i < count; i++) {
      const ideal = (textOf(part).length * i) / count;
      const places = part.map((_, n) => n).filter((n) => n > cuts.at(-1));
      const far = (n) => Math.abs(textOf(part.slice(0, n)).length - ideal) - (/[,;:]$/.test(part[n - 1].word) ? 10 : 0);
      if (places.length) cuts.push(places.reduce((best, n) => (far(n) < far(best) ? n : best)));
    }
    return cuts.map((from, i) => part.slice(from, cuts[i + 1])).map((line) => ({ text: textOf(line), startMs: line[0].startMs, endMs: line.at(-1).endMs }));
  });
}
