import { FONTS } from "../kit/fonts";
import type { BrandTokens } from "../kit/types";

/**
 * Placeholder values, not a design to use. A brand holds the design of the project a video is for,
 * read from that project's own files. To add one: pnpm new:brand <slug> "<Display Name>" --from <files>
 */
export const templateBrand: BrandTokens = {
  id: "template",
  name: "Product Name",
  url: "example.com",
  mode: "dark",
  colors: {
    primary: "#6366f1",
    primaryAccent: "#818cf8",
    secondary: "#1e293b",
    background: "#090b10",
    surface: "#111520",
    surfaceSubtle: "#171c2b",
    textPrimary: "#f8fafc",
    textSecondary: "#94a3b8",
    border: "rgba(255, 255, 255, 0.1)",
    success: "#22c55e",
    warning: "#f59e0b",
    danger: "#ef4444",
  },
  fonts: {
    display: FONTS.spaceGrotesk,
    body: FONTS.inter,
    mono: FONTS.mono,
  },
};
