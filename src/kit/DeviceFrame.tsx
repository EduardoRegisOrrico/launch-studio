import type { ReactNode } from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { useFormat, ViewportProvider } from "./format";
import { springProgress } from "./motion";
import type { BrandTokens } from "./types";

export interface DeviceTiltOptions {
  /** Initial or steady X tilt in degrees (default 7 on entrance, or 4 when settle=false) */
  rotateX?: number;
  /** Initial or steady Y tilt in degrees (default -5 on entrance, or -4 when settle=false) */
  rotateY?: number;
  /** CSS perspective distance in px (default 1800) */
  perspective?: number;
  /** When true (default), tilts in on entrance and settles flat to 0deg; when false, holds the 2.5D angle */
  settle?: boolean;
}

interface DeviceFrameProps {
  brand: BrandTokens;
  /** Optional browser URL bar label, e.g. "app.example.com/boards" */
  url?: string;
  /** Show minimal macOS window chrome */
  chrome?: boolean;
  /** Entrance delay in frames */
  delay?: number;
  /** Camera zoom factor (e.g., 1 -> 1.15) */
  zoom?: number;
  /** Focal point for camera zoom in % (default 50% 50%) */
  focalPoint?: { x: number; y: number };
  /** Enable subtle 2.5D perspective tilt (hero entrance settle or angled showcase) */
  tilt?: boolean | DeviceTiltOptions;
  /** Subtle top-edge specular sheen sweep on entrance (default true) */
  sheen?: boolean;
  /** Width in px (default 1520, or 980 in a vertical video) */
  width?: number;
  /** Height in px (default 850, or 1180 in a vertical video) */
  height?: number;
  children: ReactNode;
}

const CHROME_HEIGHT = 46;

/**
 * Clean SaaS app window wrapper for screen recordings, screenshots, or live React UI mocks.
 * Supports optional 2.5D perspective tilt, specular bezel edge, and studio elevation shadows.
 */
export const DeviceFrame: React.FC<DeviceFrameProps> = ({
  brand,
  url,
  chrome = true,
  delay = 0,
  zoom = 1,
  focalPoint = { x: 50, y: 50 },
  tilt = false,
  sheen = true,
  width: givenWidth,
  height: givenHeight,
  children,
}) => {
  const frame = useCurrentFrame();
  const { pick } = useFormat();
  const width = givenWidth ?? pick(1520, 980);
  const height = givenHeight ?? pick(850, 1180);
  const { fps } = useVideoConfig();
  const isDark = brand.mode === "dark";

  const enter = springProgress(frame, fps, delay, "smooth");
  const translateY = interpolate(enter, [0, 1], [48, 0]);
  const baseScale = interpolate(enter, [0, 1], [0.95, 1]);
  const opacity = interpolate(enter, [0, 0.35], [0, 1], {
    extrapolateRight: "clamp",
  });

  // Resolve optional 2.5D tilt transform
  let tiltTransform = "";
  if (tilt) {
    const opts: DeviceTiltOptions = typeof tilt === "object" ? tilt : {};
    const perspective = opts.perspective ?? 1800;
    const settle = opts.settle ?? true;
    const targetRx = opts.rotateX ?? (settle ? 7 : 4);
    const targetRy = opts.rotateY ?? (settle ? -5 : -4);
    const rx = settle ? interpolate(enter, [0, 1], [targetRx, 0]) : targetRx * enter;
    const ry = settle ? interpolate(enter, [0, 1], [targetRy, 0]) : targetRy * enter;
    tiltTransform = `perspective(${perspective}px) rotateX(${rx.toFixed(3)}deg) rotateY(${ry.toFixed(3)}deg) `;
  }

  // Subtle specular rim highlight sweep on entrance
  const sheenProgress = interpolate(frame, [delay + 6, delay + 38], [-30, 130], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const sheenOpacity = interpolate(
    frame,
    [delay + 6, delay + 18, delay + 38],
    [0, isDark ? 0.55 : 0.7, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );

  const borderColor = isDark ? "rgba(255,255,255,0.13)" : "rgba(15,23,42,0.1)";
  const topRim = isDark ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.9)";
  const chromeBg = isDark ? "#141820" : "#f8fafc";
  const shadow = isDark
    ? `0 50px 120px -24px rgba(0,0,0,0.82), 0 18px 40px -16px rgba(0,0,0,0.55), 0 0 0 1px ${borderColor}, inset 0 1px 0 ${topRim}`
    : `0 38px 90px -24px rgba(15,23,42,0.22), 0 12px 28px -12px rgba(15,23,42,0.1), 0 0 0 1px ${borderColor}, inset 0 1px 0 ${topRim}`;

  return (
    <div
      style={{
        position: "relative",
        width,
        height,
        borderRadius: 22,
        overflow: "hidden",
        backgroundColor: brand.colors.surface,
        boxShadow: shadow,
        opacity,
        transform: `${tiltTransform}translate3d(0, ${translateY}px, 0) scale(${baseScale * zoom})`,
        transformOrigin: `${focalPoint.x}% ${focalPoint.y}%`,
        display: "flex",
        flexDirection: "column",
      }}
    >
      {sheen && sheenOpacity > 0.01 && (
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: 2,
            pointerEvents: "none",
            zIndex: 30,
            opacity: sheenOpacity,
            background: `linear-gradient(90deg, transparent ${sheenProgress - 24}%, ${isDark ? "rgba(255,255,255,0.85)" : brand.colors.primary} ${sheenProgress}%, transparent ${sheenProgress + 24}%)`,
          }}
        />
      )}

      {chrome && (
        <div
          style={{
            height: CHROME_HEIGHT,
            padding: "0 18px",
            backgroundColor: chromeBg,
            borderBottom: `1px solid ${borderColor}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexShrink: 0,
          }}
        >
          <div style={{ display: "flex", gap: 8 }}>
            <span
              style={{
                width: 12,
                height: 12,
                borderRadius: 999,
                backgroundColor: isDark ? "rgba(255,255,255,0.16)" : "#e2e8f0",
              }}
            />
            <span
              style={{
                width: 12,
                height: 12,
                borderRadius: 999,
                backgroundColor: isDark ? "rgba(255,255,255,0.16)" : "#e2e8f0",
              }}
            />
            <span
              style={{
                width: 12,
                height: 12,
                borderRadius: 999,
                backgroundColor: isDark ? "rgba(255,255,255,0.16)" : "#e2e8f0",
              }}
            />
          </div>

          {url ? (
            <div
              style={{
                fontFamily: brand.fonts.mono,
                fontSize: 14,
                color: brand.colors.textSecondary,
                backgroundColor: isDark
                  ? "rgba(255,255,255,0.05)"
                  : "rgba(15,23,42,0.04)",
                padding: "4px 16px",
                borderRadius: 999,
                letterSpacing: "-0.01em",
              }}
            >
              {url}
            </div>
          ) : (
            <div />
          )}

          <div style={{ width: 52 }} />
        </div>
      )}

      <div
        style={{
          flex: 1,
          position: "relative",
          overflow: "hidden",
          backgroundColor: brand.colors.surface,
        }}
      >
        <ViewportProvider
          value={{ width, height: chrome ? height - CHROME_HEIGHT : height }}
        >
          {children}
        </ViewportProvider>
      </div>
    </div>
  );
};
