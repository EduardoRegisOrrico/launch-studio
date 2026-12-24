import type { ReactNode } from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { useFormat } from "./format";
import { springProgress } from "./motion";
import type { BrandTokens } from "./types";

export interface CaptionBeat {
  text: ReactNode;
  /** Scene-local frame when it enters */
  from: number;
  /** Scene-local frame when it is gone (default: when the next caption enters) */
  to?: number;
  /** Line breaks for the 9:16 cut, when the automatic ones split the sentence badly */
  verticalText?: ReactNode;
}

interface CaptionTrackProps {
  brand: BrandTokens;
  beats: CaptionBeat[];
  /** `plain` = headline-style sentence above the UI; `pill` = dark chip over full-bleed UI */
  variant?: "plain" | "pill";
  position?: "top" | "bottom";
  /** Horizontal alignment in 16:9 (9:16 is always centered) */
  align?: "left" | "center";
  fontSize?: number;
  /** Distance from the chosen edge in px (default: the format's safe margin) */
  offset?: number;
}

const LEAVE = 7;

/**
 * A scene's on-screen lines. Each caption leaves before the next one enters, so two
 * sentences never overlap and a long shot keeps telling the story on mute.
 */
export const CaptionTrack: React.FC<CaptionTrackProps> = ({
  brand,
  beats,
  variant = "plain",
  position = "top",
  align = "center",
  fontSize,
  offset,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { vertical, safe, pick } = useFormat();
  const pill = variant === "pill";

  return (
    <>
      {beats.map((beat, i) => {
        const end = beat.to ?? beats[i + 1]?.from ?? Infinity;
        if (frame < beat.from || frame >= end) return null;
        const enter = springProgress(frame, fps, beat.from, "smooth");
        const leave =
          end === Infinity
            ? 0
            : interpolate(frame, [end - LEAVE, end], [0, 1], {
                extrapolateLeft: "clamp",
              });
        const from = position === "top" ? -14 : 14;
        return (
          <div
            key={beat.from}
            style={{
              position: "absolute",
              left: safe.x,
              right: safe.x,
              [position]: offset ?? safe[position],
              textAlign: vertical ? "center" : align,
              textWrap: "balance",
              fontFamily: pill ? brand.fonts.body : brand.fonts.display,
              fontSize: fontSize ?? (pill ? pick(30, 40) : pick(48, 60)),
              fontWeight: 600,
              lineHeight: 1.22,
              letterSpacing: "-0.018em",
              color: brand.colors.textPrimary,
              opacity: Math.min(1, enter * 1.6) * (1 - leave),
              transform: `translate3d(0, ${(1 - enter) * from - leave * from * 0.5}px, 0)`,
              pointerEvents: "none",
            }}
          >
            <span
              style={
                pill
                  ? {
                      display: "inline-block",
                      padding: "16px 32px",
                      borderRadius: 16,
                      color: "#ffffff",
                      backgroundColor: "rgba(15, 23, 42, 0.92)",
                      boxShadow: "0 20px 50px rgba(0,0,0,0.28)",
                    }
                  : undefined
              }
            >
              {vertical && beat.verticalText != null ? beat.verticalText : beat.text}
            </span>
          </div>
        );
      })}
    </>
  );
};
