/**
 * The parts every sound of the studio is built from: noise, filters, struck objects, a room,
 * and the measures that decide how loud a sound plays. Plain math, no samples.
 *
 * A sound is one Float32Array (mono) or two of the same length (left and right).
 */
export const RATE = 48_000;
export const TAU = Math.PI * 2;
export const midi = (note) => 440 * 2 ** ((note - 69) / 12);
export const db = (value) => 10 ** (value / 20);

/** Same noise on every run, so the files are reproducible. */
export function noiseFrom(seed) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 31 - 1;
  };
}

/** Repeatable random numbers: `rnd()` is 0 to 1, `rnd(a, b)` is a to b. */
export function dice(seed) {
  let state = seed >>> 0;
  return (from = 0, to = 1) => {
    state = (state + 0x6d2b79f5) >>> 0;
    let x = Math.imul(state ^ (state >>> 15), state | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return from + (to - from) * (((x ^ (x >>> 14)) >>> 0) / 2 ** 32);
  };
}

export function render(seconds, sample) {
  const out = new Float32Array(Math.round(seconds * RATE));
  for (let i = 0; i < out.length; i++) out[i] = sample(i / RATE, i);
  return out;
}

export const fadeOut = (t, end, length = 0.01) => Math.min(1, Math.max(0, (end - t) / length));

/** Rises to 1 at `peak` (0 to 1) and falls again. Higher powers make a side steeper. */
export const hump = (x, peak = 0.5, rise = 2, fall = 2) => (x <= 0 || x >= 1 ? 0 : x < peak ? (x / peak) ** rise : ((1 - x) / (1 - peak)) ** fall);

/** From `a` to `b` in equal musical steps, which is how pitch is heard. */
export const glide = (a, b, x) => a * (b / a) ** Math.min(1, Math.max(0, x));

/** A filter whose frequency may change on every sample without going unstable. */
export class Filter {
  low = 0;
  band = 0;
  high = 0;
  #a = 0;
  #b = 0;
  run(x, hz, q = 0.7) {
    const g = Math.tan((Math.PI * Math.min(Math.max(hz, 10), 0.45 * RATE)) / RATE);
    const k = 1 / q;
    const a = 1 / (1 + g * (g + k));
    const v = x - this.#b;
    const band = a * this.#a + g * a * v;
    const low = this.#b + g * band;
    this.#a = 2 * band - this.#a;
    this.#b = 2 * low - this.#b;
    this.low = low;
    this.band = k * band;
    this.high = x - k * band - low;
    return this;
  }
}

/** Noise with as much energy in each octave: closer to air and paper than white noise. */
export function pinkFrom(rnd) {
  const s = [0, 0, 0];
  return () => {
    const white = rnd(-1, 1);
    s[0] = 0.99765 * s[0] + white * 0.099046;
    s[1] = 0.963 * s[1] + white * 0.2965164;
    s[2] = 0.57 * s[2] + white * 1.0526913;
    return (s[0] + s[1] + s[2] + white * 0.1848) * 0.35;
  };
}

// ---------------------------------------------------------------- Putting sounds together

export const sides = (sound) => (Array.isArray(sound) ? sound : [sound, sound]);
export const each = (sound, change) => (Array.isArray(sound) ? sound.map(change) : change(sound));
export const reverse = (sound) => each(sound, (side) => side.slice().reverse());
/** Rounds the peaks off and adds overtones, so a low sound is still heard on a small speaker. */
export const drive = (sound, amount) => each(sound, (side) => side.map((x) => Math.tanh(x * amount) / Math.tanh(amount)));

/** Lays sounds over each other: `[sound, at second, gain, pan]`, with pan from -1 (left) to 1. */
export function mix(...parts) {
  const length = Math.max(...parts.map(([sound, at = 0]) => Math.round(at * RATE) + sides(sound)[0].length));
  const mono = parts.every(([sound, , , pan = 0]) => !Array.isArray(sound) && pan === 0);
  const out = mono ? [new Float32Array(length)] : [new Float32Array(length), new Float32Array(length)];
  for (const [sound, at = 0, gain = 1, pan = 0] of parts) {
    const start = Math.round(at * RATE);
    out.forEach((channel, c) => {
      const side = sides(sound)[c];
      const g = gain * (mono ? 1 : Math.SQRT2 * Math.cos((Math.PI / 4) * (1 + (c === 0 ? pan : -pan))));
      for (let i = Math.max(0, -start); i < side.length; i++) channel[start + i] += side[i] * g;
    });
  }
  return mono ? out[0] : out;
}

/** A room around a sound: eight echoes that feed each other and lose their highs. `decay` is the time to fall 60 dB. */
export function room(sound, { decay = 0.8, wet = 0.25, size = 1, dark = 0.35 } = {}) {
  const [left, right] = sides(sound);
  const length = left.length + Math.round(decay * 0.9 * RATE);
  const out = [new Float32Array(length), new Float32Array(length)];
  const lines = [23.3, 29.9, 34.7, 41.3, 47.9, 53.3, 61.7, 68.9].map((ms) => ({ data: new Float32Array(Math.round((ms * size * RATE) / 1000)), soft: 0 }));
  const keep = lines.map(({ data }) => 10 ** ((-3 * data.length) / RATE / decay));
  const heard = new Float32Array(8);
  for (let i = 0; i < length; i++) {
    const dry = [left[i] ?? 0, right[i] ?? 0];
    let sum = 0;
    for (let n = 0; n < 8; n++) {
      const line = lines[n];
      line.soft += (1 - dark) * (line.data[i % line.data.length] - line.soft);
      heard[n] = line.soft * keep[n];
      sum += heard[n];
    }
    for (let n = 0; n < 8; n++) {
      const line = lines[n];
      line.data[i % line.data.length] = dry[n % 2] + heard[n] - sum / 4;
    }
    for (const c of [0, 1]) out[c][i] = dry[c] + wet * (heard[c] - heard[c + 2] + heard[c + 4] - heard[c + 6]);
  }
  return out;
}

/**
 * Removes what is below hearing, cuts the silence at both ends and sets the highest peak.
 * The sound starts on its first sample, so a click is never late.
 * With `seamless`, both ends stay as they are, so the end still runs into the start.
 */
export function finish(sound, { peak = -3, tail = 0.03, seamless = false } = {}) {
  const cleaned = (Array.isArray(sound) ? sound : [sound]).map((side) => {
    const filter = new Filter();
    // The filter needs a moment to settle, so a loop hears its own end first.
    if (seamless) for (const x of side.slice(-RATE)) filter.run(x, 24);
    return side.map((x) => filter.run(x, 24).high);
  });
  const loudest = Math.max(...cleaned.map((side) => side.reduce((max, x) => Math.max(max, Math.abs(x)), 0)));
  const over = (i, limit) => cleaned.some((side) => Math.abs(side[i]) > loudest * limit);
  if (seamless) return cleaned.map((side) => side.map((x) => (x / loudest) * db(peak)));
  let from = 0;
  let to = cleaned[0].length;
  while (from < to && !over(from, 0.004)) from++;
  while (to > from && !over(to - 1, 0.003)) to--;
  const count = to - from;
  const fade = Math.min(count / 4, tail * RATE);
  return cleaned.map((side) => side.slice(from, to).map((x, i) => (x / loudest) * db(peak) * Math.min(1, (i + 1) / 12, (count - 1 - i) / fade)));
}

// ---------------------------------------------------------------- Measuring

/** The two filters of ITU-R BS.1770 at 48 kHz: how loud each frequency is to a listener. */
function weighted(side) {
  const stages = [
    [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585],
    [1, -2, 1, -1.99004745483398, 0.99007225036621],
  ];
  return stages.reduce((input, [b0, b1, b2, a1, a2]) => {
    let [x1, x2, y1, y2] = [0, 0, 0, 0];
    return input.map((x) => {
      const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      [x2, x1, y2, y1] = [x1, x, y1, y];
      return y;
    });
  }, Float64Array.from(side));
}

/** Highest loudness over 400 ms, in LUFS. A short sound counts its silence, as an ear does. */
export function loudness(channels) {
  const power = new Float64Array(channels[0].length + 1);
  const heard = (channels.length === 1 ? [channels[0], channels[0]] : channels).map(weighted);
  for (let i = 0; i < channels[0].length; i++) power[i + 1] = power[i] + heard.reduce((sum, side) => sum + side[i] ** 2, 0);
  const span = 0.4 * RATE;
  let best = 0;
  for (let i = 0; i < power.length; i += 240) best = Math.max(best, power[Math.min(power.length - 1, i + span)] - power[i]);
  return -0.691 + 10 * Math.log10(best / span);
}

/** The second where the sound is strongest, over 10 ms. */
export function peakSecond(channels) {
  const span = 480;
  let best = [0, 0];
  for (let i = 0; i + 1 < channels[0].length; i += 48) {
    let sum = 0;
    for (const side of channels) for (let n = i; n < Math.min(side.length, i + span); n++) sum += side[n] ** 2;
    if (sum > best[0]) best = [sum, i];
  }
  return best[1] / RATE;
}

// ---------------------------------------------------------------- Files

export function wav(channels, rate = RATE) {
  const frames = channels[0].length;
  const data = Buffer.alloc(44 + frames * channels.length * 2);
  data.write("RIFF", 0);
  data.writeUInt32LE(data.length - 8, 4);
  data.write("WAVEfmt ", 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(channels.length, 22);
  data.writeUInt32LE(rate, 24);
  data.writeUInt32LE(rate * channels.length * 2, 28);
  data.writeUInt16LE(channels.length * 2, 32);
  data.writeUInt16LE(16, 34);
  data.write("data", 36);
  data.writeUInt32LE(data.length - 44, 40);
  for (let i = 0; i < frames; i++) channels.forEach((channel, c) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, channel[i])) * 32767), 44 + (i * channels.length + c) * 2));
  return data;
}
