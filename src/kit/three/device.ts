import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { outline } from "./card";

/**
 * A lit screen. It shows the colors of the picture as they are: the film's tone curve is undone here first, because
 * a brand's blue has to stay that blue. Light and shadow of the scene don't touch it.
 */
const lit = (map: THREE.Texture) =>
  new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, light: { value: 1 } },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: /* glsl */ `
      uniform sampler2D map; uniform float light; varying vec2 vUv;
      void main() {
        vec3 want = texture2D(map, vUv).rgb * light;
        float np = min(max(want.r, max(want.g, want.b)), 0.97);
        want = min(want, vec3(np));
        if (np > 0.76) {
          float peak = 0.0576 / (1.0 - np) + 0.52;
          float g = 1.0 - 1.0 / (0.15 * (peak - np) + 1.0);
          want = max((want - np * g) / (1.0 - g), 0.0) * peak / np;
        }
        float low = min(want.r, min(want.g, want.b));
        gl_FragColor = vec4(want + (low < 0.04 ? sqrt(low / 6.25) - low : 0.04), 1.0);
      }`,
  });

const flat = (w: number, h: number, radius: number) => {
  const geometry = new THREE.ShapeGeometry(outline(w, h, radius), 16);
  const { position, uv } = geometry.attributes as { position: THREE.BufferAttribute; uv: THREE.BufferAttribute };
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / w + 0.5, position.getY(i) / h + 0.5);
  return geometry;
};

export interface Device {
  /** Its feet are at the origin. The screen looks along z */
  group: THREE.Group;
  width: number;
  height: number;
  screen: THREE.Mesh<THREE.ShapeGeometry, THREE.ShaderMaterial>;
  /** Laptop: 0 is closed, 1 is open for work */
  open: (k: number) => void;
}

const shell = (color: string) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.38, metalness: 0.35, clearcoat: 0.4, clearcoatRoughness: 0.3 });
const black = () => new THREE.MeshPhysicalMaterial({ color: "#060607", roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.6 });
const solid = <T extends THREE.Mesh>(mesh: T) => {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
};

/**
 * Something with a screen, without the marks of any maker. `map` fills the screen: a phone takes 9:19.5, a laptop 16:10,
 * a window any shape (`ratio`).
 */
export const device = (kind: "phone" | "laptop" | "window", map: THREE.Texture, { height = 2, color = "#d9d9dc", ratio = 16 / 10 } = {}): Device => {
  const group = new THREE.Group();
  const show = (w: number, h: number, radius: number) => new THREE.Mesh(flat(w, h, radius), lit(map)) as Device["screen"];

  if (kind === "phone") {
    const width = height * 0.485;
    const [rim, depth] = [height * 0.021, height * 0.05];
    const body = solid(new THREE.Mesh(new RoundedBoxGeometry(width, height, depth, 8, depth * 0.48), shell(color)));
    // The corners of a phone are much rounder than its edges, so the body is an extruded outline.
    body.geometry = new THREE.ExtrudeGeometry(outline(width - depth * 0.5, height - depth * 0.5, width * 0.15), { depth: depth * 0.5, bevelThickness: depth * 0.25, bevelSize: depth * 0.25, bevelSegments: 8, curveSegments: 24 }).translate(0, 0, -depth * 0.25) as unknown as typeof body.geometry;
    const glass = new THREE.Mesh(flat(width - rim * 0.7, height - rim * 0.7, width * 0.165), black());
    glass.position.z = depth / 2 + 0.001;
    const screen = show(width - rim * 2, height - rim * 2, width * 0.145);
    screen.position.z = depth / 2 + 0.003;
    group.add(body, glass, screen);
    for (const mesh of [body, glass, screen]) mesh.position.y = height / 2;
    return { group, width, height, screen, open: () => undefined };
  }

  if (kind === "window") {
    const width = height * ratio;
    const depth = height * 0.03;
    const body = solid(new THREE.Mesh(new RoundedBoxGeometry(width, height, depth, 6, depth * 0.45), shell(color)));
    const screen = show(width - depth * 0.7, height - depth * 0.7, height * 0.012);
    screen.position.z = depth / 2 + 0.002;
    group.add(body, screen);
    for (const mesh of [body, screen]) mesh.position.y = height / 2;
    return { group, width, height, screen, open: () => undefined };
  }

  // Laptop. `height` is the lid.
  const width = height * 1.52;
  const [thick, deep, rim] = [height * 0.045, height * 1.02, height * 0.035];
  const base = solid(new THREE.Mesh(new RoundedBoxGeometry(width, thick, deep, 6, thick * 0.42), shell(color)));
  base.position.set(0, thick / 2, deep / 2);
  const keys = new THREE.Group();
  const [rows, columns] = [5, 14];
  const cap = new RoundedBoxGeometry((width * 0.86) / columns - height * 0.012, height * 0.012, (deep * 0.42) / rows - height * 0.012, 2, height * 0.004);
  const field = new THREE.InstancedMesh(cap, new THREE.MeshPhysicalMaterial({ color: "#1b1b1d", roughness: 0.6 }), rows * columns);
  const place = new THREE.Matrix4();
  for (let i = 0; i < rows * columns; i++) field.setMatrixAt(i, place.makeTranslation((((i % columns) + 0.5) / columns - 0.5) * width * 0.86, thick + height * 0.003, deep * (0.1 + (0.42 * (Math.floor(i / columns) + 0.5)) / rows)));
  field.receiveShadow = true;
  const pad = new THREE.Mesh(flat(width * 0.34, deep * 0.3, height * 0.02), new THREE.MeshPhysicalMaterial({ color, roughness: 0.3, metalness: 0.35 }));
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(0, thick + 0.001, deep * 0.76);
  pad.receiveShadow = true;
  keys.add(field, pad);

  const lid = new THREE.Group();
  const back = solid(new THREE.Mesh(new RoundedBoxGeometry(width, height, thick * 0.6, 6, thick * 0.28), shell(color)));
  const glass = new THREE.Mesh(flat(width - rim * 0.3, height - rim * 0.3, height * 0.03), black());
  glass.position.z = thick * 0.3 + 0.001;
  const screen = show(width - rim * 1.6, height - rim * 1.8, height * 0.012);
  screen.position.z = thick * 0.3 + 0.003;
  for (const mesh of [back, glass, screen]) mesh.position.y = height / 2;
  lid.add(back, glass, screen);
  lid.position.set(0, thick, thick * 0.3);
  group.add(base, keys, lid);
  const open = (k: number) => {
    lid.rotation.x = (1 - k) * (Math.PI / 2) - k * 0.2;
  };
  open(1);
  return { group, width, height: height + thick, screen, open };
};
