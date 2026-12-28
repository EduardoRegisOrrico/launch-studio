/**
 * Compares two versions of a film's sound moment by moment, as loudness in LUFS: the voice against everything else, and
 * the mix against what is left of it on a phone. Every value is for 0.4 s of sound, and there are ten in a second.
 */
import { spawnSync } from "node:child_process";

const SILENCE = -70;
const TENTH = 0.1;
const power = (db) => 10 ** (db / 10);
const decibels = (p) => 10 * Math.log10(Math.max(p, 1e-12));
const mean = (list) => list.reduce((sum, x) => sum + x, 0) / list.length;
const loudnessOf = (list) => decibels(mean(list.map(power)));

/** What a phone plays: one speaker, and little below 460 Hz. Where the number comes from is in skills/video-sound. */
export const PHONE = "pan=stereo|c0=.5*c0+.5*c1|c1=.5*c0+.5*c1,highpass=f=460";
export const MONO = "pan=stereo|c0=.5*c0+.5*c1|c1=.5*c0+.5*c1";

/** The loudness of a file's sound, ten times a second */
export function loudness(file, filter) {
  const { stdout, stderr, status } = spawnSync(
    "ffmpeg",
    ["-v", "error", "-i", file, "-vn", "-af", `aformat=channel_layouts=stereo,${filter ? `${filter},` : ""}ebur128=metadata=1,ametadata=print:key=lavfi.r128.M:file=-`, "-f", "null", "-"],
    { encoding: "utf8", maxBuffer: 1 << 28 },
  );
  if (status !== 0) throw new Error(`ffmpeg could not listen to ${file}:\n${stderr}`);
  return [...stdout.matchAll(/lavfi\.r128\.M=(\S+)/g)].map(([, value]) => Math.max(SILENCE, Number(value) || SILENCE));
}

/** Stretches of `true` in a list of moments, at least `seconds` long */
function stretches(flags, seconds) {
  const found = [];
  for (let i = 0, start = -1; i <= flags.length; i++) {
    if (flags[i] && start < 0) start = i;
    else if (!flags[i] && start >= 0) {
      if ((i - start) * TENTH >= seconds) found.push([start, i - 1]);
      start = -1;
    }
  }
  return found;
}
/** A value covers the 0.4 s that end with it, so what it hears lies a little before. */
const second = (i) => Math.max(0, Number(((i - 1) * TENTH).toFixed(1)));

/** What is left of a sound when another one that is in it is taken out */
export const without = (sound, other) => sound.map((level, i) => Math.max(SILENCE, level - (other[i] ?? SILENCE) < 0.5 ? SILENCE : decibels(power(level) - power(other[i] ?? SILENCE))));

/**
 * How many LU the voice is above everything else while somebody speaks: over the whole film, and where it is closest
 * for a second and a half. Null when nobody speaks.
 */
export function voiceAbove(voice, rest) {
  const loudest = Math.max(...voice, SILENCE);
  if (loudest < -50) return null;
  const said = voice.flatMap((level, i) => (level > loudest - 15 ? [i] : []));
  const over = (list) => loudnessOf(list.map((i) => voice[i])) - loudnessOf(list.map((i) => rest[i] ?? SILENCE));
  let worst = { by: Number.POSITIVE_INFINITY, at: 0 };
  for (const start of said) {
    const near = said.filter((i) => i >= start && i < start + 15);
    if (near.length < 8) continue;
    const by = over(near);
    if (by < worst.by) worst = { by, at: second(start) };
  }
  const by = over(said);
  return { by: Number(by.toFixed(1)), worst: Number.isFinite(worst.by) ? { by: Number(worst.by.toFixed(1)), at: worst.at } : { by: Number(by.toFixed(1)), at: second(said[0]) } };
}

/** Moments that are clearly heard in the mix, and that another version of it loses by more than `most` LU */
export function lost(mix, other, { most, seconds = 0.4 }) {
  const usual = loudnessOf(mix.filter((level) => level > SILENCE).concat(SILENCE));
  return stretches(mix.map((level, i) => level > usual - 10 && level - (other[i] ?? SILENCE) > most), seconds).map(([from, to]) => {
    const range = (list) => loudnessOf(list.slice(from, to + 1).map((level) => level ?? SILENCE));
    return { from: second(from), to: second(to), by: Math.round(range(mix) - range(other)) };
  });
}
