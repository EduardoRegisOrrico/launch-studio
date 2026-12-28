import * as THREE from "three";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { card, picture } from "./card";
import { extrude, trace } from "./trace";

export const glossy = (color: THREE.ColorRepresentation) =>
  new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.07, specularIntensity: 0.7 });

export interface Solid {
  /** Its feet are at the origin, its middle is on x = 0 and z = 0 */
  group: THREE.Group;
  width: number;
  height: number;
  depth: number;
  materials: THREE.MeshPhysicalMaterial[];
}

export interface LogoOptions {
  height?: number;
  /** Thickness, as a part of the height */
  thick?: number;
  /** For parts whose color the file doesn't say, such as `currentColor` */
  color: string;
  /** Paints every part in `color` */
  oneColor?: boolean;
}

const flipped = (points: THREE.Vector2[]) => points.map(({ x, y }) => new THREE.Vector2(x, -y));

/** A line of the drawing becomes a bar with round ends. */
const bars = (points: THREE.Vector2[], width: number, depth: number) => {
  const parts: THREE.BufferGeometry[] = [];
  points.forEach((p, i) => {
    const joint = new THREE.CylinderGeometry(width / 2, width / 2, depth, 28).toNonIndexed();
    joint.rotateX(Math.PI / 2).translate(p.x, -p.y, 0);
    parts.push(joint);
    const next = points[i + 1];
    if (!next || next.distanceTo(p) < 1e-6) return;
    const piece = new THREE.BoxGeometry(next.distanceTo(p), width, depth).toNonIndexed();
    piece.rotateZ(-Math.atan2(next.y - p.y, next.x - p.x)).translate((p.x + next.x) / 2, -(p.y + next.y) / 2, 0);
    parts.push(piece);
  });
  return parts;
};

const colorOf = (value: string, fallback: string) => (value !== "currentColor" && CSS.supports("color", value) ? value : fallback);

/**
 * A logo that is only a picture, or has gradients or text in it: the picture is on the front, and its outline makes the
 * body. If it has no transparent parts it stands as a plate.
 */
const pressed = async (url: string, height: number, thick: number): Promise<Solid> => {
  const image = await new THREE.ImageLoader().loadAsync(url);
  const ratio = image.naturalWidth / image.naturalHeight || 1;
  const [w, h] = ratio > 1 ? [900, Math.round(900 / ratio)] : [Math.round(900 * ratio), 900];
  // The pixels of a small picture are large steps here. A little blur makes a curve of them again.
  const steps = /\.svg(\?|$)/i.test(url) ? 0 : Math.max(0.6, (0.6 * w) / image.naturalWidth);
  const outline = (c: CanvasRenderingContext2D) => {
    if (steps) c.filter = `blur(${steps}px)`;
    c.drawImage(image, 0, 0, w, h);
  };
  const shapes = trace(w, h, outline, 0.15);
  const whole = new THREE.Box2().setFromPoints(shapes.flatMap((shape) => shape.getPoints(1)));
  const size = whole.isEmpty() ? new THREE.Vector2(w, h) : whole.getSize(new THREE.Vector2());
  // The color of the sides is the average of the picture. It also lies under the picture, so no edge is see-through.
  const small = document.createElement("canvas");
  small.width = small.height = 1;
  const dot = small.getContext("2d") as CanvasRenderingContext2D;
  dot.imageSmoothingQuality = "high";
  dot.drawImage(image, 0, 0, 1, 1);
  const [r, g, b] = dot.getImageData(0, 0, 1, 1).data;
  const side = `rgb(${r}, ${g}, ${b})`;
  const map = picture(w * 2, h * 2, (c, W, H) => {
    c.fillStyle = side;
    c.fillRect(0, 0, W, H);
    c.drawImage(image, 0, 0, W, H);
  });
  const filled = shapes.length === 0 || Math.abs(size.x * size.y - shapes.reduce((sum, shape) => sum + Math.abs(THREE.ShapeUtils.area(shape.getPoints(1))), 0)) < 0.01 * size.x * size.y;
  if (filled) {
    const mesh = card(height * ratio, height, map, { radius: Math.min(height * ratio, height) * 0.12, depth: height * thick * 0.5, side, gloss: 1 });
    mesh.position.y = height / 2;
    return { group: new THREE.Group().add(mesh), width: height * ratio, height, depth: height * thick * 0.5, materials: mesh.material };
  }
  const scale = height / size.y;
  const depth = size.y * thick;
  const geometry = extrude(shapes, { depth, bevel: Math.min(depth * 0.18, size.y * 0.018) });
  const { position, uv } = geometry.attributes as { position: THREE.BufferAttribute; uv: THREE.BufferAttribute };
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / w, position.getY(i) / h);
  geometry.translate(-(whole.min.x + size.x / 2), -whole.min.y, 0).scale(scale, scale, scale);
  const front = glossy("#ffffff");
  front.map = map;
  const materials = [front, glossy(side)];
  const mesh = new THREE.Mesh(geometry, materials);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return { group: new THREE.Group().add(mesh), width: size.x * scale, height, depth: depth * scale, materials };
};

