import * as THREE from "three";
import { cssFont, type Face, setLine } from "../letters";
import { extrude, trace } from "./trace";

export interface Letter {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>;
  /** Middle of the letter when it stands in its word */
  home: THREE.Vector3;
  half: THREE.Vector3;
  /** Number of the word it is in */
  word: number;
}

/** Pixels for the em when a letter is traced. Letters this large are drawn from their curves, without hinting. */
const EM = 400;
const BASE = 0.45;
const known = new Map<string, THREE.Shape[]>();
const shapesOf = (letter: string, face: Face) => {
  const key = `${face.weight}|${face.family}|${letter}`;
  const shapes = known.get(key) ?? trace(EM * 2.2, EM * 1.7, (c) => {
    c.font = cssFont(face, EM);
    c.textRendering = "geometricPrecision";
    c.fillText(letter, EM * 0.5, EM * (1.7 - BASE));
  });
  known.set(key, shapes);
  return shapes;
};

/** A line of solid letters, standing on y = 0, centred on x = 0. `size` is the em. Any font the page has loaded works. */
export const word = (face: Face, text: string, size: number, depth: number, material: THREE.MeshPhysicalMaterial): Letter[] => {
  const { glyphs, width } = setLine(text, face);
  return glyphs.flatMap(({ text: letter, x, word: owner }) => {
    const shapes = letter.trim() ? shapesOf(letter, face) : [];
    if (!shapes.length) return [];
    const scale = size / EM;
    const geometry = extrude(shapes, { depth: depth / scale, bevel: EM * 0.014, grow: EM * 0.01 });
    geometry.scale(scale, scale, scale);
    geometry.computeBoundingBox();
    const box = geometry.boundingBox as THREE.Box3;
    const middle = box.getCenter(new THREE.Vector3());
    geometry.translate(-middle.x, -middle.y, 0);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const home = new THREE.Vector3(x * size - 0.5 * size + middle.x - (width * size) / 2, middle.y - BASE * size, 0);
    return [{ mesh, home, half: box.getSize(new THREE.Vector3()).multiplyScalar(0.5), word: owner }];
  });
};
