"use client";

import type {
  TransitionPresentation,
  TransitionPresentationComponentProps,
} from "@remotion/transitions";
import type React from "react";
import { useId } from "react";
import { AbsoluteFill, Easing, interpolate } from "remotion";

const clampOpts = {
  extrapolateLeft: "clamp" as const,
  extrapolateRight: "clamp" as const,
};

export type WhipPanProps = {
  direction?: "left" | "right" | "up" | "down";
  blur?: number;
};

const WhipPanPresentation: React.FC<
  TransitionPresentationComponentProps<WhipPanProps>
> = ({
  children,
  presentationProgress,
  presentationDirection,
  passedProps,
}) => {
  const { direction = "left", blur = 24 } = passedProps;
  const entering = presentationDirection === "entering";
  const p = presentationProgress;

  const travel = interpolate(p, [0, 1], [0, 1], {
    ...clampOpts,
    easing: Easing.bezier(0.7, 0, 0.2, 1),
  });
  const velocity = Math.sin(Math.PI * travel);

  const axis: "x" | "y" =
    direction === "left" || direction === "right" ? "x" : "y";
  const sign = direction === "left" || direction === "up" ? -1 : 1;

  const offset = entering ? (travel - 1) * 110 * sign : travel * 110 * sign;
  const stretch = 1 + velocity * 0.12;

  const translate = axis === "x" ? `${offset}%` : `0 ${offset}%`;
  const smear = axis === "x" ? `${stretch} 1` : `1 ${stretch}`;

  // Blur only along the direction of travel, like a real panning shutter. CSS blur() is
  // round, which reads as "out of focus" instead of "moving fast".
  const id = `whip-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const amount = (velocity * blur * 1.6).toFixed(2);
  const style: React.CSSProperties = {
    translate,
    scale: smear,
    filter: velocity > 0.01 ? `url(#${id})` : undefined,
  };

  return (
    <>
      <svg width={0} height={0} style={{ position: "absolute" }} aria-hidden>
        <filter id={id} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation={axis === "x" ? `${amount} 0` : `0 ${amount}`} />
        </filter>
      </svg>
      <AbsoluteFill style={style}>{children}</AbsoluteFill>
    </>
  );
};

export function whipPan(
  props: WhipPanProps = {},
): TransitionPresentation<WhipPanProps> {
  return {
    component: WhipPanPresentation,
    props,
  };
}
