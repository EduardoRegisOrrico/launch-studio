import { interpolate, useCurrentFrame } from "remotion";
import { CAMERA_EASE } from "./camera";
import type { BrandTokens } from "./types";

export interface SpotlightStop {
  /** Frame when the light is on this region */
  at: number;
  /** Region in px inside the parent (same coordinates as the UI it sits on) */
  x: number;
  y: number;
  width: number;
  height: number;
}

interface SpotlightProps {
  brand: BrandTokens;
  /** One region, or several to travel between */
  stops: SpotlightStop[];
  /** Frame when the light is fully off again */
  to: number;
  /** How dark the rest of the UI gets, 0..1 (default 0.34) */
  dim?: number;
  radius?: number;
  /** Space between the region and the ring in px (default 10) */
  padding?: number;
  /** Frames to fade in, travel and fade out (default 16) */
  moveFrames?: number;
}

/**
 * Dims the interface around one region so the eye has a single place to go. Drop it inside
 * the `<CameraRig>`, after the UI, so it stays attached while the camera moves.
 */
export const Spotlight: React.FC<SpotlightProps> = ({
  brand,
  stops,
  to,
  dim = 0.34,
  radius = 16,
  padding = 10,
  moveFrames = 16,
}) => {
  const frame = useCurrentFrame();
  const first = stops[0];
  if (!first || frame < first.at - moveFrames || frame >= to) return null;

  const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
  const visible =
    interpolate(frame, [first.at - moveFrames, first.at], [0, 1], clamp) *
    interpolate(frame, [to - moveFrames, to], [1, 0], clamp);

  let region = first;
  for (const next of stops.slice(1)) {
    const t = interpolate(frame, [next.at - moveFrames, next.at], [0, 1], {
      ...clamp,
      easing: CAMERA_EASE,
    });
    const mix = (a: number, b: number) => a + (b - a) * t;
    region = {
      at: next.at,
      x: mix(region.x, next.x),
      y: mix(region.y, next.y),
      width: mix(region.width, next.width),
      height: mix(region.height, next.height),
    };
  }
  const grow = padding + (1 - visible) * 18;

  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          left: region.x - grow,
          top: region.y - grow,
          width: region.width + grow * 2,
          height: region.height + grow * 2,
          borderRadius: radius + grow * 0.5,
          boxShadow: `0 0 0 3px ${brand.colors.primary}, 0 0 0 4000px rgba(8, 15, 28, ${dim})`,
          opacity: visible,
        }}
      />
    </div>
  );
};