/**
 * The logo of a brand as a solid thing: every filled shape is a slab with round edges, every line is a bar. Colors come
 * from the file. What is painted later stands out a little further, so a sign on a badge stays a sign on a badge.
 */
export const solidLogo = async (url: string, { height = 2, thick = 0.2, color, oneColor = false }: LogoOptions): Promise<Solid> => {
  const text = /\.svg(\?|$)/i.test(url) ? await (await fetch(url)).text() : "";
  const svg = text ? new DOMParser().parseFromString(text, "image/svg+xml") : null;
  // What a slab of one color can't show is taken from the picture instead.
  const paths = svg && !svg.querySelector("image, text, linearGradient, radialGradient, filter, mask, clipPath, use") ? new SVGLoader().parse(text).paths : [];
  const parts = paths.flatMap((path) => {
    const style = (path.userData as { style: { fill?: string; stroke?: string; strokeWidth: number; opacity: number; fillOpacity: number } }).style;
    const found: { color: string; shapes?: THREE.Shape[]; lines?: THREE.Vector2[][]; width: number; box: THREE.Box2 }[] = [];
    if (style.fill && style.fill !== "none" && style.opacity * style.fillOpacity > 0.05) {
      const shapes = SVGLoader.createShapes(path).map((shape) => {
        const { shape: edge, holes } = shape.extractPoints(24);
        const out = new THREE.Shape(flipped(edge));
        out.holes = holes.map((hole) => new THREE.Path(flipped(hole)));
        return out;
      });
      if (shapes.length) found.push({ color: colorOf(style.fill, color), shapes, width: 0, box: new THREE.Box2().setFromPoints(shapes.flatMap((shape) => shape.getPoints(1))) });
    }
    if (style.stroke && style.stroke !== "none" && style.strokeWidth > 0) {
      const lines = path.subPaths.map((sub) => sub.getPoints(24));
      if (lines.length) found.push({ color: colorOf(style.stroke, color), lines, width: style.strokeWidth, box: new THREE.Box2().setFromPoints(flipped(lines.flat())).expandByScalar(style.strokeWidth / 2) });
    }
    return found;
  });
  if (!parts.length) return pressed(url, height, thick);

  const whole = parts.reduce((box, part) => box.union(part.box), new THREE.Box2());
  const size = whole.getSize(new THREE.Vector2());
  const middle = whole.getCenter(new THREE.Vector2());
  const depth = size.y * thick;
  const bevel = Math.min(depth * 0.18, size.y * 0.018);
  const materials = new Map<string, THREE.MeshPhysicalMaterial>();
  const inner = new THREE.Group();
  const levels: number[] = [];
  parts.forEach((part, i) => {
    const under = parts.slice(0, i).map((other, j) => (other.color !== part.color && other.box.intersectsBox(part.box) ? (levels[j] as number) + 1 : 0));
    const level = Math.max(0, ...under);
    levels.push(level);
    const own = depth * (1 + 0.14 * level);
    const geometry = part.shapes
      ? extrude(part.shapes, { depth: own, bevel })
      : mergeGeometries((part.lines as THREE.Vector2[][]).flatMap((points) => bars(points, part.width, own)));
    const paint = oneColor ? color : part.color;
    const material = materials.get(paint) ?? glossy(paint);
    materials.set(paint, material);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    inner.add(mesh);
  });
  const scale = height / size.y;
  inner.scale.setScalar(scale);
  inner.position.set(-middle.x * scale, -whole.min.y * scale, 0);
  return { group: new THREE.Group().add(inner), width: size.x * scale, height, depth: depth * scale * (1 + 0.14 * Math.max(...levels)), materials: [...materials.values()] };
};
