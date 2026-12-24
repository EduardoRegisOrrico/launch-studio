import { CameraMotionBlur } from "@remotion/motion-blur";
import { noise2D } from "@remotion/noise";
import type { ReactNode } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { type CameraStop, poseAt } from "./camera";
import { useViewport } from "./format";

export interface CameraTransform {
  scale: number;
  tx: number;
  ty: number;
  rotateX: number;
  rotateY: number;
  rotateZ: number;
  cssTransform: string;
}

export interface UseCameraTransformOptions {
  /** Viewport width in px (defaults to the enclosing DeviceFrame, or the composition) */
  viewportWidth?: number;
  /** Viewport height in px (defaults to the enclosing DeviceFrame, or the composition) */
  viewportHeight?: number;
  /** Keep every stop inside the content so blank edges never show (default true) */
  clampBounds?: boolean;
  /** Subtle organic floating drift in px (default 0). Overscans slightly to hide its own edges. */
  drift?: number;
  /** CSS perspective distance in px when 3D rotation is active (default 1600) */
  perspective?: number;
}

/** Deterministic 2.5D camera transform for the current frame. See `camera.ts` for the model. */
export function useCameraTransform(
  stops: CameraStop[],
  options: UseCameraTransformOptions = {},
): CameraTransform {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const viewport = useViewport();
  const vw = options.viewportWidth ?? viewport.width;
  const vh = options.viewportHeight ?? viewport.height;
  const drift = options.drift ?? 0;
  const perspective = options.perspective ?? 1600;

  const pose = poseAt(stops, frame, options.clampBounds ?? true);
  const overscan = 1 + (2 * drift) / Math.min(vw, vh);
  const scale = overscan / pose.size;
  let tx = (0.5 - pose.cx) * vw * scale;
  let ty = (0.5 - pose.cy) * vh * scale;
  if (drift > 0) {
    const time = frame / (fps * 6);
    tx += noise2D("cam-drift-x", time, 0.1) * drift;
    ty += noise2D("cam-drift-y", 0.4, time) * drift;
  }

  const { rotateX, rotateY, rotateZ } = pose;
  const has3D = [rotateX, rotateY, rotateZ].some((r) => Math.abs(r) > 0.001);
  const cssTransform = [
    has3D ? `perspective(${perspective}px)` : "",
    `translate3d(${tx.toFixed(3)}px, ${ty.toFixed(3)}px, 0)`,
    has3D
      ? `rotateX(${rotateX.toFixed(3)}deg) rotateY(${rotateY.toFixed(3)}deg) rotateZ(${rotateZ.toFixed(3)}deg)`
      : "",
    `scale(${scale.toFixed(5)})`,
  ]
    .filter(Boolean)
    .join(" ");

  return { scale, tx, ty, rotateX, rotateY, rotateZ, cssTransform };
}

export interface CameraRigProps extends UseCameraTransformOptions {
  /** Keyframe stops defining zoom, focal point, and optional 2.5D tilt */
  stops: CameraStop[];
  /**
   * Shutter motion blur for fast moves. `true` = 160deg shutter, 6 samples.
   * Renders the children once per sample, so keep it to shots that move fast.
   */
  motionBlur?: boolean | { shutterAngle?: number; samples?: number };
  children: ReactNode;
}

const CameraRigInner: React.FC<Omit<CameraRigProps, "motionBlur">> = ({
  stops,
  children,
  ...options
}) => {
  const cam = useCameraTransform(stops, options);
  return (
    <AbsoluteFill
      style={{ transform: cam.cssTransform, transformOrigin: "center center" }}
    >
      {children}
    </AbsoluteFill>
  );
};

/**
 * Virtual 2.5D camera for product demos, UI recreations, and screen recordings.
 * Inside a <DeviceFrame> it picks up the frame's content size by itself.
 */
export const CameraRig: React.FC<CameraRigProps> = ({
  motionBlur = false,
  ...rest
}) => {
  if (!motionBlur) return <CameraRigInner {...rest} />;
  const opts = typeof motionBlur === "object" ? motionBlur : {};
  return (
    <CameraMotionBlur
      shutterAngle={opts.shutterAngle ?? 160}
      samples={opts.samples ?? 6}
    >
      <CameraRigInner {...rest} />
    </CameraMotionBlur>
  );
};
