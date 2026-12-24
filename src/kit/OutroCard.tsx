import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { FeatureBadge } from "./FeatureBadge";
import { useFormat } from "./format";
import { KineticHeadline } from "./KineticHeadline";
import { springProgress } from "./motion";
import type { BrandTokens } from "./types";

interface OutroCardProps {
  brand: BrandTokens;
  headline: string;
  subline?: string;
  badge?: string;
  ctaUrl?: string;
}

/**
 * Clean closing card with brand mark, final headline, and URL/CTA. A slow push runs for
 * the whole card, so it never turns into a frozen frame.
 */
export const OutroCard: React.FC<OutroCardProps> = ({
  brand,
  headline,
  subline,
  badge,
  ctaUrl,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const logoProgress = springProgress(frame, fps, 0, "gentlePop");
  const subProgress = springProgress(frame, fps, 14, "smooth");
  const ctaProgress = springProgress(frame, fps, 22, "smooth");

  const { pick } = useFormat();
  const resolvedUrl = ctaUrl ?? brand.url;

  return (
    <AbsoluteFill
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 28,
        padding: pick(96, 64),
        transform: `scale(${interpolate(frame, [0, durationInFrames], [1, 1.045]).toFixed(5)})`,
      }}
    >
      {(brand.wordmark ?? brand.logoPath) && (
        <div
          style={{
            transform: `scale(${interpolate(logoProgress, [0, 1], [0.8, 1])})`,
            opacity: interpolate(logoProgress, [0, 0.45], [0, 1], {
              extrapolateRight: "clamp",
            }),
            marginBottom: 4,
          }}
        >
          {brand.wordmark ? (
            <Img
              src={staticFile(brand.wordmark.path)}
              style={{
                width: pick(440, 520),
                height: pick(440, 520) / brand.wordmark.aspectRatio,
              }}
            />
          ) : (
            <Img
              src={staticFile(brand.logoPath ?? "")}
              style={{ height: pick(88, 120), width: "auto", objectFit: "contain" }}
            />
          )}
        </div>
      )}

      {badge && <FeatureBadge brand={brand} label={badge} delay={4} />}

      <KineticHeadline
        brand={brand}
        text={headline}
        delay={8}
        fontSize={pick(92, 96)}
      />

      {subline && (
        <p
          style={{
            margin: 0,
            maxWidth: 940,
            textAlign: "center",
            fontFamily: brand.fonts.body,
            fontSize: pick(34, 42),
            lineHeight: 1.4,
            textWrap: "balance",
            color: brand.colors.textSecondary,
            opacity: interpolate(subProgress, [0, 0.6], [0, 1], {
              extrapolateRight: "clamp",
            }),
            transform: `translate3d(0, ${interpolate(subProgress, [0, 1], [18, 0])}px, 0)`,
          }}
        >
          {subline}
        </p>
      )}

      {resolvedUrl && (
        <div
          style={{
            marginTop: 12,
            padding: "14px 32px",
            borderRadius: 999,
            backgroundColor: brand.colors.primary,
            color: "#ffffff",
            fontFamily: brand.fonts.display,
            fontSize: pick(30, 38),
            fontWeight: 600,
            letterSpacing: "-0.01em",
            boxShadow: `0 18px 40px -10px ${brand.colors.primary}88`,
            opacity: interpolate(ctaProgress, [0, 0.5], [0, 1], {
              extrapolateRight: "clamp",
            }),
            transform: `translate3d(0, ${interpolate(ctaProgress, [0, 1], [18, 0])}px, 0)`,
          }}
        >
          {resolvedUrl}
        </div>
      )}
    </AbsoluteFill>
  );
};
