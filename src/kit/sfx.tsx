import { Fragment } from "react";
import { useVideoConfig } from "remotion";
import { SfxCue } from "./AudioBed";
import library from "./sfx-library.json";

type StudioSound = "click" | "key" | "pop" | "chime" | "whoosh";
export type LibrarySound = keyof typeof library;
export type SfxName = StudioSound | LibrarySound;

export interface SfxEvent {
  at: number;
  sound: SfxName;
  /** Multiplier on the sound's calibrated level (default 1) */
  volume?: number;
  /** One take of a library sound, counted from 1. Left out, the takes alternate by themselves. */
  take?: number;
  /** The sound's strongest moment falls on `at`, instead of its start. See `land()`. */
  land?: boolean;
}

/**
 * The studio palette: one family of soft wood knocks, plus a chime and a whoosh.
 * Levels were calibrated by ear and by band in finished videos, against a music
 * bed at -22 dB RMS. Sounds with several files rotate so repeats never sound copied.
 */
const PALETTE: Record<StudioSound, { files: string[]; level: number }> = {
  click: { files: ["sfx/wood/click.wav"], level: 1.33 },
  key: {
    files: Array.from({ length: 8 }, (_, i) => `sfx/wood/key-${i + 1}.wav`),
    level: 0.47,
  },
  pop: { files: ["sfx/wood/pop-1.wav", "sfx/wood/pop-2.wav"], level: 1.23 },
  chime: { files: ["sfx/chime-success.wav"], level: 0.19 },
  whoosh: { files: ["sfx/whoosh-subtle.wav"], level: 0.2 },
};
const REFERENCE_DB = -22;

interface LibraryEntry {
  group: string;
  play: string;
  /** `file` is inside `public/sfx/library`. `peak` is the second where the take is strongest. */
  takes: { file: string; seconds: number; peak: number; level: number }[];
}

/** Which take the nth use of a sound plays. */
const takeOf = ({ play, takes }: LibraryEntry, nth: number): number => {
  if (play === "pick") return 0;
  if (play === "rotate" || takes.length < 2) return nth % takes.length;
  // "climb": up the notes, then back down, without playing the ends twice.
  const step = nth % (2 * takes.length - 2);
  return step < takes.length ? step : 2 * takes.length - 2 - step;
};

const resolve = (event: SfxEvent, nth: number) => {
  if (Object.hasOwn(PALETTE, event.sound)) {
    const { files, level } = PALETTE[event.sound as StudioSound];
    return { src: files[(nth * 5 + 3) % files.length], level, peak: 0 };
  }
  const entry: LibraryEntry = library[event.sound as LibrarySound];
  const take = event.take === undefined ? takeOf(entry, nth) : event.take - 1;
  if (!entry.takes[take]) {
    throw new Error(`"${event.sound}" has takes 1 to ${entry.takes.length}, not ${event.take}.`);
  }
  return { src: `sfx/library/${entry.takes[take].file}`, ...entry.takes[take] };
};

/** `cue("click")(at)`: curried so a list of frames maps straight to events. */
export const cue =
  (sound: SfxName, volume?: number, take?: number) =>
  (at: number): SfxEvent => ({ at: Math.round(at), sound, volume, take });

/**
 * Like `cue()`, but the sound starts early so its strongest moment falls on the frame:
 * `land("riser-2s")(cutAt)` grows into the cut, `land("whoosh-fast")(fastestAt)` peaks with the move.
 */
export const land =
  (sound: LibrarySound, volume?: number, take?: number) =>
  (at: number): SfxEvent => ({ ...cue(sound, volume, take)(at), land: true });

/** Drops keystrokes closer than `minGap` frames: ~10 keys/s is as fast as typing reads. */
export const thinKeys = (frames: number[], minGap = 3): number[] =>
  frames.reduce<number[]>((kept, f) => {
    if (kept.length === 0 || f - kept[kept.length - 1] >= minGap) kept.push(f);
    return kept;
  }, []);

/**
 * Plays a scene's sound cues. Give it `musicDb` (e.g. from `fitMusic().levelDb`) and each
 * sound follows the music's loudness, so cues stay audible in the full section and
 * don't jump out in the quiet one.
 */
export const SfxTrack: React.FC<{
  cues: SfxEvent[];
  /** Music level in dB at a composition frame (default: the calibration reference) */
  musicDb?: (compositionFrame: number) => number;
  /** Composition frame where this scene starts, when `musicDb` is used inside a Sequence */
  sceneStart?: number;
}> = ({ cues, musicDb, sceneStart = 0 }) => {
  const { fps } = useVideoConfig();
  const played: Partial<Record<SfxName, number>> = {};
  return (
    <>
      {cues.map((event, i) => {
        if (event.at < 0) return null;
        const nth = played[event.sound] ?? 0;
        const { src, level, peak } = resolve(event, nth);
        played[event.sound] = nth + 1;
        const ride = musicDb
          ? 10 ** ((musicDb(sceneStart + event.at) - REFERENCE_DB) / 20)
          : 1;
        const human = event.sound === "key" ? 0.8 + 0.2 * (((nth * 37 + 11) % 10) / 10) : 1;
        return (
          <Fragment key={`${event.sound}-${event.at}-${i}`}>
            <SfxCue
              src={src}
              atFrame={event.at - (event.land ? Math.round(peak * fps) : 0)}
              volume={Math.min(1, level * (event.volume ?? 1) * ride * human)}
            />
          </Fragment>
        );
      })}
    </>
  );
};
