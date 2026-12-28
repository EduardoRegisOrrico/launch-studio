import { noise2D } from "@remotion/noise";
import type { ReactNode } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { seeThrough } from "./render";
import type { BrandTokens } from "./types";

interface StageProps {
  brand: BrandTokens;
  /** Subtle architectural grid overlay */
  grid?: boolean;
  /** Soft radial brand glow behind content */
  glow?: boolean;
  /** Subtle procedural film grain to prevent MP4 gradient banding (default true) */
  grain?: boolean;
  /** Soft studio edge vignette for focal depth (default true) */
  vignette?: boolean;
  /** Optional 0..1 music/beat pulse (e.g. from useBeatPulse) to gently breathe the ambient light */
  pulse?: number;
  /** Override background color */
  background?: string;
  children: ReactNode;
}

const GRAIN_SVG = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='1'/%3E%3C/svg%3E")`;

/**
 * Full-bleed stage driven by a project's BrandTokens.
 * Layers organic noise-driven lighting, architectural grid, subtle film grain,
 * and a studio vignette for rich SaaS launch depth. `pnpm export --transparent` leaves all of these out.
 */
export const Stage: React.FC<StageProps> = ({
  brand,
  grid = true,
  glow = true,
  grain = true,
  vignette = true,
  pulse = 0,
  background,
  children,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const isDark = brand.mode === "dark";

  // Smooth organic lighting drift via 2D simplex noise
  const t = frame / (fps * 14);
  const driftX = noise2D("stage-light-x", t, 0.25) * 48;
  const driftY = noise2D("stage-light-y", 0.75, t) * 28;
  const clampedPulse = Math.max(0, Math.min(1, pulse));
  const glowOpacity = 1 + clampedPulse * 0.28;

  const bg = background ?? brand.colors.background;
  const gridColor = isDark ? "rgba(255,255,255,0.045)" : "rgba(15,23,42,0.042)";

  // Subtle per-frame grain phase shift (slow 12fps cadence for authentic cinema texture)
  const grainStep = Math.floor(frame / Math.max(1, Math.round(fps / 12)));
  const grainX = (grainStep * 37) % 180;
  const grainY = (grainStep * 71) % 180;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: seeThrough ? undefined : bg,
        color: brand.colors.textPrimary,
        fontFamily: brand.fonts.body,
        overflow: "hidden",
      }}
    >
      {/* Top wash / organic ambient brand lighting */}
      {glow && !seeThrough && (
        <AbsoluteFill style={{ pointerEvents: "none", opacity: glowOpacity }}>
          <div
            style={{
              position: "absolute",
              inset: -140,
              transform: `translate3d(${driftX.toFixed(2)}px, ${driftY.toFixed(2)}px, 0) scale(${1 + clampedPulse * 0.03})`,
              background: isDark
                ? `radial-gradient(ellipse 65% 50% at 50% 14%, ${brand.colors.primary}2e 0%, transparent 70%),
                   radial-gradient(ellipse 46% 42% at 82% 85%, ${brand.colors.primaryAccent}1f 0%, transparent 70%),
                   radial-gradient(ellipse 40% 34% at 16% 78%, ${brand.colors.primary}14 0%, transparent 72%)`
                : `radial-gradient(ellipse 75% 52% at 50% 0%, ${brand.stageTint ?? `${brand.colors.primary}1c`} 0%, transparent 68%),
                   radial-gradient(ellipse 45% 40% at 88% 92%, ${brand.colors.primaryAccent}14 0%, transparent 70%)`,
            }}
          />
        </AbsoluteFill>
      )}

      {/* Subtle architectural dot/line grid */}
      {grid && !seeThrough && (
        <AbsoluteFill
          style={{
            pointerEvents: "none",
            backgroundImage: `linear-gradient(to right, ${gridColor} 1px, transparent 1px), linear-gradient(to bottom, ${gridColor} 1px, transparent 1px)`,
            backgroundSize: "64px 64px",
            maskImage:
              "radial-gradient(ellipse 85% 75% at 50% 45%, black 35%, transparent 100%)",
            WebkitMaskImage:
              "radial-gradient(ellipse 85% 75% at 50% 45%, black 35%, transparent 100%)",
          }}
        />
      )}

      <AbsoluteFill>{children}</AbsoluteFill>

      {/* Subtle studio vignette */}
      {vignette && !seeThrough && (
        <AbsoluteFill
          style={{
            pointerEvents: "none",
            background: isDark
              ? "radial-gradient(ellipse 82% 80% at 50% 48%, transparent 56%, rgba(0,0,0,0.42) 100%)"
              : "radial-gradient(ellipse 86% 84% at 50% 48%, transparent 64%, rgba(15,23,42,0.065) 100%)",
          }}
        />
      )}

      {/* Subtle procedural film grain (eliminates 8-bit H.264 gradient banding) */}
      {grain && !seeThrough && (
        <AbsoluteFill
          style={{
            pointerEvents: "none",
            backgroundImage: GRAIN_SVG,
            backgroundRepeat: "repeat",
            backgroundPosition: `${grainX}px ${grainY}px`,
            opacity: isDark ? 0.036 : 0.022,
            mixBlendMode: isDark ? "screen" : "multiply",
          }}
        />
      )}
    </AbsoluteFill>
  );
};
