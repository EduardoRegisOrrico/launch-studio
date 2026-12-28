import type { ReactNode } from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";

/**
 * Ways to hand one object from scene to scene. Copy this file into the video's folder.
 * In every component `at` is the frame on which the move is COMPLETE, because that is what has to sit on the beat.
 * Frame counts are for 30 fps; double them at 60.
 */

/** Centre, width and height, in pixels of the composition */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const mix = (a: number, b: number, p: number) => a + (b - a) * p;
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Slow start, very fast middle, long soft landing: fastest at 42% of the time */
export const TRAVEL = Easing.bezier(0.6, 0, 0.15, 0.9);

export interface CarrierStop {
  /** Frame on which the object has arrived */
  at: number;
  box: Box;
  color?: string;
  /** Corner radius in px. Use 999 for a dot or a pill */
  radius?: number;
  /** Frames of travel before `at` (default 17) */
  frames?: number;
  /** Height of the curve on the way here, as a share of the distance. Positive goes up first (default 0.12) */
  arc?: number;
}

/** First frame on which the object has done `share` of its way. Put the cut between two scenes here. */
export const carryCut = (stop: CarrierStop, share = 0.8): number => {
  const frames = stop.frames ?? 17;
  for (let i = 0; i <= frames; i++) if (TRAVEL(i / frames) >= share) return stop.at - frames + i;
  return stop.at;
};

/**
 * One object that travels, changes size and changes its job. Draw it once, ABOVE all scenes, never inside one:
 * then a plain cut can happen while it is on its way, and the eye follows the object instead of seeing the cut.
 */
export const Carrier: React.FC<{
  stops: CarrierStop[];
  /** How much it stretches along its way at top speed (default 0.35) */
  stretch?: number;
  /** Extra scale, for a press or a pulse */
  scale?: number;
  /** What is inside. `stop` is the job it is leaving or doing, `progress` goes from 0 to 1 on the way to the next one */
  children?: (stop: number, progress: number) => ReactNode;
}> = ({ stops, stretch = 0.35, scale = 1, children }) => {
  const frame = useCurrentFrame();
  const next = stops.findIndex((s, i) => i > 0 && frame < s.at);
  const to = next === -1 ? stops.length - 1 : next;
  const from = Math.max(0, to - 1);
  const [a, b] = [stops[from], stops[to]];
  const frames = b.frames ?? 17;
  const t = to === from ? 1 : clamp01((frame - (b.at - frames)) / frames);
  const p = TRAVEL(t);
  const speed = t > 0 && t < 1 ? (TRAVEL(clamp01(t + 0.02)) - TRAVEL(clamp01(t - 0.02))) / 0.04 / 3 : 0;

  const dx = b.box.x - a.box.x;
  const dy = b.box.y - a.box.y;
  const far = Math.hypot(dx, dy);
  const x = mix(a.box.x, b.box.x, p);
  const y = mix(a.box.y, b.box.y, p) - Math.sin(Math.PI * p) * far * (b.arc ?? 0.12);
  const w = mix(a.box.w, b.box.w, p);
  const h = mix(a.box.h, b.box.h, p);
  const angle = far > 1 ? Math.atan2(dy, dx) : 0;
  const long = 1 + (far > 1 ? stretch * clamp01(speed) : 0);
  const color = p < 0.5 ? (a.color ?? b.color) : (b.color ?? a.color);
  const radius = Math.min(mix(Math.min(a.radius ?? 0, a.box.h / 2), Math.min(b.radius ?? 0, b.box.h / 2), p), h / 2, w / 2);
  return (
    <div
      style={{
        position: "absolute",
        left: x - w / 2,
        top: y - h / 2,
        width: w,
        height: h,
        borderRadius: radius,
        backgroundColor: color,
        overflow: "hidden",
        transform: `rotate(${angle}rad) scale(${long}, ${1 / Math.sqrt(long)}) rotate(${-angle}rad) scale(${scale})`,
      }}
    >
      {children?.(t >= 1 ? to : from, t >= 1 ? 0 : p)}
    </div>
  );
};

/**
 * A button, card or dot grows until it is the next scene. The growth only speeds up: its end is outside the frame, so
 * there is nothing to land on. Put it above the old scene, with the next scene as children, and start it on the press.
 */
export const GrowInto: React.FC<{
  from: Box;
  at: number;
  /** Frames of growth (default 9) */
  frames?: number;
  shape?: "box" | "circle";
  radius?: number;
  /** Color of the object. The next scene should start on this color */
  color: string;
  children?: ReactNode;
}> = ({ from, at, frames = 9, shape = "box", radius = 0, color, children }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const t = clamp01((frame - (at - frames)) / frames);
  if (t === 0) return null;
  // Width arrives first, height two frames later.
  const wide = Easing.in(Easing.cubic)(clamp01((t * frames) / Math.max(1, frames - 2)));
  const tall = Easing.in(Easing.cubic)(t);
  let clipPath: string;
  if (shape === "circle") {
    const start = Math.min(from.w, from.h) / 2;
    const end = Math.hypot(Math.max(from.x, width - from.x), Math.max(from.y, height - from.y)) + 2;
    clipPath = `circle(${start * (end / start) ** Easing.in(Easing.quad)(t)}px at ${from.x}px ${from.y}px)`;
  } else {
    const left = mix(from.x - from.w / 2, 0, wide);
    const right = mix(width - from.x - from.w / 2, 0, wide);
    const top = mix(from.y - from.h / 2, 0, tall);
    const bottom = mix(height - from.y - from.h / 2, 0, tall);
    clipPath = `inset(${top}px ${right}px ${bottom}px ${left}px round ${Math.min(radius, from.h / 2) * (1 - tall ** 2)}px)`;
  }
  // Half a letter inside a small button looks like a fault, so the next scene shows only in the second half.
  const cover = interpolate(t, [0.5, 0.95], [1, 0], CLAMP);
  return (
    <AbsoluteFill style={{ clipPath: t >= 1 ? undefined : clipPath, backgroundColor: color }}>
      {children}
      {cover > 0 ? <AbsoluteFill style={{ backgroundColor: color, opacity: cover }} /> : null}
    </AbsoluteFill>
  );
};

