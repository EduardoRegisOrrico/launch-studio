import type {
  TransitionPresentation,
  TransitionPresentationComponentProps,
} from "@remotion/transitions";
import type React from "react";
import { AbsoluteFill, Easing, interpolate } from "remotion";
export { type WhipPanProps, whipPan } from "../components/remocn/whip-pan";

const CLAMP = {
  extrapolateLeft: "clamp" as const,
  extrapolateRight: "clamp" as const,
};

export type ZoomBlurProps = {
  /** Zoom direction: "in" pushes forward into the next scene, "out" pulls back (default "in") */
  direction?: "in" | "out";
  /** Peak Gaussian blur in px at transition midpoint (default 18) */
  maxBlur?: number;
  /** Scale delta applied during transition (default 0.14) */
  scaleDelta?: number;
};

const ZoomBlurPresentation: React.FC<
  TransitionPresentationComponentProps<ZoomBlurProps>
> = ({
  children,
  presentationProgress,
  presentationDirection,
  passedProps,
}) => {
  const { direction = "in", maxBlur = 18, scaleDelta = 0.14 } = passedProps;
  const entering = presentationDirection === "entering";

  const eased = interpolate(presentationProgress, [0, 1], [0, 1], {
    ...CLAMP,
    easing: Easing.bezier(0.65, 0, 0.35, 1),
  });

  const bell = Math.sin(Math.PI * eased);
  const blur = bell * maxBlur;

  const scale = entering
    ? direction === "in"
      ? interpolate(eased, [0, 1], [1 - scaleDelta, 1], CLAMP)
      : interpolate(eased, [0, 1], [1 + scaleDelta, 1], CLAMP)
    : direction === "in"
      ? interpolate(eased, [0, 1], [1, 1 + scaleDelta], CLAMP)
      : interpolate(eased, [0, 1], [1, 1 - scaleDelta], CLAMP);

  const opacity = entering
    ? interpolate(eased, [0.15, 0.85], [0, 1], CLAMP)
    : interpolate(eased, [0.15, 0.85], [1, 0], CLAMP);

  return (
    <AbsoluteFill
      style={{
        opacity,
        transform: `scale(${scale.toFixed(4)})`,
        filter: blur > 0.25 ? `blur(${blur.toFixed(2)}px)` : undefined,
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

/**
 * Energetic zoom-through transition with peak-velocity blur.
 * Ideal for cutting from an intro hook straight into the product UI, or diving into a detail shot.
 */
export function zoomBlur(
  props: ZoomBlurProps = {},
): TransitionPresentation<ZoomBlurProps> {
  return {
    component: ZoomBlurPresentation,
    props,
  };
}

export type BlurDissolveProps = {
  /** Peak blur in px (default 14) */
  maxBlur?: number;
  /** Subtle scale settle on the incoming scene (default 0.03) */
  scaleDelta?: number;
};

const BlurDissolvePresentation: React.FC<
  TransitionPresentationComponentProps<BlurDissolveProps>
> = ({
  children,
  presentationProgress,
  presentationDirection,
  passedProps,
}) => {
  const { maxBlur = 14, scaleDelta = 0.03 } = passedProps;
  const entering = presentationDirection === "entering";

  const eased = interpolate(presentationProgress, [0, 1], [0, 1], {
    ...CLAMP,
    easing: Easing.bezier(0.4, 0, 0.2, 1),
  });

  const blur = entering
    ? interpolate(eased, [0, 1], [maxBlur, 0], CLAMP)
    : interpolate(eased, [0, 1], [0, maxBlur], CLAMP);

  const scale = entering
    ? interpolate(eased, [0, 1], [1 + scaleDelta, 1], CLAMP)
    : interpolate(eased, [0, 1], [1, 1 - scaleDelta], CLAMP);

  const opacity = entering ? eased : 1 - eased;

  return (
    <AbsoluteFill
      style={{
        opacity,
        transform: `scale(${scale.toFixed(4)})`,
        filter: blur > 0.2 ? `blur(${blur.toFixed(2)}px)` : undefined,
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

/**
 * Apple/Linear-style soft blur cross-dissolve. Far cleaner than a raw opacity crossfade.
 */
export function blurDissolve(
  props: BlurDissolveProps = {},
): TransitionPresentation<BlurDissolveProps> {
  return {
    component: BlurDissolvePresentation,
    props,
  };
}
