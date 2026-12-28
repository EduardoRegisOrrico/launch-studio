import type { Take } from "./footage";
import type { TimedWord } from "./SyncedCaptions";

/** The faces in one clip, from `pnpm clip:faces`: every so many seconds a list of boxes, `[x, y, width, height]` from 0 to 1 */
export interface FaceTrack {
  every: number;
  /** Width of the clip divided by its height */
  ratio: number;
  at: number[][][];
}

export interface Frame {
  width: number;
  height: number;
}

/**
 * Where a point of a clip is on the screen, in pixels, on a second of the film. The point goes from 0 to 1, `ratio` is
 * the clip's width divided by its height, and `scale` is how many pixels wide the whole clip is there. With it, a label
 * stays on somebody in every format, and through a slow push.
 */
export const onScreen = ({ from, to, focus = { x: 0.5, y: 0.5 }, zoom = [1, 1.05] }: Take, point: { x: number; y: number }, second: number, { width, height }: Frame, ratio = 16 / 9) => {
  const [first, last] = typeof zoom === "number" ? [zoom, zoom] : zoom;
  const closer = first + (last - first) * Math.min(1, Math.max(0, (second - from) / (to - from)));
  const wide = Math.max(width, height * ratio);
  const high = wide / ratio;
  // The clip covers the frame around its focus, and comes closer around the same point.
  const place = (share: number, of: number, clip: number, keep: number) => of * keep + (share - keep) * clip * closer;
  return { x: place(point.x, width, wide, focus.x), y: place(point.y, height, high, focus.y), scale: wide * closer };
};

export type Box = { left: number; top: number; right: number; bottom: number };

/** The faces on the screen on a second of the film. The last take that is on is the one that is seen. */
export const facesAt = (second: number, takes: Take[], faces: Record<string, FaceTrack | undefined>, frame: Frame): Box[] => {
  const take = takes.filter(({ from, to }) => second >= from && second < to).at(-1);
  const track = take && faces[take.src];
  if (!take || !track) return [];
  const place = ((take.in ?? 0) + (second - take.from) * (take.speed ?? 1)) / track.every;
  // Both looks around this moment, so that a face that moves is covered on its way
  return [...new Set([Math.floor(place), Math.ceil(place)])].flatMap((i) => track.at[i] ?? []).map(([x, y, w, h]) => {
    const [a, b] = [onScreen(take, { x, y }, second, frame, track.ratio), onScreen(take, { x: x + w, y: y + h }, second, frame, track.ratio)];
    return { left: a.x, top: a.y, right: b.x, bottom: b.y };
  });
};

/** How much of the faces a box hides: 1 is one whole face */
export const hidden = (box: Box, faces: Box[]): number =>
  faces.reduce((sum, face) => {
    const wide = Math.min(box.right, face.right) - Math.max(box.left, face.left);
    const high = Math.min(box.bottom, face.bottom) - Math.max(box.top, face.top);
    return sum + (Math.max(0, wide) * Math.max(0, high)) / ((face.right - face.left) * (face.bottom - face.top));
  }, 0);

/** Words in groups that can be read at once. A sentence ends its group, unless it would be a very short one. */
export const captionLines = (words: TimedWord[], most = 7): TimedWord[][] => {
  const lines: TimedWord[][] = [[]];
  for (const word of words) {
    const line = lines.at(-1) as TimedWord[];
    line.push(word);
    if (line.length >= most || (/[.!?]$/.test(word.word) && line.length >= 3)) lines.push([]);
  }
  return lines.filter((line) => line.length > 0);
};

/** More than this share of a face under a caption is too much. A chin that is touched is not. */
const TOO_MUCH = 0.12;

/**
 * Top or bottom for each group of words. `covers` says how much of the faces a side hides while the group is read. A
 * caption only moves when it has to, and goes back when the picture changes to another clip.
 */
export const captionSides = <Side extends string>(groups: { clip?: string; covers: Record<Side, number> }[], usual: Side, other: Side): Side[] => {
  let side = usual;
  return groups.map(({ clip, covers }, i) => {
    if (i > 0 && clip !== groups[i - 1].clip) side = usual;
    const across = side === usual ? other : usual;
    if (covers[side] > TOO_MUCH && covers[across] < covers[side] / 2) side = across;
    return side;
  });
};
