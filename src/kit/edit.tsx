import type { CSSProperties } from "react";
import {
  AbsoluteFill,
  interpolate,
  OffthreadVideo,
  Sequence,
  staticFile,
  useCurrentFrame,
} from "remotion";

export interface Cut {
  /** Source time where the cut starts, in seconds */
  in: number;
  /** Source time where the cut ends, in seconds */
  out: number;
  /** Playback speed (default 1). 4–8 fast-forwards a loading state. */
  speed?: number;
  /** Dissolve from the previous cut, in frames (default 0 = hard cut) */
  dissolve?: number;
  /** Path inside /public, when this cut comes from another recording */
  src?: string;
}

export interface EditClip extends Required<Omit<Cut, "src">> {
  src?: string;
  /** Edit frame where the clip starts */
  from: number;
  durationInFrames: number;
}

export interface Edit {
  fps: number;
  clips: EditClip[];
  durationInFrames: number;
  /**
   * Edit frame that shows source second `sec`. Time every click sound, caption and
   * camera stop with this, so re-cutting the clip re-times them too.
   * Throws when that moment was cut out.
   */
  at: (sec: number, src?: string) => number;
  /** Like `at`, but a moment that was cut out resolves to the cut that replaced it. */
  near: (sec: number, src?: string) => number;
  /** Source second on screen at an edit frame. */
  sourceSec: (frame: number) => number;
}

/** Turns a list of cuts (in source seconds) into a frame-accurate edit. */
export const createEdit = (cuts: Cut[], fps = 30): Edit => {
  const clips: EditClip[] = [];
  for (const [i, cut] of cuts.entries()) {
    const speed = cut.speed ?? 1;
    const durationInFrames = Math.round(((cut.out - cut.in) / speed) * fps);
    const prev = clips[i - 1];
    const dissolve = prev ? (cut.dissolve ?? 0) : 0;
    if (durationInFrames < 1) {
      throw new Error(`Cut ${i + 1} (${cut.in}s–${cut.out}s) is empty.`);
    }
    if (prev && dissolve >= Math.min(prev.durationInFrames, durationInFrames)) {
      throw new Error(
        `Cut ${i + 1}: a ${dissolve}-frame dissolve is longer than the clips it joins.`,
      );
    }
    clips.push({
      in: cut.in,
      out: cut.out,
      speed,
      dissolve,
      src: cut.src,
      from: prev ? prev.from + prev.durationInFrames - dissolve : 0,
      durationInFrames,
    });
  }
  const last = clips[clips.length - 1];
  if (!last) throw new Error("createEdit() needs at least one cut.");

  const toFrame = (clip: EditClip, sec: number) =>
    clip.from + Math.round(((sec - clip.in) / clip.speed) * fps);
  const sameSource = (clip: EditClip, src?: string) =>
    src === undefined || clip.src === src;

  const near = (sec: number, src?: string) => {
    const own = clips.filter((c) => sameSource(c, src));
    const hit = own.find((c) => sec >= c.in && sec <= c.out);
    if (hit) return toFrame(hit, sec);
    const next = own.find((c) => c.in > sec);
    return next ? next.from : last.from + last.durationInFrames;
  };

  return {
    fps,
    clips,
    durationInFrames: last.from + last.durationInFrames,
    near,
    at: (sec, src) => {
      if (!clips.some((c) => sameSource(c, src) && sec >= c.in && sec <= c.out)) {
        const kept = clips.map((c) => `${c.in}–${c.out}s`).join(", ");
        throw new Error(`Source second ${sec} is not in this edit (kept: ${kept}).`);
      }
      return near(sec, src);
    },
    sourceSec: (frame) => {
      const clip = [...clips].reverse().find((c) => frame >= c.from) ?? clips[0];
      const local = Math.min(frame - clip.from, clip.durationInFrames);
      return clip.in + (local / fps) * clip.speed;
    },
  };
};

const ClipLayer: React.FC<{
  clip: EditClip;
  fps: number;
  src?: string;
  style?: CSSProperties;
}> = ({ clip, fps, src, style }) => {
  const frame = useCurrentFrame();
  const file = clip.src ?? src;
  if (!file) throw new Error("EditedVideo needs `src`, or a `src` on every cut.");
  return (
    <AbsoluteFill
      style={{
        // Only the incoming clip fades: fading both lets the background show through.
        opacity:
          clip.dissolve > 0
            ? interpolate(frame, [0, clip.dissolve], [0, 1], {
                extrapolateRight: "clamp",
              })
            : 1,
      }}
    >
      <OffthreadVideo
        src={staticFile(file)}
        trimBefore={Math.round(clip.in * fps)}
        playbackRate={clip.speed}
        muted
        style={{ width: "100%", height: "100%", objectFit: "cover", ...style }}
      />
    </AbsoluteFill>
  );
};

/** Plays an edit made with `createEdit()`. Put it inside a `<CameraRig>` to move over it. */
export const EditedVideo: React.FC<{
  edit: Edit;
  /** Path inside /public for cuts that don't set their own */
  src?: string;
  style?: CSSProperties;
}> = ({ edit, src, style }) => (
  <>
    {edit.clips.map((clip) => (
      <Sequence
        key={clip.from}
        name={`${clip.in}–${clip.out}s${clip.speed === 1 ? "" : ` ×${clip.speed}`}`}
        from={clip.from}
        durationInFrames={clip.durationInFrames}
      >
        <ClipLayer clip={clip} fps={edit.fps} src={src} style={style} />
      </Sequence>
    ))}
  </>
);

export interface Activity {
  /** Seconds in the recording */
  from: number;
  to: number;
}

export interface TightenOptions {
  /** Real-time seconds kept before the first action: the whole screen, seen once (default 0.9) */
  open?: number;
  /** Real-time seconds kept before each action (default 0.35) */
  lead?: number;
  /** Real-time seconds kept after each action, so its result reads (default 1.1) */
  tail?: number;
  /** Waits shorter than this stay untouched (default 0.6) */
  minIdle?: number;
  /** What happens to a wait: play it at this speed (default 5), or drop it */
  idle?: number | "cut";
}

/** Removes dead time from a recording: actions play in real time, waits are sped up or cut. */
export const tightenCuts = (
  activity: Activity[],
  durationSec: number,
  options: TightenOptions = {},
): Cut[] => {
  const { open = 0.9, lead = 0.35, tail = 1.1, minIdle = 0.6, idle = 5 } = options;
  const round = (n: number) => Math.round(n * 1000) / 1000;
  const kept: Activity[] = [];
  for (const a of [...activity].sort((x, y) => x.from - y.from)) {
    const from = Math.max(0, a.from - (kept.length === 0 ? open : lead));
    const to = Math.min(durationSec, a.to + tail);
    const prev = kept[kept.length - 1];
    if (prev && from - prev.to < minIdle) prev.to = Math.max(prev.to, to);
    else kept.push({ from, to });
  }
  if (kept.length === 0) return [{ in: 0, out: durationSec }];

  const cuts: Cut[] = [];
  kept.forEach((k, i) => {
    const prev = kept[i - 1];
    if (prev && idle !== "cut") {
      cuts.push({ in: round(prev.to), out: round(k.from), speed: idle });
    }
    cuts.push({
      in: round(k.from),
      out: round(k.to),
      ...(prev && idle === "cut" ? { dissolve: 6 } : {}),
    });
  });
  return cuts;
};
