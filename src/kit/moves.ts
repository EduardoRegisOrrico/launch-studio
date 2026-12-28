/**
 * How things move, as plain functions of a number from 0 to 1. For pictures that are drawn from a time in seconds:
 * `kit/flat` and `kit/three`. Components use `SPRINGS`, `EASING` and `interpolate` instead.
 */
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const ramp = (t: number, from: number, to: number) => clamp((t - from) / (to - from));
export const smooth = (k: number) => k * k * (3 - 2 * k);
/** Leaves, or takes over: faster and faster, never slows down */
export const leave = (k: number, power = 3) => k ** power;
/** Arrives: full speed at first, then half of the way again and again */
export const arrive = (k: number, sharp = 7) => (1 - Math.exp(-sharp * k)) / (1 - Math.exp(-sharp));
/** When `arrive` gets to a part of the way */
export const arriveTime = (part: number, sharp = 7) => -Math.log(1 - clamp(part) * (1 - Math.exp(-sharp))) / sharp;
/** From place to place: slow, very fast, long soft landing */
export const travel = (k: number) => (k < 0.32 ? 0.5 * (k / 0.32) ** 3.2 : 1 - 0.5 * Math.exp((-6.2 * (k - 0.32)) / 0.68) * (1 - ((k - 0.32) / 0.68) ** 6));
/** A small swing around 0 after a landing */
export const settle = (after: number, size = 1, speed = 20, damp = 9) => (after < 0 ? 0 : size * Math.exp(-damp * after) * Math.sin(speed * after));
/** 0 → 1 → 0 */
export const bump = (after: number, length: number) => (after < 0 || after > length ? 0 : Math.sin((Math.PI * after) / length));
export const random = (seed: number) => {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
