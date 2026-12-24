import type { VideoEntry } from "./kit/types";
import {
  STARTER_LAUNCH_DURATION,
  StarterLaunch,
} from "./projects/_example/StarterLaunch";

/**
 * Central registry of all launch/changelog videos across all projects.
 * Adding a new video via `pnpm new:video <project> <slug>` appends it here automatically.
 */

export const VIDEO_REGISTRY: VideoEntry[] = [
  {
    id: "Example-StarterLaunch",
    project: "example",
    title: "Starter Launch Demo",
    fps: 30,
    durationInFrames: STARTER_LAUNCH_DURATION,
    width: 1920,
    height: 1080,
    component: StarterLaunch,
  },
  {
    id: "Example-StarterLaunchVertical",
    project: "example",
    title: "Starter Launch Demo (vertical)",
    fps: 30,
    durationInFrames: STARTER_LAUNCH_DURATION,
    width: 1080,
    height: 1920,
    component: StarterLaunch,
  },
];
