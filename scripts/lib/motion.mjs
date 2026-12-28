/** Finds movement that isn't smooth, from the frames of a video as tiny gray grids (`readGrid` in frames.mjs). */

/** How much each frame differs from the one before it, from 0 to 255. A cut is not a movement, so it counts as 0. */
export const movement = (gray, cells) =>
  Array.from({ length: gray.length / cells }, (_, f) => {
    let sum = 0;
    if (f > 0) for (let i = 0; i < cells; i++) sum += Math.abs(gray[f * cells + i] - gray[(f - 1) * cells + i]);
    return sum > 18 * cells ? 0 : sum / cells;
  });

/** A cell that changes by this much is moving, and by this much or less is standing still. In between, nobody can say. */
const MOVES = 3;
const STILL = 1;
/** How far away the movement before and after a repeated picture may be, in frames */
const NEAR = 3;

/**
 * For each frame, how much of what moves around it stands still in it, from 0 to 1. A clip of 24 pictures a second in a
 * film of 30 has a 1 on every fifth frame, also when something smooth lies on top of it.
 */
function hitches(gray, cells) {
  const total = gray.length / cells;
  const moves = new Uint8Array(gray.length);
  for (let at = cells; at < gray.length; at++) {
    const step = Math.abs(gray[at] - gray[at - cells]);
    moves[at] = step >= MOVES ? 2 : step > STILL ? 1 : 0;
  }
  return Array.from({ length: total }, (_, f) => {
    if (f < 2 || f > total - 2) return 0;
    let [moving, still] = [0, 0];
    for (let i = 0; i < cells; i++) {
      let [before, after] = [false, false];
      for (let k = 1; k <= NEAR; k++) {
        before ||= f - k > 0 && moves[(f - k) * cells + i] === 2;
        after ||= f + k < total && moves[(f + k) * cells + i] === 2;
      }
      if (!before || !after) continue;
      moving++;
      if (moves[f * cells + i] === 0) still++;
    }
    return moving >= cells * 0.02 ? still / moving : 0;
  });
}

/**
 * Frames in which the whole picture nearly stops between frames that move. A slow zoom over a repeated picture still
 * changes something, so here it only has to be far less than around it.
 */
const dips = (motion) =>
  motion.map((step, f) => {
    if (f <= NEAR || f >= motion.length - NEAR) return false;
    const around = [...motion.slice(f - NEAR, f), ...motion.slice(f + 1, f + 1 + NEAR)].sort((a, b) => a - b);
    return around[NEAR] > 0.8 && step < around[NEAR] * 0.45;
  });

/**
 * Stretches in which pictures repeat in a rhythm, five times or more, and how many new `pictures` a second are left.
 * In a film of 30, a clip of 24 repeats one on every fifth frame, and a clip of 25 on every sixth. Slower than that it
 * is the rhythm of an animation.
 */
function repeats(repeated, fps) {
  // A picture that stays for two frames more is one repeat, not two.
  const starts = repeated.flatMap((is, f) => (is && !repeated[f - 1] ? [f] : []));
  const found = [];
  for (const f of starts) {
    const last = found.at(-1);
    if (last && f - last.at(-1) <= fps / 2) last.push(f);
    else found.push([f]);
  }
  return found.flatMap((list) => {
    const gaps = list.slice(1).map((f, i) => f - list[i]);
    const share = (is) => gaps.filter(is).length / gaps.length;
    const every = [2, 3, 4, 5, 6].find((n) => share((gap) => gap === n) >= 0.8) ?? (fps > 45 && share((gap) => gap === 2 || gap === 3) >= 0.8 ? 2.5 : undefined);
    if (list.length < 5 || !every) return [];
    // How many frames each picture is there too long, in the gaps that keep the rhythm
    const extra = list.slice(0, -1).filter((_, i) => Math.abs(gaps[i] - every) < 1).map((f) => repeated.slice(f).findIndex((is) => !is));
    const more = extra.reduce((sum, n) => sum + n, 0) / extra.length;
    return [{ from: list[0], to: list.at(-1), pictures: Math.round((fps * (every - more)) / every) }];
  });
}

/** Where a clip or a film has too few pictures: from which frame to which, and how many new ones there are in a second */
export function stutters(gray, cells, fps) {
  const dip = dips(movement(gray, cells));
  return repeats(hitches(gray, cells).map((share, f) => share > 0.6 || dip[f]), fps);
}

/** Stretches where big and small steps take turns for a third of a second or more. The eye sees that as shaking. */
export function shakes(motion, fps) {
  const turns = motion.map((step, f) => {
    if (f < 2 || f > motion.length - 2) return 0;
    const around = (motion[f - 1] + motion[f + 1]) / 2;
    const middle = (step + around) / 2;
    return middle > 0.8 && Math.abs(step - around) > middle * 0.35 ? Math.sign(step - around) : 0;
  });
  const found = [];
  let start = 2;
  for (let f = 3; f <= turns.length; f++) {
    if (f < turns.length && turns[f] !== 0 && turns[f] === -turns[f - 1]) continue;
    if (f - start >= Math.max(6, fps / 3) && turns[start]) found.push({ from: start, to: f - 1 });
    start = f;
  }
  return found;
}
