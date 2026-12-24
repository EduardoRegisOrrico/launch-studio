import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { springProgress } from "./motion";
import type { BrandTokens } from "./types";

export interface CursorWaypoint {
  /** Frame when cursor reaches this coordinate */
  frame: number;
  /** X coordinate inside the parent container (px) */
  x: number;
  /** Y coordinate inside the parent container (px) */
  y: number;
  /** Click at this frame: the cursor presses (and draws a ripple unless `ripple` is false) */
  click?: boolean;
}

interface CursorLayerProps {
  brand: BrandTokens;
  waypoints: CursorWaypoint[];
  size?: number;
  /** Draw the expanding ring on clicks (default true). The press squeeze always plays. */
  ripple?: boolean;
  /** Read the path at this frame instead of the current one (used by time-remapped edits) */
  frame?: number;
}

/**
 * Minimum-jerk profile: how a hand actually moves to a target.
 * `scripts/capture/cli.mjs` drives the real pointer with the same curve, so hover states
 * in a recording line up with this cursor. Change both together.
 */
const reach = (t: number) => t * t * t * (10 + t * (6 * t - 15));

/**
 * Animated macOS-style vector cursor with smooth easing and click ripples.
 * Ideal for pointing at real UI regions or simulated controls.
 */
export const CursorLayer: React.FC<CursorLayerProps> = ({
  brand,
  waypoints,
  size = 34,
  ripple = true,
  frame: frameOverride,
}) => {
  const currentFrame = useCurrentFrame();
  const frame = frameOverride ?? currentFrame;
  const { fps } = useVideoConfig();

  if (waypoints.length === 0) return null;

  const sorted = [...waypoints].sort((a, b) => a.frame - b.frame);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];

  let x = first.x;
  let y = first.y;

  if (frame >= last.frame) {
    x = last.x;
    y = last.y;
  } else if (frame > first.frame) {
    for (let i = 0; i < sorted.length - 1; i++) {
      const a = sorted[i];
      const b = sorted[i + 1];
      if (frame >= a.frame && frame <= b.frame) {
        const t = interpolate(frame, [a.frame, b.frame], [0, 1], {
          easing: reach,
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });
        x = a.x + (b.x - a.x) * t;
        y = a.y + (b.y - a.y) * t;
        break;
      }
    }
  }

  // Click press & ripple from most recent click waypoint
  const activeClick = sorted
    .filter((w) => w.click && frame >= w.frame && frame <= w.frame + 22)
    .at(-1);

  const clickAge = activeClick ? frame - activeClick.frame : -1;
  const pressScale =
    clickAge >= 0 && clickAge < 10
      ? interpolate(clickAge, [0, 4, 10], [1, 0.84, 1], {
          extrapolateRight: "clamp",
        })
      : 1;

  const rippleProgress =
    clickAge >= 0 ? springProgress(clickAge, fps, 0, "smooth") : 0;
  const rippleOpacity =
    clickAge >= 0
      ? interpolate(clickAge, [0, 20], [0.65, 0], { extrapolateRight: "clamp" })
      : 0;

  const appearOpacity = interpolate(frame, [first.frame - 6, first.frame], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        opacity: appearOpacity,
      }}
    >
      {ripple && activeClick && (
        <div
          style={{
            position: "absolute",
            left: activeClick.x - 28,
            top: activeClick.y - 28,
            width: 56,
            height: 56,
            borderRadius: 999,
            border: `3px solid ${brand.colors.primary}`,
            opacity: rippleOpacity,
            transform: `scale(${0.4 + rippleProgress * 1.15})`,
          }}
        />
      )}

      <svg
        width={size}
        height={size}
        viewBox="0 0 28 28"
        fill="none"
        style={{
          position: "absolute",
          left: x,
          top: y,
          transform: `translate(-4px, -3px) scale(${pressScale})`,
          filter: "drop-shadow(0 6px 12px rgba(0,0,0,0.35))",
        }}
      >
        <path
          d="M5.5 3.5L22.5 14.2L14.4 16.1L10.6 23.5L5.5 3.5Z"
          fill="#111827"
          stroke="#ffffff"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
};