/**
 * The new scene arrives behind a clean edge. Give the edge a reason: the direction the text is read in, the side the
 * hand came from, the lean of the logo. Put the new scene inside, above the old one.
 */
export const EdgeWipe: React.FC<{
  at: number;
  /** Frames to cross (default 7) */
  frames?: number;
  /** Where the edge moves to */
  to?: "right" | "left" | "down" | "up";
  /** Degrees of lean (default 0) */
  lean?: number;
  /** A line on the edge, such as a text cursor */
  edge?: { color: string; width?: number };
  children: ReactNode;
}> = ({ at, frames = 7, to = "right", lean = 0, edge, children }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const t = clamp01((frame - (at - frames)) / frames);
  if (t === 0) return null;
  const flat = to === "right" || to === "left";
  const [along, across] = flat ? [width, height] : [height, width];
  const slope = Math.tan((lean * Math.PI) / 180) * across;
  const spot = interpolate(Easing.inOut(Easing.quad)(t), [0, 1], [-Math.abs(slope) / 2 - 20, along + Math.abs(slope) / 2 + 20]);
  const back = to === "left" || to === "up";
  // The same edge at both sides of the frame, then turned to the direction asked for.
  const one = back ? along - (spot + slope / 2) : spot + slope / 2;
  const two = back ? along - (spot - slope / 2) : spot - slope / 2;
  const start = back ? along : 0;
  const point = (a: number, b: number) => (flat ? `${a}px ${b}px` : `${b}px ${a}px`);
  const clip = `polygon(${point(start, 0)}, ${point(one, 0)}, ${point(two, across)}, ${point(start, across)})`;
  const thick = edge?.width ?? 12;
  const line = `polygon(${point(one - thick / 2, 0)}, ${point(one + thick / 2, 0)}, ${point(two + thick / 2, across)}, ${point(two - thick / 2, across)})`;
  return (
    <>
      <AbsoluteFill style={{ clipPath: t >= 1 ? undefined : clip }}>{children}</AbsoluteFill>
      {edge && t < 1 ? <AbsoluteFill style={{ clipPath: line, backgroundColor: edge.color }} /> : null}
    </>
  );
};

/** An object with two sides, for a cause and its result: order and parcel, draft and sent. Swaps when it is edge-on. */
export const TurnOver: React.FC<{
  at: number;
  /** Frames of the turn (default 14) */
  frames?: number;
  axis?: "x" | "y";
  front: ReactNode;
  back: ReactNode;
}> = ({ at, frames = 14, axis = "x", front, back }) => {
  const frame = useCurrentFrame();
  const t = clamp01((frame - (at - frames)) / frames);
  const angle = 180 * Easing.bezier(0.5, 0, 0.3, 1)(t);
  const lift = 1 + 0.06 * Math.sin(Math.PI * t);
  const turned = angle < 90 ? angle : angle - 180;
  return (
    <div style={{ transform: `perspective(1600px) rotate${axis.toUpperCase()}(${turned}deg) scale(${lift})` }}>
      {angle < 90 ? front : back}
    </div>
  );
};

/**
 * Dives into a small flat shape (a full stop, a status dot, the stem of a letter) until its color fills the frame on
 * `at`. Wrap the old scene in it and start the next scene on that color. Draw the shape as SVG or with
 * `borderRadius`, so that it stays sharp. `to` is about 1.3 x frame width / width of the shape.
 */
export const Dive: React.FC<{
  focus: { x: number; y: number };
  at: number;
  /** Frames of the dive (default 11) */
  frames?: number;
  to: number;
  children: ReactNode;
}> = ({ focus, at, frames = 11, to, children }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const t = clamp01((frame - (at - frames)) / frames);
  if (t >= 1) return null;
  const scale = to ** Easing.in(Easing.cubic)(t);
  const centred = Easing.inOut(Easing.quad)(clamp01(t / 0.7));
  const x = mix(focus.x, width / 2, centred);
  const y = mix(focus.y, height / 2, centred);
  return (
    <AbsoluteFill
      style={{
        transformOrigin: "0 0",
        transform: `translate(${x - focus.x * scale}px, ${y - focus.y * scale}px) scale(${scale})`,
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

/** Scale of a pressed button: smallest on `at`, back 5 frames later. Give it to `<Carrier scale>`. */
export const press = (frame: number, at: number, depth = 0.1): number =>
  interpolate(frame, [at - 3, at, at + 5], [1, 1 - depth, 1], CLAMP);
