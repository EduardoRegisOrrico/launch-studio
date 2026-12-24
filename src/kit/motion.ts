import { Easing, interpolate, spring, type SpringConfig } from "remotion";

/**
 * Curated spring presets tuned for SaaS launch videos (Linear / Notion feel).
 * Avoid bouncy cartoon springs on UI frames; use `crisp` or `smooth`.
 */
export const SPRINGS = {
  /** Fast, zero-overshoot UI entrance (cards, badges, modals) */
  crisp: { damping: 200, stiffness: 260, mass: 0.9 } satisfies Partial<SpringConfig>,
  /** Smooth camera pans, zooms, and large headlines */
  smooth: { damping: 26, stiffness: 120, mass: 1 } satisfies Partial<SpringConfig>,
  /** Snappy micro-interactions (buttons, cursors, pills) */
  snappy: { damping: 20, stiffness: 280, mass: 0.7 } satisfies Partial<SpringConfig>,
  /** Subtle tactile settle with tiny overshoot (badges, highlights) */
  gentlePop: { damping: 14, stiffness: 180, mass: 0.85 } satisfies Partial<SpringConfig>,
} as const;

export const EASING = {
  expoOut: Easing.bezier(0.16, 1, 0.3, 1),
  quintInOut: Easing.bezier(0.83, 0, 0.17, 1),
  smoothStep: Easing.bezier(0.4, 0, 0.2, 1),
} as const;

export function springProgress(
  frame: number,
  fps: number,
  delayFrames = 0,
  preset: keyof typeof SPRINGS = "crisp",
): number {
  return spring({
    frame: Math.max(0, frame - delayFrames),
    fps,
    config: SPRINGS[preset],
  });
}

export function fadeInOut(
  frame: number,
  durationInFrames: number,
  fadeInFrames = 12,
  fadeOutFrames = 12,
): number {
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
  return enter * exit;
}
