import { Audio, interpolate, staticFile, useVideoConfig } from "remotion";

export interface Dip {
  from: number;
  to: number;
  /** Share of the volume that is left: 0 is silence, 0.35 leaves room for a voice (default 0) */
  level?: number;
  /** Frames to go down and to come back. 1 or 2 for a hole before a hit, 6 to 10 under a voice (default 2) */
  ramp?: number;
}

const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** Volume of the song on a frame. Exported so that `<SfxTrack musicDb>` can follow it. */
export const songVolume = (frame: number, volume: number, dips: Dip[]): number =>
  volume *
  dips.reduce((least, { from, to, level = 0, ramp = 2 }) => {
    const down = interpolate(frame, [from - ramp, from], [1, level], CLAMP);
    const up = interpolate(frame, [to - ramp, to], [level, 1], CLAMP);
    return Math.min(least, Math.max(down, up));
  }, 1);

/**
 * A song played straight through from `startSec`, with dips that can be as short as a few frames. `<AudioBed>` ducks
 * over a fixed 10 frames, which is too slow for a hole before a hit. A dip is back at full volume ON its `to` frame.
 */
export const SongTrack: React.FC<{
  src: string;
  startSec?: number;
  volume?: number;
  dips?: Dip[];
  /** Frames of fade at the end. 0 stops the song with the video, for a song that ends by itself */
  fadeOut?: number;
}> = ({ src, startSec = 0, volume = 0.3, dips = [], fadeOut = 0 }) => {
  const { fps, durationInFrames } = useVideoConfig();
  return (
    <Audio
      src={staticFile(src)}
      trimBefore={Math.round(startSec * fps)}
      volume={(frame) =>
        songVolume(frame, volume, dips) *
        (fadeOut > 0 ? interpolate(frame, [durationInFrames - fadeOut, durationInFrames - 1], [1, 0], CLAMP) : 1)
      }
    />
  );
};
