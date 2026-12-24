import type { ComponentType } from "react";

export type BrandMode = "light" | "dark";

export interface BrandTokens {
  /** Machine slug, e.g. "my-app" */
  id: string;
  /** Display name, e.g. "My App" */
  name: string;
  /** Short product URL shown in outros, e.g. "example.com" */
  url?: string;
  /** Default visual theme for launch videos */
  mode: BrandMode;
  /** Path inside /public, e.g. "brands/my-app/logo.png" */
  logoPath?: string;
  /** Logo with the name written out, for outros. Falls back to `logoPath`. */
  wordmark?: { path: string; aspectRatio: number };
  colors: {
    primary: string;
    primaryAccent: string;
    secondary: string;
    background: string;
    surface: string;
    surfaceSubtle: string;
    textPrimary: string;
    textSecondary: string;
    border: string;
    success: string;
    warning: string;
    danger: string;
  };
  fonts: {
    display: string;
    body: string;
    mono: string;
  };
  /** Optional subtle glow/wash tint for stage backgrounds */
  stageTint?: string;
  /** Optional ElevenLabs voice defaults for this brand */
  audio?: {
    voiceId?: string;
    ttsModel?: string;
    language?: string;
  };
}

export interface VideoEntry {
  /** Unique Remotion Composition ID (alphanumeric + hyphens only), e.g. "MyApp-SummerLaunch" */
  id: string;
  /** Project folder in Remotion Studio sidebar, e.g. "my-app" */
  project: string;
  /** Short human title */
  title: string;
  /** Frame rate (default 30 or 60) */
  fps: number;
  /** Total duration in frames */
  durationInFrames: number;
  /** Pixel dimensions (default 1920x1080 for 16:9 launch/changelog) */
  width: number;
  height: number;
  /** Default props passed to the composition */
  defaultProps?: Record<string, unknown>;
  /** React component rendering the video */
  component: ComponentType<any>;
}
