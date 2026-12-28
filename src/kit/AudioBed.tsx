import { Audio, interpolate, Sequence, staticFile, useVideoConfig } from "remotion";
import type { MusicFit } from "./beats";
import { heard } from "./render";
import { speechDucking } from "./speech";
import type { TimedWord } from "./SyncedCaptions";

export interface DuckingRange {
  /** Frame when narration begins */
  from: number;
  /** Frame when narration ends */
  to: number;
}

interface AudioBedProps {
  /** Path inside /public, e.g. "projects/my-app/summer-launch/bg.mp3" */
  src: string;
  /** Base volume when no narration is playing (default 0.22) */
  volume?: number;
  /** Volume when ducked under narration (default 0.08, or 0.14 with `words`, and less when `volume` is low) */
  duckVolume?: number;
  /**
   * What is said, from `pnpm audio:tts`, `pnpm audio:words` or `talk()`: the music steps back under every stretch of
   * it, and comes back in the pauses.
   */
  words?: TimedWord[];
  /** Frame on which that voice starts (default 0) */
  wordsFrom?: number;
  /** Frame ranges where the music steps back, when there are no words to read them from */
  duckingRanges?: DuckingRange[];
  fadeInFrames?: number;
  fadeOutFrames?: number;
  /** Loop track if shorter than video */
  loop?: boolean;
  /** Cut from `fitMusic()`: the song skips on a bar line so its ending lands on the outro */
  fit?: MusicFit;
}

const DUCK_RAMP = 10;

/** How far the music steps back at a frame: 1 while someone speaks, 0 when nobody does. */
export const duckAt = (frame: number, ranges: DuckingRange[]): number =>
  ranges.reduce(
    (most, { from, to }) =>
      Math.max(
        most,
        interpolate(frame, [from - DUCK_RAMP, from, to, to + DUCK_RAMP], [0, 1, 1, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        }),
      ),
    0,
  );

/** Frames of overlap at a music cut: long enough to hide the click, too short to smear a kick. */
const SPLICE = 4;

/**
 * Background music bed with automatic fade-in, fade-out, and smooth ducking
 * during narration segments.
 */
export const AudioBed: React.FC<AudioBedProps> = ({
  src,
  volume = 0.22,
  words,
  wordsFrom = 0,
  duckingRanges = [],
  duckVolume = words ? Math.min(0.14, volume * 0.5) : Math.min(0.08, volume * 0.364),
  fadeInFrames = 24,
  fadeOutFrames = 36,
  loop = true,
  fit,
}) => {
  const { durationInFrames, fps } = useVideoConfig();
  const ranges = words ? [...duckingRanges, ...speechDucking(words, fps, wordsFrom)] : duckingRanges;

  const resolveVolume = (frame: number): number => {
    const enter =
      fadeInFrames > 0
        ? interpolate(frame, [0, fadeInFrames], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          })
        : 1;
    const exit =
      fadeOutFrames > 0
        ? interpolate(
            frame,
            [durationInFrames - fadeOutFrames, durationInFrames],
            [1, 0],
            {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            },
          )
        : 1;

    const level = volume + (duckVolume - volume) * duckAt(frame, ranges);
    return Math.max(0, level * enter * exit);
  };

  if (!heard("rest")) return null;
  if (!fit) return <Audio src={staticFile(src)} volume={resolveVolume} loop={loop} />;

  if (!fit.jump) {
    return (
      <Audio src={staticFile(src)} trimBefore={fit.startFrom} volume={resolveVolume} />
    );
  }
  const spliceAt = fit.jump.at - SPLICE / 2;
  // Equal-power crossfade, so the level doesn't dip in the middle of the cut.
  const splice = (frame: number) =>
    interpolate(frame, [spliceAt, spliceAt + SPLICE], [0, Math.PI / 2], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
  return (
    <>
      <Sequence name="Music A" durationInFrames={spliceAt + SPLICE} layout="none">
        <Audio
          src={staticFile(src)}
          trimBefore={fit.startFrom}
          volume={(f) => resolveVolume(f) * Math.cos(splice(f))}
        />
      </Sequence>
      <Sequence name="Music B" from={spliceAt} layout="none">
        <Audio
          src={staticFile(src)}
          trimBefore={fit.startFrom + fit.jump.skipFrames + spliceAt}
          volume={(f) => resolveVolume(f + spliceAt) * Math.sin(splice(f + spliceAt))}
        />
      </Sequence>
    </>
  );
};

interface NarrationTrackProps {
  /** Path inside /public, e.g. "projects/my-app/summer-launch/vo-01.mp3" */
  src: string;
  /** Frame when this narration clip starts (default 0) */
  from?: number;
  volume?: number;
  /** Optional playback speed adjustment (default 1) */
  playbackRate?: number;
}

/**
 * Voiceover track generated via `pnpm audio:tts`.
 */
export const NarrationTrack: React.FC<NarrationTrackProps> = ({
  src,
  from = 0,
  volume = 1,
  playbackRate = 1,
}) => {
  if (!heard("voice")) return null;
  return (
    <Sequence from={from} layout="none">
      <Audio
        src={staticFile(src)}
        volume={volume}
        playbackRate={playbackRate}
      />
    </Sequence>
  );
};

interface SfxCueProps {
  /** Path inside /public, e.g. "sfx/wood/click.wav" or "sfx/whoosh-subtle.wav" */
  src: string;
  /** Exact frame where the SFX fires */
  atFrame: number;
  /** Keep SFX subtle (default 0.45) */
  volume?: number;
}

/**
 * Fires a crisp sound effect at an exact frame (cursor click, scene transition, badge pop).
 */
export const SfxCue: React.FC<SfxCueProps> = ({
  src,
  atFrame,
  volume = 0.45,
}) => {
  if (!heard("rest")) return null;
  return (
    <Sequence from={atFrame} layout="none">
      <Audio src={staticFile(src)} volume={volume} />
    </Sequence>
  );
};
