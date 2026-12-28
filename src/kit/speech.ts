import type { DuckingRange } from "./AudioBed";
import type { Cut } from "./edit";
import type { Take } from "./footage";
import type { TimedWord } from "./SyncedCaptions";

export interface SpeechOptions {
  /** A silence longer than this is cut, in seconds (default 0.45) */
  pause?: number;
  /** Seconds that stay before and after what is said (default 0.12 and 0.18) */
  before?: number;
  after?: number;
  /** Words that are left out when they stand alone, such as "um". Compared without case and punctuation */
  drop?: string[];
}

const plain = (word: string) => word.toLowerCase().replace(/[^\p{L}\p{N}']/gu, "");

/**
 * Cuts the silences and the "um" out of somebody talking, from the words that `pnpm audio:words` found. Give the
 * result to `createEdit()`. It never cuts inside a word.
 */
export const speechCuts = (words: TimedWord[], { pause = 0.45, before = 0.12, after = 0.18, drop = [] }: SpeechOptions = {}): Cut[] => {
  const unwanted = new Set(drop.map(plain));
  const cuts: Cut[] = [];
  let going = false;
  words.forEach(({ word, startMs, endMs }, i) => {
    const wanted = !unwanted.has(plain(word));
    const last = cuts.at(-1);
    if (wanted && going && last && startMs / 1000 - (words[i - 1] as TimedWord).endMs / 1000 <= pause) last.out = endMs / 1000;
    else if (wanted) cuts.push({ in: startMs / 1000, out: endMs / 1000 });
    going = wanted;
  });
  // A little room on both sides, but never into the word next to it, also when that one was dropped.
  const round = (n: number) => Math.round(n * 1000) / 1000;
  return cuts.map((cut) => {
    const said = words.filter(({ endMs }) => endMs / 1000 <= cut.in).at(-1);
    const next = words.find(({ startMs }) => startMs / 1000 >= cut.out);
    return {
      in: round(Math.max(cut.in - before, said ? said.endMs / 1000 : 0)),
      out: round(Math.min(cut.out + after, next ? next.startMs / 1000 : Number.POSITIVE_INFINITY)),
    };
  });
};

/** Where the music steps back: every stretch with words in it. `from` is the frame on which the voice starts. */
export const speechDucking = (words: TimedWord[], fps: number, from = 0, gap = 0.6): DuckingRange[] =>
  words.reduce<DuckingRange[]>((ranges, { startMs, endMs }) => {
    const [start, end] = [from + Math.round((startMs / 1000) * fps), from + Math.round((endMs / 1000) * fps)];
    const last = ranges.at(-1);
    if (last && start - last.to <= gap * fps) last.to = end;
    else ranges.push({ from: start, to: end });
    return ranges;
  }, []);

export interface TalkOptions extends SpeechOptions, Pick<Take, "focus" | "look" | "volume"> {
  /** Second of the film in which it starts (default 0) */
  from?: number;
  /** For the timeline (default "Talking") */
  what?: string;
  /** Sizes that take turns from cut to cut, so that a jump looks like a second camera (default 1 and 1.1) */
  zooms?: number[];
}

/**
 * Somebody talking to the camera, without the silences: takes for `<Footage>`, and the words at their second of the
 * film, for `<SyncedCaptions>` and `speechDucking()`. `to` is the second in which it is over.
 */
export const talk = (src: string, words: TimedWord[], { from = 0, what = "Talking", zooms = [1, 1.1], focus, look, volume = 1, ...options }: TalkOptions = {}) => {
  const takes: Take[] = [];
  const said: TimedWord[] = [];
  let to = from;
  for (const [i, cut] of speechCuts(words, options).entries()) {
    const start = to;
    to += cut.out - cut.in;
    takes.push({ src, what, from: start, to, in: cut.in, zoom: zooms[i % zooms.length], focus, look, volume, voice: true });
    const moved = (ms: number) => Math.round(ms + (start - cut.in) * 1000);
    for (const { word, startMs, endMs } of words) if (startMs > cut.in * 1000 - 1 && endMs < cut.out * 1000 + 1) said.push({ word, startMs: moved(startMs), endMs: moved(endMs) });
  }
  return { takes, words: said, to };
};
