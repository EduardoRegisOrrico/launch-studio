import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { springProgress } from "./motion";
import type { BrandTokens } from "./types";

interface CaptionBarProps {
  brand: BrandTokens;
  text: string;
  delay?: number;
  position?: "bottom" | "top";
}

/**
 * High-contrast floating caption pill designed for muted autoplay viewers
 * (changelog feeds, X, LinkedIn). Always readable at 720p.
 */
export const CaptionBar: React.FC<CaptionBarProps> = ({
  brand,
  text,
  delay = 0,
  position = "bottom",
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const isDark = brand.mode === "dark";

  const progress = springProgress(frame, fps, delay, "crisp");
  const y = interpolate(progress, [0, 1], [position === "bottom" ? 24 : -24, 0]);
  const opacity = interpolate(progress, [0, 0.4], [0, 1], {
    extrapolateRight: "clamp",
  });

  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        [position]: 44,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
        transform: `translate3d(0, ${y}px, 0)`,
        opacity,
      }}
    >
      <div
        style={{
          maxWidth: 1280,
          padding: "16px 32px",
          borderRadius: 16,
          backgroundColor: isDark
            ? "rgba(15, 23, 42, 0.86)"
            : "rgba(15, 23, 42, 0.9)",
          color: "#ffffff",
          border: "1px solid rgba(255,255,255,0.12)",
          boxShadow: "0 20px 50px rgba(0,0,0,0.28)",
          fontFamily: brand.fonts.body,
          fontSize: 28,
          fontWeight: 500,
          lineHeight: 1.3,
          letterSpacing: "-0.015em",
          textAlign: "center",
        }}
      >
        {text}
      </div>
    </div>
  );
};
