import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { useFormat } from "./format";
import { springProgress } from "./motion";
import type { BrandTokens } from "./types";

interface FeatureBadgeProps {
  brand: BrandTokens;
  label: string;
  delay?: number;
  dot?: boolean;
}

/**
 * Crisp pill badge ("New", "Changelog", "Beta", etc.).
 */
export const FeatureBadge: React.FC<FeatureBadgeProps> = ({
  brand,
  label,
  delay = 0,
  dot = true,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { pick } = useFormat();
  const isDark = brand.mode === "dark";

  const progress = springProgress(frame, fps, delay, "gentlePop");
  const scale = interpolate(progress, [0, 1], [0.88, 1]);
  const opacity = interpolate(progress, [0, 0.4], [0, 1], {
    extrapolateRight: "clamp",
  });

  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 10,
        padding: "10px 22px",
        borderRadius: 999,
        backgroundColor: isDark
          ? `${brand.colors.primary}22`
          : `${brand.colors.primary}18`,
        border: `1px solid ${brand.colors.primary}44`,
        color: brand.colors.primary,
        fontFamily: brand.fonts.body,
        fontSize: pick(26, 34),
        fontWeight: 600,
        letterSpacing: "-0.01em",
        transform: `scale(${scale})`,
        opacity,
      }}
    >
      {dot && (
        <span
          style={{
            width: 9,
            height: 9,
            borderRadius: 999,
            backgroundColor: brand.colors.primary,
            boxShadow: `0 0 12px ${brand.colors.primary}`,
          }}
        />
      )}
      <span>{label}</span>
    </div>
  );
};
