import { interpolate } from "remotion";
import { type CameraStop } from "../../kit/camera";
import type { CursorWaypoint } from "../../kit/CursorLayer";
import { EASING } from "../../kit/motion";
import type { Box, FrameStep } from "./types";

const CAMERA_MOVE = 26;
const SCROLL_MOVE = 24;
const CURSOR_MOVE = 24;
/** Typing faster than this is not readable. */
const FRAMES_PER_KEY = 2;

export const typingFrames = (text: string) => text.length * FRAMES_PER_KEY;

const sortSteps = (steps: FrameStep[]) => [...steps].sort((a, b) => a.at - b.at);

/** How far the page is scrolled at a frame. */
export const scrollAt = (steps: FrameStep[], boxes: Record<string, Box>, frame: number, page: { height: number; view: number }): number => {
  let from = 0;
  for (const step of sortSteps(steps)) {
    const box = step.do === "scroll" && step.target ? boxes[step.target] : undefined;
    if (!box || frame < step.at) continue;
    const to = Math.max(0, Math.min(box.y - page.view * 0.18, page.height - page.view));
    from = interpolate(frame, [step.at, step.at + SCROLL_MOVE], [from, to], { easing: EASING.quintInOut, extrapolateRight: "clamp" });
  }
  return from;
};

interface View {
  /** Size of the screen's page, in its own pixels */
  width: number;
  height: number;
  /** Page height including what is below the fold */
  pageHeight: number;
  /** Pixels in the video for one pixel of the page */
  scale: number;
  maxZoom: number;
}

/** Camera stops from focus and wide steps. With none of them, a slow push keeps the shot alive. */
export const cameraStops = (steps: FrameStep[], boxes: Record<string, Box>, view: View, duration: number): CameraStop[] => {
  const moves = sortSteps(steps).filter((step) => step.do === "wide" || (step.do === "focus" && step.target && boxes[step.target]));
  if (moves.length === 0) return [{ at: 0, scale: 1 }, { at: duration, scale: 1.035, easing: (t) => t }];
  const stops: CameraStop[] = [{ at: 0, scale: 1 }];
  moves.forEach((step, i) => {
    const last = stops[stops.length - 1];
    const start = Math.max(last.at, step.at);
    const arrive = Math.min(start + CAMERA_MOVE, Math.max(start + 8, moves[i + 1]?.at ?? Infinity));
    if (start > last.at) stops.push({ ...last, at: start, easing: undefined });
    const box = step.do === "focus" && step.target ? boxes[step.target] : undefined;
    if (!box) return void stops.push({ at: arrive, scale: 1 });
    const y = box.y - scrollAt(steps, boxes, arrive + SCROLL_MOVE, { height: view.pageHeight, view: view.height });
    const fit = Math.min((view.width * 0.62) / Math.max(1, box.width), (view.height * 0.6) / Math.max(1, box.height), 2);
    // Closer than this would cut the target off, whatever zoom was asked for.
    const whole = Math.min((view.width * 0.95) / Math.max(1, box.width), (view.height * 0.95) / Math.max(1, box.height));
    stops.push({
      at: arrive,
      scale: Math.max(1, Math.min(step.zoom ?? fit, whole, view.maxZoom)),
      fx: (box.x + box.width / 2) / view.width,
      fy: (y + box.height / 2) / view.height,
    });
  });
  return stops;
};

/** The cursor's path in video pixels: it waits, travels to each click, and rests there. */
export const cursorPath = (steps: FrameStep[], boxes: Record<string, Box>, view: View): CursorWaypoint[] => {
  const clicks = sortSteps(steps).filter((step) => step.do === "click" && step.target && boxes[step.target]);
  if (clicks.length === 0) return [];
  const path: CursorWaypoint[] = [];
  for (const step of clicks) {
    const box = boxes[step.target as string];
    const y = box.y - scrollAt(steps, boxes, step.at, { height: view.pageHeight, view: view.height });
    const to = { x: (box.x + box.width / 2) * view.scale, y: (y + box.height / 2) * view.scale };
    const last = path[path.length - 1] ?? { frame: -Infinity, x: view.width * view.scale * 0.72, y: view.height * view.scale * 0.88 };
    path.push({ frame: Math.min(step.at - 4, Math.max(last.frame + 8, step.at - CURSOR_MOVE)), x: last.x, y: last.y });
    path.push({ frame: step.at, ...to, click: true });
  }
  return path;
};
