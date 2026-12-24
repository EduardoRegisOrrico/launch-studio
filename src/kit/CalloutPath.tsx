import { evolvePath, getPointAtLength, getLength } from "@remotion/paths";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { springProgress } from "./motion";
import type { BrandTokens } from "./types";

interface CalloutPathProps {
  brand: BrandTokens;
  /** SVG path `d` attribute (e.g. curved pointer, underline, or rounded highlight box) */
  d: string;
  /** Starting frame when the path draws on */
  delay?: number;
  /** Optional frame when the path fades out */
  exitFrame?: number;
  /** Stroke color (defaults to brand.colors.primary) */
  color?: string;
  /** Stroke width in px (default 4) */
  strokeWidth?: number;
  /** SVG viewBox dimensions (defaults to composition 1920x1080) */
  width?: number;
  height?: number;
  /** Draw a glowing dot at the leading tip while tracing */
  leadingDot?: boolean;
  /** Subtle drop shadow glow */
  glow?: boolean;
}

/**
 * Animated SVG callout line / highlight / arrow powered by @remotion/paths.
 * Draws deterministically on top of UI captures to guide viewer attention without clutter.
 */
export const CalloutPath: React.FC<CalloutPathProps> = ({
  brand,
  d,
  delay = 0,
  exitFrame,
  color,
  strokeWidth = 4,
  width = 1920,
  height = 1080,
  leadingDot = true,
  glow = true,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const progress = Math.max(
    0,
    Math.min(1, springProgress(frame, fps, delay, "smooth")),
  );
  if (progress <= 0.002) return null;

  const exitOpacity =
    exitFrame !== undefined
      ? interpolate(frame, [exitFrame, exitFrame + 10], [1, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })
      : 1;
  if (exitOpacity <= 0.01) return null;

  const strokeColor = color ?? brand.colors.primary;
  const evolution = evolvePath(progress, d);
  const totalLength = getLength(d);
  const tip = getPointAtLength(d, totalLength * progress);

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      fill="none"
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        opacity: exitOpacity,
        filter: glow ? `drop-shadow(0 0 10px ${strokeColor}66)` : undefined,
      }}
    >
      <path
        d={d}
        stroke={strokeColor}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={evolution.strokeDasharray}
        strokeDashoffset={evolution.strokeDashoffset}
      />
      {leadingDot && tip && (
        <circle
          cx={tip.x}
          cy={tip.y}
          r={strokeWidth * 1.45}
          fill={strokeColor}
          opacity={interpolate(progress, [0, 0.1, 0.92, 1], [0, 1, 1, 0.9], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          })}
        />
      )}
    </svg>
  );
};
