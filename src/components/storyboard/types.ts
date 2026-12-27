import type { z } from "zod";
import type { storyboardSchema } from "./schema.mjs";

export type Storyboard = z.infer<typeof storyboardSchema>;
export type Scene = Storyboard["scenes"][number];
export type ScreenScene = Extract<Scene, { type: "screen" }>;
export type Screen = Storyboard["screens"][number];
export type Step = ScreenScene["steps"][number];

/** What the studio hands to the composition. */
export interface StoryboardProps extends Record<string, unknown> {
  storyboard: Storyboard;
  format: "16:9" | "9:16";
  /** @font-face rules of the brand's fonts, already checked by the studio */
  fontCss: string;
  /** Folder the person's files are served from, ending in "/" */
  filesUrl: string;
  /** Pixel size of the pictures that are used as screens */
  pictures: Record<string, { width: number; height: number }>;
  /** Compiled CSS by screen id, for screens written with Tailwind */
  tailwindCss: Record<string, string>;
  narration: Narration;
}

/** What the narrator says, made by scripts/chat/narration.mjs. Seconds count from the start of the line's scene. */
export interface Narration {
  lines: { scene: number; src: string; at: number; seconds: number; phrases: ScreenScene["captions"]; captioned: boolean }[];
  /** Brings someone's own song to the loudness of the studio's */
  musicGain: number;
}

/** A step with its moment as a frame of the scene. */
export type FrameStep = Omit<Step, "at"> & { at: number };

/** Where a target is on the page, in the page's own pixels, before any scrolling. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
