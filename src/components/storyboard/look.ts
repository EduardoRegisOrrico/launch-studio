import type { BrandTokens } from "../../kit/types";
import type { Storyboard } from "./types";

/** The kit appends alpha to colors ("#d8431a2e"), so every CSS color becomes six hex digits. */
const toHex = (color: string): string => {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  if (!pen) return color;
  // A color with alpha is seen over the background, never over black.
  pen.fillStyle = "#ffffff";
  pen.fillRect(0, 0, 1, 1);
  pen.fillStyle = color;
  pen.fillRect(0, 0, 1, 1);
  const [r, g, b] = pen.getImageData(0, 0, 1, 1).data;
  return `#${[r, g, b].map((part) => part.toString(16).padStart(2, "0")).join("")}`;
};

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const part = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** WCAG contrast ratio of two hex colors. */
export const contrast = (a: string, b: string) => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
};

export interface Look {
  tokens: BrandTokens;
  /** Text on top of the primary color: white, unless that would be hard to read */
  onPrimary: string;
  /** Large text can use the primary color on the background */
  primaryIsReadable: boolean;
  logo?: string;
}

const stack = (family: string) => `"${family}", system-ui, "Noto Sans", "Noto Sans CJK SC", sans-serif`;

export const lookOf = (brand: Storyboard["brand"], fileUrl: (name: string) => string): Look => {
  const [primary, background, surface, text, mutedText] = [
    brand.colors.primary,
    brand.colors.background,
    brand.colors.surface,
    brand.colors.text,
    brand.colors.mutedText,
  ].map(toHex);
  return {
    tokens: {
      id: "storyboard",
      name: brand.name,
      url: brand.url,
      mode: brand.mode,
      colors: {
        primary,
        primaryAccent: brand.colors.accent ? toHex(brand.colors.accent) : primary,
        secondary: mutedText,
        background,
        surface,
        surfaceSubtle: surface,
        textPrimary: text,
        textSecondary: mutedText,
        border: brand.colors.border ?? `${text}1f`,
        success: primary,
        warning: primary,
        danger: primary,
      },
      fonts: { display: stack(brand.headingFont), body: stack(brand.bodyFont), mono: stack(brand.bodyFont) },
    },
    onPrimary: contrast(primary, "#ffffff") >= 3 ? "#ffffff" : contrast(primary, text) > contrast(primary, background) ? text : background,
    primaryIsReadable: contrast(primary, background) >= 3,
    // As a picture, an SVG cannot run scripts or load anything.
    logo: brand.logo ? fileUrl(brand.logo) : brand.logoSvg ? `data:image/svg+xml,${encodeURIComponent(brand.logoSvg)}` : undefined,
  };
};
