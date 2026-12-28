import * as THREE from "three";

export type Draw = (c: CanvasRenderingContext2D, width: number, height: number) => void;

export const outline = (w: number, h: number, r: number) => {
  const s = new THREE.Shape();
  const [x, y] = [-w / 2, -h / 2];
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y).absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r).absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h).absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r).absarc(x + r, y + r, r, Math.PI, 1.5 * Math.PI, false);
  return s;
};

export const picture = (width: number, height: number, draw: Draw) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d") as CanvasRenderingContext2D, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 16;
  return texture;
};

export type Card = THREE.Mesh<THREE.ExtrudeGeometry, [THREE.MeshPhysicalMaterial, THREE.MeshPhysicalMaterial]>;

/** A thin solid card with a picture on it. Its middle is at the origin, the picture looks along z. */
export const card = (w: number, h: number, map: THREE.Texture, { radius = 0.08, depth = 0.05, side = "#e9e0d8", gloss = 0.25 } = {}): Card => {
  const bevel = Math.min(0.012, depth / 3);
  const geometry = new THREE.ExtrudeGeometry(outline(w - 2 * bevel, h - 2 * bevel, radius), { depth: depth - 2 * bevel, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 10 });
  geometry.translate(0, 0, -(depth - 2 * bevel) / 2);
  const { position, uv } = geometry.attributes as { position: THREE.BufferAttribute; uv: THREE.BufferAttribute };
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / w + 0.5, position.getY(i) / h + 0.5);
  const paper = { roughness: 0.55, clearcoat: gloss, clearcoatRoughness: 0.25, specularIntensity: 0.4 };
  const mesh = new THREE.Mesh(geometry, [new THREE.MeshPhysicalMaterial({ map, ...paper }), new THREE.MeshPhysicalMaterial({ color: side, ...paper })]) as unknown as Card;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
};
