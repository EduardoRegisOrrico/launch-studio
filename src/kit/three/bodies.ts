import * as THREE from "three";
import { clamp, mix } from "../moves";

/** A camera that is hit. Dies out in a third of a second. */
export const shake = (t: number, hits: [number, number][]) => {
  const out = new THREE.Vector3();
  for (const [at, power] of hits) {
    const after = t - at;
    if (after < 0 || after > 0.7) continue;
    const k = power * Math.exp(-9 * after);
    out.x += k * Math.sin(after * 71 + at);
    out.y += k * Math.sin(after * 83 + 1.3 + at);
  }
  return out;
};

export interface Body {
  /** Half of its size on each axis */
  half: THREE.Vector3;
  from: THREE.Vector3;
  turn: THREE.Quaternion;
  /** Where it lies in the end */
  rest: THREE.Vector3;
  restTurn: THREE.Quaternion;
  /** First speed upwards */
  up: number;
  spins: number;
  gravity?: number;
}

const tall = (half: THREE.Vector3, q: THREE.Quaternion) => {
  const m = new THREE.Matrix4().makeRotationFromQuaternion(q).elements;
  return Math.abs(m[1] as number) * half.x + Math.abs(m[5] as number) * half.y + Math.abs(m[9] as number) * half.z;
};

/**
 * A thrown object that bounces and comes to lie at `rest`. Not a simulation: every moment is computed on its own, so
 * a frame can look at any time, in any order. The height is measured under its lowest corner, so it never sinks in.
 */
export const toss = (body: Body, after: number, position: THREE.Vector3, turn: THREE.Quaternion) => {
  const g = body.gravity ?? 17;
  const start = body.from.y - tall(body.half, body.turn);
  const first = (body.up + Math.sqrt(body.up ** 2 + 2 * g * Math.max(0, start))) / g;
  const flights = [{ v: body.up, length: first, y: start, way: 1 }];
  let v = Math.sqrt(body.up ** 2 + 2 * g * Math.max(0, start));
  let way = 1;
  for (let i = 0; i < 4; i++) {
    v *= 0.36;
    way *= 0.55;
    flights.push({ v, length: (2 * v) / g, y: 0, way });
  }
  const total = flights.reduce((sum, f) => sum + f.length * f.way, 0);
  let gone = 0;
  let left = Math.max(0, after);
  let y = 0;
  for (const f of flights) {
    const s = Math.min(left, f.length);
    gone += s * f.way;
    y = Math.max(0, f.y + f.v * s - (g / 2) * s * s);
    left -= s;
    if (left <= 0) break;
    y = 0;
  }
  const k = clamp(gone / total);
  const back = body.restTurn.clone().invert().multiply(body.turn);
  if (back.w < 0) back.set(-back.x, -back.y, -back.z, -back.w);
  const angle = 2 * Math.acos(clamp(back.w, -1, 1));
  const axis = new THREE.Vector3(back.x, back.y, back.z);
  if (axis.lengthSq() < 1e-8) axis.set(1, 0, 0);
  axis.normalize();
  turn.copy(body.restTurn).multiply(new THREE.Quaternion().setFromAxisAngle(axis, (angle + 2 * Math.PI * body.spins) * (1 - k)));
  position.set(mix(body.from.x, body.rest.x, k), y + tall(body.half, turn), mix(body.from.z, body.rest.z, k));
  return first;
};
