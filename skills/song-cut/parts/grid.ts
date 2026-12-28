/**
 * Frames from a song's tempo. Copy this file into the video's folder.
 *
 * Every frame is rounded DOWN: a frame stays on screen until the next one, so a change on the frame that
 * contains the beat is never seen after it is heard. `Math.round` puts half of all cuts late.
 */
export interface SongGridOptions {
  /** From `song-sheet.mjs`. Use both decimals: 1% off is a quarter of a second after 30 s. */
  bpm: number;
  /** Second of the VIDEO on which bar `oneBar` starts */
  one: number;
  oneBar?: number;
  fps: number;
  beatsPerBar?: number;
}

export interface SongGrid {
  /** Frame of a beat. `at(9)` is the first beat of bar 9, `at(9, 2.5)` the "and" after its second beat. */
  at: (bar: number, beat?: number) => number;
  /** Frames for a number of bars, for the length of a video or a scene */
  length: (bars: number) => number;
  /** Frames of a repeating pattern: `pattern(3, 8, [1, 2.5, 4, 6], 2)` is a kick on those beats of every two bars */
  pattern: (fromBar: number, bars: number, beats: number[], loopBars?: number) => number[];
  /** Milliseconds from a frame to the nearest half beat. Negative is early (good), positive is late. */
  offset: (frame: number) => number;
  framesPerBeat: number;
}

export const songGrid = ({ bpm, one, oneBar = 1, fps, beatsPerBar = 4 }: SongGridOptions): SongGrid => {
  const beatSec = 60 / bpm;
  const at = (bar: number, beat = 1) =>
    Math.floor((one + ((bar - oneBar) * beatsPerBar + beat - 1) * beatSec) * fps + 1e-6);
  return {
    at,
    length: (bars) => Math.ceil(bars * beatsPerBar * beatSec * fps - 1e-6),
    pattern: (fromBar, bars, beats, loopBars = 1) =>
      Array.from({ length: Math.ceil(bars / loopBars) }, (_, i) =>
        beats.map((beat) => at(fromBar + i * loopBars, beat)),
      ).flat(),
    offset: (frame) => {
      const half = beatSec / 2;
      const count = (frame / fps - one) / half;
      return 1000 * half * (count - Math.round(count));
    },
    framesPerBeat: beatSec * fps,
  };
};

/**
 * Where to start the song, so that its drop falls on bar `dropBar` of the video. Audio can only be trimmed by whole
 * frames, so bar 1 starts a few milliseconds into the video: give both values on.
 *
 *   const { startSec, one } = startForDrop({ dropSec: 49.92, dropBar: 5, bpm: 121.3, fps: 30 });
 *   const grid = songGrid({ bpm: 121.3, one, fps: 30 });
 *   <SongTrack src="..." startSec={startSec} />
 */
export const startForDrop = ({ dropSec, dropBar, bpm, fps, beatsPerBar = 4 }: {
  /** Second of the SONG on which the drop falls */
  dropSec: number;
  dropBar: number;
  bpm: number;
  fps: number;
  beatsPerBar?: number;
}): { startSec: number; one: number } => {
  const bar = (beatsPerBar * 60) / bpm;
  const exact = dropSec - (dropBar - 1) * bar;
  if (exact < 0) {
    throw new Error(`The song has only ${Math.floor(dropSec / bar)} whole bars before the drop. Use dropBar ${Math.floor(dropSec / bar) + 1} or less.`);
  }
  const startSec = Math.floor(exact * fps + 1e-6) / fps;
  return { startSec, one: exact - startSec };
};

export interface SpokenWord {
  word: string;
  startMs: number;
  endMs: number;
}

const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/**
 * Frame on which a word is spoken, from the `.captions.json` of `pnpm audio:tts`. It is one frame early by default:
 * text and pictures may come before the word, never after it.
 */
export const wordFrame = (
  words: SpokenWord[],
  text: string,
  { fps, from = 0, nth = 1, edge = "start", lead = 1 }: {
    fps: number;
    /** Frame on which the narration file starts */
    from?: number;
    nth?: number;
    edge?: "start" | "end";
    lead?: number;
  },
): number => {
  const found = words.filter((w) => plain(w.word) === plain(text))[nth - 1];
  if (!found) throw new Error(`"${text}" (number ${nth}) is not in the narration: ${words.map((w) => w.word).join(" ")}`);
  const ms = edge === "start" ? found.startMs : found.endMs;
  return Math.max(0, from + Math.floor((ms / 1000) * fps + 1e-6) - lead);
};
