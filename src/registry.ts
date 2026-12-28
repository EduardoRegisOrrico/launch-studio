import type { VideoEntry } from "./kit/types";
import {
  STARTER_LAUNCH_DURATION,
  STARTER_LAUNCH_FPS,
  StarterLaunch,
} from "./projects/_example/StarterLaunch";
import { FLAT_STARTER_DURATION, FLAT_STARTER_FPS, FlatStarter } from "./projects/_example/flat/FlatStarter";
import { FOOTAGE_STARTER_DURATION, FOOTAGE_STARTER_FPS, FootageStarter } from "./projects/_example/footage/FootageStarter";
import { SOLID_STARTER_DURATION, SOLID_STARTER_FPS, SolidStarter } from "./projects/_example/solid/SolidStarter";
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
  {
    id: "Example-ModeFlat",
    project: "example",
    title: "Mode: flat",
    fps: FLAT_STARTER_FPS,
    durationInFrames: FLAT_STARTER_DURATION,
    width: 1920,
    height: 1080,
    component: FlatStarter,
  },
  {
    id: "Example-ModeFlatVertical",
    project: "example",
    title: "Mode: flat (vertical)",
    fps: FLAT_STARTER_FPS,
    durationInFrames: FLAT_STARTER_DURATION,
    width: 1080,
    height: 1920,
    component: FlatStarter,
  },
  {
    id: "Example-Mode3d",
    project: "example",
    title: "Mode: 3D",
    fps: SOLID_STARTER_FPS,
    durationInFrames: SOLID_STARTER_DURATION,
    width: 1920,
    height: 1080,
    component: SolidStarter,
  },
  {
    id: "Example-Mode3dVertical",
    project: "example",
    title: "Mode: 3D (vertical)",
    fps: SOLID_STARTER_FPS,
    durationInFrames: SOLID_STARTER_DURATION,
    width: 1080,
    height: 1920,
    component: SolidStarter,
  },
  {
    id: "Example-ModeFootage",
    project: "example",
    title: "Mode: footage",
    fps: FOOTAGE_STARTER_FPS,
    durationInFrames: FOOTAGE_STARTER_DURATION,
    width: 1920,
    height: 1080,
    component: FootageStarter,
  },
  {
    id: "Example-ModeFootageVertical",
    project: "example",
    title: "Mode: footage (vertical)",
    fps: FOOTAGE_STARTER_FPS,
    durationInFrames: FOOTAGE_STARTER_DURATION,
    width: 1080,
    height: 1920,
    component: FootageStarter,
  },
];
