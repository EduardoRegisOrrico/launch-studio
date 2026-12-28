import { type CSSProperties, type ReactNode, useMemo } from "react";
import { AbsoluteFill, Easing, interpolateColors, useCurrentFrame, useVideoConfig } from "remotion";
import { morph } from "./outline";

export interface MorphStop {
  /** Frame on which the shape is complete */
  at: number;
  /** Its outline in pixels of the composition: `boxPath()`, or an SVG path put in its place with `fitPath()` */
  d: string;
  color?: string;
  /** Frames of the change before `at` (default 17, for 30 fps) */
  frames?: number;
}

/** Slow start, very fast middle, long soft landing */
const TRAVEL = Easing.bezier(0.6, 0, 0.15, 0.9);

interface MorphProps {
  stops: MorphStop[];
  /** 0 to 1: how much it stretches along its way, like something soft (default 0.3) */
  melt?: number;
  ease?: (k: number) => number;
  style?: CSSProperties;
  /** What is inside, cut out by the outline. `stop` is the shape it is, or the one it leaves, and `progress` goes from 0 to 1 on the way to the next */
  children?: (stop: number, progress: number) => ReactNode;
}

/**
 * One shape that turns into the next one: a line into a window, a window into a logo. When the next shape has more
 * parts, they split off from it. Draw it once, above all scenes, so that a cut can happen while it changes.
 */
export const Morph: React.FC<MorphProps> = ({ stops, melt = 0.3, ease = TRAVEL, style, children }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const next = stops.findIndex((stop, i) => i > 0 && frame < stop.at);
  const to = next === -1 ? stops.length - 1 : next;
  const from = Math.max(0, to - 1);
  const [a, b] = [stops[from] as MorphStop, stops[to] as MorphStop];
  const change = useMemo(() => morph(a.d, b.d, { melt, ease }), [a.d, b.d, melt, ease]);
  const frames = b.frames ?? 17;
  const k = to === from ? 1 : Math.min(1, Math.max(0, (frame - (b.at - frames)) / frames));
  const d = change(k);
  const [first, second] = [a.color ?? b.color ?? "currentColor", b.color ?? a.color ?? "currentColor"];
  return (
    <AbsoluteFill style={style}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ position: "absolute", overflow: "visible" }} aria-hidden>
        <path d={d} fill={first === second ? first : interpolateColors(ease(k), [0, 1], [first, second])} />
      </svg>
      {children ? <AbsoluteFill style={{ clipPath: `path("${d}")` }}>{children(k >= 1 ? to : from, k >= 1 ? 0 : k)}</AbsoluteFill> : null}
    </AbsoluteFill>
  );
};
