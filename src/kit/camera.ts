import { Easing } from "remotion";

export interface CameraStop {
  /** Scene-local frame for this keyframe */
  at: number;
  /** Scale factor (1 = 100%, 1.35 = 135% zoom-in) */
  scale: number;
  /** Normalized focal X inside the viewport (0..1, default 0.5) */
  fx?: number;
  /** Normalized focal Y inside the viewport (0..1, default 0.5) */
  fy?: number;
  /** Optional 2.5D X rotation in degrees (default 0) */
  rotateX?: number;
  /** Optional 2.5D Y rotation in degrees (default 0) */
  rotateY?: number;
  /** Optional Z roll in degrees (default 0) */
  rotateZ?: number;
  /** Easing curve into this stop (default CAMERA_EASE) */
  easing?: (t: number) => number;
}

/** What the camera sees, in viewport units: a rectangle `size` wide centred on (cx, cy). */
export interface CameraPose {
  size: number;
  cx: number;
  cy: number;
  rotateX: number;
  rotateY: number;
  rotateZ: number;
}

/** Eases in as well as out: an operated camera has mass, so it never starts at full speed. */
export const CAMERA_EASE = Easing.bezier(0.5, 0, 0.14, 1);

const clampCentre = (centre: number, size: number) =>
  size >= 1 ? 0.5 : Math.min(1 - size / 2, Math.max(size / 2, centre));

export const poseOf = (stop: CameraStop, clampBounds = true): CameraPose => {
  const size = 1 / stop.scale;
  const fx = stop.fx ?? 0.5;
  const fy = stop.fy ?? 0.5;
  return {
    size,
    cx: clampBounds ? clampCentre(fx, size) : fx,
    cy: clampBounds ? clampCentre(fy, size) : fy,
    rotateX: stop.rotateX ?? 0,
    rotateY: stop.rotateY ?? 0,
    rotateZ: stop.rotateZ ?? 0,
  };
};

/**
 * Moves between two poses the way a lens does. Zoom is multiplicative, so `size` is
 * interpolated geometrically; the centre is tied to `size` so a zoom pivots around one
 * fixed point on screen instead of swimming. Because every edge of the visible rectangle
 * is then a blend of the two end edges, a move between in-bounds poses stays in bounds.
 */
export const mixPose = (a: CameraPose, b: CameraPose, t: number): CameraPose => {
  const ratio = b.size / a.size;
  const size = a.size * ratio ** t;
  const k = Math.abs(ratio - 1) < 1e-4 ? t : (ratio ** t - 1) / (ratio - 1);
  const lerp = (from: number, to: number, p: number) => from + (to - from) * p;
  return {
    size,
    cx: lerp(a.cx, b.cx, k),
    cy: lerp(a.cy, b.cy, k),
    rotateX: lerp(a.rotateX, b.rotateX, t),
    rotateY: lerp(a.rotateY, b.rotateY, t),
    rotateZ: lerp(a.rotateZ, b.rotateZ, t),
  };
};

export const poseAt = (
  stops: CameraStop[],
  frame: number,
  clampBounds = true,
): CameraPose => {
  if (stops.length === 0) return poseOf({ at: 0, scale: 1 });
  const sorted = [...stops].sort((a, b) => a.at - b.at);
  if (frame <= sorted[0].at) return poseOf(sorted[0], clampBounds);
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (frame < b.at) {
      const t = (b.easing ?? CAMERA_EASE)((frame - a.at) / (b.at - a.at));
      return mixPose(poseOf(a, clampBounds), poseOf(b, clampBounds), t);
    }
  }
  return poseOf(sorted[sorted.length - 1], clampBounds);
};

export interface ZoomCue {
  /** Frame of the click (or of the moment to look at) */
  frame: number;
  fx: number;
  fy: number;
  /** Zoom factor for this cue */
  zoom?: number;
  /** Frames to stay after the cue */
  holdFrames?: number;
}

export interface AutoCameraOptions {
  /** Zoom used by cues that don't set their own (default 1.45) */
  zoom?: number;
  /** Highest zoom allowed. `CapturedDemo` sets it so a recording is never upscaled. */
  maxZoom?: number;
  /** How long before the cue the camera starts moving (default 24) */
  leadFrames?: number;
  /** Duration of a push, pan or pull-back (default 28) */
  moveFrames?: number;
  /** Default hold after a cue (default 45) */
  holdFrames?: number;
}

/**
 * Directs the camera from a list of clicks: push in ahead of each one, hold on the
 * result, pan straight to the next one when it is close in time, otherwise pull back.
 */
export const autoCamera = (
  cues: ZoomCue[],
  durationInFrames: number,
  options: AutoCameraOptions = {},
): CameraStop[] => {
  const lead = options.leadFrames ?? 24;
  const move = options.moveFrames ?? 28;
  const maxZoom = options.maxZoom ?? Infinity;
  const wide: CameraStop = { at: 0, scale: 1, fx: 0.5, fy: 0.5 };
  const stops: CameraStop[] = [wide];
  const sorted = [...cues].sort((a, b) => a.frame - b.frame);

  sorted.forEach((cue, i) => {
    const last = stops[stops.length - 1];
    const start = Math.max(last.at, cue.frame - lead);
    const arrive = start + move;
    const next = sorted[i + 1];
    const nextStart = next ? next.frame - lead : Infinity;
    const holdEnd = Math.min(
      Math.max(cue.frame, arrive) + (cue.holdFrames ?? options.holdFrames ?? 45),
      Math.max(arrive, nextStart),
    );
    const view = {
      scale: Math.min(cue.zoom ?? options.zoom ?? 1.45, maxZoom),
      fx: cue.fx,
      fy: cue.fy,
    };
    if (start > last.at) stops.push({ ...last, at: start });
    stops.push({ ...view, at: arrive });
    if (holdEnd > arrive) stops.push({ ...view, at: holdEnd });
    // Pulling back only reads as intentional if the wide shot gets time on screen.
    const roomToPullBack = Math.min(nextStart, durationInFrames) - holdEnd;
    if (roomToPullBack >= move * 1.5) stops.push({ ...wide, at: holdEnd + move });
  });
  return stops;
};
