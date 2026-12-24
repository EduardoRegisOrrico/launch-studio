import { FONTS } from "../kit/fonts";
import type { BrandTokens } from "../kit/types";

/** The studio's own look, for the example video only. Other videos use the design of their project. */
export const launchStudioBrand: BrandTokens = {
  id: "launch-studio",
  name: "Launch Studio",
  mode: "light",
  logoPath: "brands/launch-studio/logo-mark.svg",
  colors: {
    primary: "#d8431a",
    primaryAccent: "#ef6a3f",
    secondary: "#57534e",
    background: "#ffffff",
    surface: "#ffffff",
    surfaceSubtle: "#faf6f3",
    textPrimary: "#1c1917",
    textSecondary: "#6f6964",
    border: "rgba(28, 25, 23, 0.09)",
    success: "#16a34a",
    warning: "#f59e0b",
    danger: "#dc2626",
  },
  fonts: {
    display: FONTS.spaceGrotesk,
    body: FONTS.inter,
    mono: FONTS.mono,
  },
  stageTint: "rgba(216, 67, 26, 0.12)",
};
