import { cue, land, type SfxEvent, thinKeys } from "../../kit/sfx";
import { FPS, timeline } from "./schema.mjs";
import { SOUNDS } from "./sounds.mjs";
import { typingFrames } from "./steps";
import type { Scene, Storyboard } from "./types";

const TRANSITION = 16;

export interface Shot {
  scene: Scene;
  /** Frame where the scene takes over, in the middle of its transition: this is what lands on the beat */
  start: number;
  /** Frames the scene is on screen before `start`, while it comes in */
  lead: number;
  /** Frames the scene is mounted for, including both transitions */
  mounted: number;
  /** Length of the transition into this scene, 0 for a cut */
  transition: number;
}

export const planShots = (scenes: Storyboard["scenes"]): { shots: Shot[]; durationInFrames: number } => {
  const entries = timeline(scenes);
  const into = (index: number) => (index === 0 || index >= scenes.length || scenes[index].into === "cut" ? 0 : TRANSITION);
  const shots = entries.map(({ scene, start, seconds }: { scene: Scene; start: number; seconds: number }, i: number) => ({
    scene,
    start: Math.round(start * FPS),
    lead: into(i) / 2,
    transition: into(i),
    mounted: Math.round(seconds * FPS) + into(i) / 2 + into(i + 1) / 2,
  }));
  const last = entries[entries.length - 1];
  return { shots, durationInFrames: Math.round((last.start + last.seconds) * FPS) };
};

/** Sounds of what happens on screen. Each has a visible cause. */
export const soundCues = (shots: Shot[]): SfxEvent[] =>
  shots.flatMap(({ scene, start, transition }) => {
    const sounds: SfxEvent[] = transition && ["whip", "zoom"].includes(scene.into) ? [land(SOUNDS.change, 0.8)(start)] : [];
    if (scene.type === "outro") sounds.push(cue("chime")(start + 8));
    if (scene.type === "points") scene.points.forEach((_, i) => sounds.push(cue(SOUNDS.appear, 0.6)(start + pointAt(i, scene.points.length, scene.seconds))));
    if (scene.type !== "screen") return sounds;
    for (const step of scene.steps) {
      const at = start + Math.round(step.at * FPS);
      if (step.do === "click") sounds.push(land(SOUNDS.click)(at));
      if (step.do === "show") sounds.push(cue(SOUNDS.appear, 0.7)(at));
      if (step.do === "type" && step.text) {
        const keys = Array.from({ length: Math.floor(typingFrames(step.text) / 3) }, (_, i) => at + i * 3);
        sounds.push(...thinKeys(keys).map(cue(SOUNDS.key, 0.8)));
      }
    }
    return sounds;
  });

/** Frame of the scene where point `i` appears: evenly spread, with time left to read the last one. */
export const pointAt = (i: number, count: number, seconds: number) => Math.round(6 + i * ((seconds * FPS * 0.72) / count));
