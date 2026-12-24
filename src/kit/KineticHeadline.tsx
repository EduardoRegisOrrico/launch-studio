import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { useFormat } from "./format";
import { springProgress } from "./motion";
import type { BrandTokens } from "./types";

interface KineticHeadlineProps {
  brand: BrandTokens;
  text: string;
  /** Word or phrase from `text` to color with brand primary */
  highlight?: string;
  /** Starting delay in frames. A small negative delay gives the video a readable first frame. */
  delay?: number;
  /** Stagger between words in frames */
  wordStagger?: number;
  /** `blur` softens words in; `mask` slides them up from behind their own baseline */
  reveal?: "blur" | "mask";
  fontSize?: number;
  align?: "left" | "center";
  maxWidth?: number;
}

const plain = (word: string) =>
  word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** Indexes of the words that make up `phrase`, matched whole and in order. */
export const phraseIndexes = (words: string[], phrase?: string): Set<number> => {
  const target = (phrase ?? "").split(/\s+/).map(plain).filter(Boolean);
  const found = new Set<number>();
  if (target.length === 0) return found;
  words.forEach((_, start) => {
    if (target.every((t, i) => plain(words[start + i] ?? "") === t)) {
      target.forEach((_t, i) => found.add(start + i));
    }
  });
  return found;
};

/**
 * Word-by-word headline reveal with balanced line breaks (no orphan on the last line).
 * Sized for high readability even when compressed down to 720p on X/web.
 */
export const KineticHeadline: React.FC<KineticHeadlineProps> = ({
  brand,
  text,
  highlight,
  delay = 0,
  wordStagger = 3,
  reveal = "blur",
  fontSize = 84,
  align = "center",
  maxWidth,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { pick } = useFormat();
  const words = text.split(/\s+/).filter(Boolean);
  const highlighted = phraseIndexes(words, highlight);

  return (
    <div
      style={{
        maxWidth: maxWidth ?? pick(1380, 952),
        fontFamily: brand.fonts.display,
        fontSize,
        fontWeight: 700,
        lineHeight: 1.1,
        letterSpacing: "-0.035em",
        textAlign: align,
        textWrap: "balance",
      }}
    >
      {words.map((word, index) => {
        const progress = springProgress(
          frame,
          fps,
          delay + index * wordStagger,
          reveal === "mask" ? "smooth" : "crisp",
        );
        const blur = interpolate(progress, [0, 0.7], [8, 0], {
          extrapolateRight: "clamp",
        });
        // 2D on purpose: translate3d gives each word its own layer, and every layer snaps to
        // whole pixels on its own, so the words tick while a camera moves over them.
        const motion: React.CSSProperties =
          reveal === "mask"
            ? { transform: `translateY(${(1 - progress) * 112}%)` }
            : {
                transform: `translateY(${(1 - progress) * 28}px)`,
                filter: blur > 0.2 ? `blur(${blur}px)` : undefined,
                opacity: interpolate(progress, [0, 0.45], [0, 1], {
                  extrapolateRight: "clamp",
                }),
              };
        return (
          <span key={`${word}-${index}`}>
            <span
              style={{
                display: "inline-block",
                // Room for accents, descenders and tight tracking inside the clip.
                ...(reveal === "mask"
                  ? {
                      clipPath: "inset(-0.12em -0.12em -0.02em -0.12em)",
                      paddingBottom: "0.14em",
                      marginBottom: "-0.14em",
                      verticalAlign: "top",
                    }
                  : {}),
              }}
            >
              <span
                style={{
                  display: "inline-block",
                  color: highlighted.has(index)
                    ? brand.colors.primary
                    : brand.colors.textPrimary,
                  ...motion,
                }}
              >
                {word}
              </span>
            </span>{" "}
          </span>
        );
      })}
    </div>
  );
};
