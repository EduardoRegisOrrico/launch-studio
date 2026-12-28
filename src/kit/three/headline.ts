import * as THREE from "three";
import { type Face, setLine } from "../letters";
import { ramp, settle } from "../moves";
import { type Letter, word } from "./type";

/** Lines of solid type, standing on y = 0. Their words fly in from the camera and land one after the other. */
export class Headline {
  readonly group = new THREE.Group();
  readonly letters: (Letter & { middle: number })[];
  readonly words: number;
  readonly width: number;
  readonly height: number;

  constructor(face: Face, text: string | string[], size: number, material: THREE.MeshPhysicalMaterial, { depth = size * 0.24, leading = 1.06 } = {}) {
    const lines = [text].flat();
    let before = 0;
    this.letters = lines.flatMap((line, row) => {
      const letters = word(face, line, size, depth, material);
      const up = (lines.length - 1 - row) * size * leading;
      const middles = line.split(" ").map((_, w) => {
        const own = letters.filter((letter) => letter.word === w);
        return own.length ? ((own[0] as Letter).home.x + (own.at(-1) as Letter).home.x) / 2 : 0;
      });
      const placed = letters.map((letter) => ({ ...letter, home: letter.home.clone().setY(letter.home.y + up), middle: middles[letter.word] as number, word: letter.word + before }));
      before += middles.length;
      return placed;
    });
    this.words = before;
    this.width = Math.max(...lines.map((line) => setLine(line, face).width * size));
    this.height = (lines.length - 1) * size * leading + size * 0.72;
    this.letters.forEach(({ mesh }) => this.group.add(mesh));
  }

  /** `lands` says when each word lands. `far` is how much larger it starts. */
  place(t: number, lands: (word: number) => number, far = 1.1, length = 0.17) {
    this.letters.forEach(({ mesh, home, word: w, middle }, i) => {
      const at = lands(w);
      const k = ramp(t, at - length, at);
      mesh.visible = k > 0;
      const away = 1 - k ** 2.4;
      const swing = settle(t - at, 0.06, 19, 9);
      const scale = 1 + far * away + swing;
      mesh.position.set(middle + (home.x - middle) * scale, home.y - 0.3 * away + Math.max(0, settle(t - at - 0.02 * (i % 4), 0.05, 16, 9)), away * 1.2);
      mesh.scale.setScalar(scale);
      mesh.rotation.set(0, 0, 0);
    });
  }
}
