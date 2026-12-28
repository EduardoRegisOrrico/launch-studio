import * as THREE from "three";
import { luminance } from "../colors";
import type { Pass } from "./accumulate";
import { cove, type Lights, Rig, room } from "./light";

export interface StudioSet {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  floor: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  /** Change these to light one shot in another way */
  lights: Lights;
  /** Puts the lights in place for one pass, around the point the shot is about */
  light: (pass: Pass, around?: THREE.Vector3) => void;
}

/**
 * An empty photo studio: a floor that bends up into a wall, one large softbox from the left, the sky, and a room of
 * bright panels for shiny things to reflect. A light floor gets a bright room, a dark one a dark room.
 */
export const studioSet = ({ renderer, aspect }: { renderer: THREE.WebGLRenderer; aspect: number }, floorColor: string, { warmth = "#ffe9d8", reach = 11, wall = -26 } = {}): StudioSet => {
  const dark = luminance(floorColor) < 0.18;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, aspect, 0.1, 200);
  scene.environment = dark
    ? room(renderer, "#0d0a09", "#171412", [
        { at: [0, 14, 4], size: [14, 7], light: 4 },
        { at: [-11, 5, 9], size: [3.5, 15], light: 4.6 },
        { at: [14, 4, 4], size: [3, 14], light: 4, color: warmth },
      ])
    : room(renderer, "#b9b1aa", "#d8cfc6", [
        { at: [0, 14, 3], size: [13, 8], light: 3.4 },
        { at: [-12, 5, 11], size: [6, 16], light: 2.6 },
        { at: [15, 4, 4], size: [2.5, 14], light: 2.2 },
        { at: [0, 3, 18], size: [22, 5], light: 0.5 },
      ]);
  const rig = new Rig(scene);
  const floor = cove(floorColor, wall);
  scene.add(floor);
  const lights: Lights = dark
    ? { key: { from: new THREE.Vector3(-6, 14, 12), to: new THREE.Vector3(0, 1.4, 0), radius: 2.6, power: 1.34, color: "#fff4e6" }, sky: { power: 0.36, color: "#dfe6ff" }, bounce: { power: 0.12, color: warmth }, reach }
    : { key: { from: new THREE.Vector3(-7, 13, 11), to: new THREE.Vector3(0, 1.2, 0), radius: 2.6, power: 0.86, color: "#fffaf3" }, sky: { power: 0.56, color: "#f4f6ff" }, bounce: { power: 0.2, color: warmth }, reach };
  const away = lights.key.from.clone().sub(lights.key.to);
  return {
    scene,
    camera,
    floor,
    lights,
    light: (pass, around) => {
      if (around) {
        lights.key.to.copy(around);
        lights.key.from.copy(around).add(away);
      }
      rig.set(lights, pass);
    },
  };
};
