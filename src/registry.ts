import type { VideoEntry } from "./kit/types";
import {
  STARTER_LAUNCH_DURATION,
  STARTER_LAUNCH_FPS,
  StarterLaunch,
} from "./projects/_example/StarterLaunch";
import { LAUDO_DURATION, LaudoVideo } from "./projects/_example/laudo/LaudoVideo";
import { RASCUNHO_DURATION, Rascunho } from "./projects/_example/laudo/Rascunho";

/**
 * Central registry of all launch/changelog videos across all projects.
 * Adding a new video via `pnpm new:video <project> <slug>` appends it here automatically.
 */

export const VIDEO_REGISTRY: VideoEntry[] = [
  {
    id: "Example-StarterLaunch",
    project: "example",
    title: "Starter Launch Demo",
    fps: STARTER_LAUNCH_FPS,
    durationInFrames: STARTER_LAUNCH_DURATION,
    width: 1920,
    height: 1080,
    component: StarterLaunch,
  },
  {
    id: "Example-StarterLaunchVertical",
    project: "example",
    title: "Starter Launch Demo (vertical)",
    fps: STARTER_LAUNCH_FPS,
    durationInFrames: STARTER_LAUNCH_DURATION,
    width: 1080,
    height: 1920,
    component: StarterLaunch,
  },
  {
    id: "Example-Laudo",
    project: "example",
    title: "Laudo: check before you publish (Portuguese)",
    fps: 30,
    durationInFrames: LAUDO_DURATION,
    width: 1920,
    height: 1080,
    component: LaudoVideo,
  },
  {
    id: "Example-LaudoVertical",
    project: "example",
    title: "Laudo: check before you publish (Portuguese, vertical)",
    fps: 30,
    durationInFrames: LAUDO_DURATION,
    width: 1080,
    height: 1920,
    component: LaudoVideo,
  },
  {
    id: "Example-LaudoRascunho",
    project: "example",
    title: "Laudo: draft with faults planted on purpose",
    fps: 30,
    durationInFrames: RASCUNHO_DURATION,
    width: 1920,
    height: 1080,
    defaultProps: { corrigido: false },
    component: Rascunho,
  },
  {
    id: "Example-LaudoCorrigido",
    project: "example",
    title: "Laudo: the same draft, repaired",
    fps: 30,
    durationInFrames: RASCUNHO_DURATION,
    width: 1920,
    height: 1080,
    defaultProps: { corrigido: true },
    component: Rascunho,
  },
];
