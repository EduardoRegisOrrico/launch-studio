import { Fragment } from "react";
import { SfxCue } from "./AudioBed";

export type SfxName = "click" | "key" | "pop" | "chime" | "whoosh";

export interface SfxEvent {
  at: number;
  sound: SfxName;
  /** Multiplier on the sound's calibrated level (default 1) */
  volume?: number;
}

/**
 * The studio palette: one family of soft wood knocks, plus a chime and a whoosh.
 * Levels were calibrated by ear and by band in finished videos, against a music
 * bed at -22 dB RMS. Sounds with several files rotate so repeats never sound copied.
 */
const PALETTE: Record<SfxName, { files: string[]; level: number }> = {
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

/** `cue("click")(at)`: curried so a list of frames maps straight to events. */
export const cue =
  (sound: SfxName, volume?: number) =>
  (at: number): SfxEvent => ({ at: Math.round(at), sound, volume });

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
  const played: Partial<Record<SfxName, number>> = {};
  return (
    <>
      {cues.map((event, i) => {
        if (event.at < 0) return null;
        const { files, level } = PALETTE[event.sound];
        const nth = played[event.sound] ?? 0;
        played[event.sound] = nth + 1;
        const ride = musicDb
          ? 10 ** ((musicDb(sceneStart + event.at) - REFERENCE_DB) / 20)
          : 1;
        const human = event.sound === "key" ? 0.8 + 0.2 * (((nth * 37 + 11) % 10) / 10) : 1;
        return (
          <Fragment key={`${event.sound}-${event.at}-${i}`}>
            <SfxCue
              src={files[(nth * 5 + 3) % files.length]}
              atFrame={event.at}
              volume={Math.min(1, level * (event.volume ?? 1) * ride * human)}
            />
          </Fragment>
        );
      })}
    </>
  );
};
