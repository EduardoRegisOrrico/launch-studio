import * as THREE from "three";
import type { Pass } from "./accumulate";

/**
 * Light the way a product photographer does: the surface gets its brightness from one softbox and the sky, both with
 * shadows, and its shine from a reflection of the room. So the direct lights must not shine, and the room must not
 * brighten. Three.js does both by default; these three lines take it out.
 */
const patch = (chunk: "lights_physical_pars_fragment" | "lights_fragment_maps", from: string) => {
  if (!THREE.ShaderChunk[chunk].includes(from)) throw new Error(`three.js changed: "${from}" is not in ${chunk}`);
  THREE.ShaderChunk[chunk] = THREE.ShaderChunk[chunk].replace(from, "");
};
let patched = false;
export const patchLight = () => {
  if (patched) return;
  patched = true;
  patch("lights_physical_pars_fragment", "clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );");
  patch("lights_physical_pars_fragment", "reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );");
  patch("lights_fragment_maps", "iblIrradiance += getIBLIrradiance( geometryNormal );");
};

export interface Panel {
  at: [number, number, number];
  size: [number, number];
  light: number;
  color?: string;
}

/** The room that shiny things reflect: a base color and bright panels, all facing the middle. */
export const room = (renderer: THREE.WebGLRenderer, base: string, floor: string, panels: Panel[]) => {
  const scene = new THREE.Scene();
  const shell = new THREE.Mesh(
    new THREE.SphereGeometry(30, 48, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: { up: { value: new THREE.Color(base) }, down: { value: new THREE.Color(floor) } },
      vertexShader: "varying vec3 p; void main() { p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform vec3 up; uniform vec3 down; varying vec3 p; void main() { gl_FragColor = vec4(mix(down, up, smoothstep(-0.25, 0.2, p.y)), 1.0); }",
    }),
  );
  scene.add(shell);
  for (const { at, size, light, color } of panels) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(...size), new THREE.MeshBasicMaterial({ color: new THREE.Color(color ?? "#ffffff").multiplyScalar(light), side: THREE.DoubleSide }));
    mesh.position.set(...at);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
  }
  const maker = new THREE.PMREMGenerator(renderer);
  const { texture } = maker.fromScene(scene, 0.012);
  maker.dispose();
  return texture;
};

export interface Lights {
  key: { from: THREE.Vector3; to: THREE.Vector3; radius: number; power: number; color?: string };
  sky: { power: number; color?: string };
  /** Light that comes back from the floor */
  bounce: { power: number; color: string };
  /** Half the width of the area that has shadows */
  reach: number;
}

export class Rig {
  readonly key = new THREE.DirectionalLight();
  readonly sky = new THREE.DirectionalLight();
  readonly bounce = new THREE.HemisphereLight("#000000", "#ffffff", 0);

  constructor(scene: THREE.Scene, mapSize = 2048) {
    for (const light of [this.key, this.sky]) {
      light.castShadow = true;
      light.shadow.mapSize.set(mapSize, mapSize);
      light.shadow.bias = -0.0006;
      light.shadow.normalBias = 0.012;
      light.shadow.radius = 3.5;
      light.shadow.camera.near = 1;
      light.shadow.camera.far = 80;
      scene.add(light, light.target);
    }
    scene.add(this.bounce);
  }

  set({ key, sky, bounce, reach }: Lights, pass: Pass) {
    const direction = key.from.clone().sub(key.to);
    const distance = direction.length();
    const side = new THREE.Vector3(0, 1, 0).cross(direction).normalize();
    const up = direction.clone().cross(side).normalize();
    this.key.position.copy(key.from).addScaledVector(side, pass.key[0] * key.radius).addScaledVector(up, pass.key[1] * key.radius);
    this.key.target.position.copy(key.to);
    this.key.intensity = key.power * Math.PI;
    this.key.color.set(key.color ?? "#ffffff");
    const height = 0.06 + 0.94 * pass.sky[0];
    const flat = Math.sqrt(1 - height * height);
    const turn = 2 * Math.PI * pass.sky[1];
    this.sky.target.position.copy(key.to);
    this.sky.position.copy(key.to).add(new THREE.Vector3(flat * Math.cos(turn), height, flat * Math.sin(turn)).multiplyScalar(Math.max(distance, 24)));
    this.sky.intensity = sky.power * 2 * Math.PI;
    this.sky.color.set(sky.color ?? "#ffffff");
    this.bounce.intensity = bounce.power * Math.PI;
    this.bounce.groundColor.set(bounce.color);
    for (const { shadow, target } of [this.key, this.sky]) {
      const c = shadow.camera;
      if (c.right !== reach) {
        c.left = c.bottom = -reach;
        c.right = c.top = reach;
        c.updateProjectionMatrix();
      }
      target.updateMatrixWorld();
    }
  }
}

/** Points a camera, and moves it over its own lens while the focus stays where it is. */
export const aim = (camera: THREE.PerspectiveCamera, from: THREE.Vector3, to: THREE.Vector3, pass: Pass, lens: { size: number; focus: number }, up: [number, number, number] = [0, 1, 0]) => {
  camera.position.copy(from);
  camera.up.set(...up);
  camera.lookAt(to);
  camera.updateMatrixWorld();
  if (lens.size > 0) {
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    const ahead = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 2).negate();
    const focus = from.clone().addScaledVector(ahead, lens.focus);
    camera.position.addScaledVector(right, pass.lens[0] * lens.size).addScaledVector(up, pass.lens[1] * lens.size);
    camera.lookAt(focus);
    camera.updateMatrixWorld();
  }
};

/** A floor that curves up into a wall, without a corner. */
export const cove = (color: string, wallAt = -26, bend = 20) => {
  const profile: [number, number][] = [[40, 0]];
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * (Math.PI / 2);
    profile.push([wallAt + bend - bend * Math.sin(a), bend - bend * Math.cos(a)]);
  }
  profile.push([wallAt, 40]);
  const wide = 60;
  const positions: number[] = [];
  const index: number[] = [];
  profile.forEach(([z, y], i) => {
    positions.push(-wide, y, z, wide, y, z);
    if (i > 0) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 1, envMapIntensity: 0, side: THREE.DoubleSide }));
  mesh.receiveShadow = true;
  return mesh;
};
