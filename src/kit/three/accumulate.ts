import * as THREE from "three";

/**
 * Renders one frame as the average of many. Each pass has its own moment inside the shutter, its own point on the
 * lens, its own point on the softbox and its own piece of sky. The average has real motion blur, depth of field,
 * soft shadows, contact shadows and clean edges.
 */
export interface Pass {
  /** Position inside the shutter, -0.5 to 0.5 */
  time: number;
  pixel: [number, number];
  lens: [number, number];
  key: [number, number];
  sky: [number, number];
}

const mulberry = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Latin hypercube: every dimension is spread evenly, and the same for every frame, so nothing flickers. */
export const passes = (count: number): Pass[] => {
  const random = mulberry(20261227);
  const spread = () => {
    const list = Array.from({ length: count }, (_, i) => (i + random()) / count);
    for (let i = count - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j] as number, list[i] as number];
    }
    return list;
  };
  const d = Array.from({ length: 9 }, spread) as number[][];
  const v = (dim: number, i: number) => (d[dim] as number[])[i] as number;
  const disc = (a: number, b: number): [number, number] => {
    const r = Math.sqrt(a);
    return [r * Math.cos(2 * Math.PI * b), r * Math.sin(2 * Math.PI * b)];
  };
  return Array.from({ length: count }, (_, i) => ({
    time: v(0, i) - 0.5,
    pixel: [v(1, i) - 0.5, v(2, i) - 0.5],
    lens: disc(v(3, i), v(4, i)),
    key: [2 * v(5, i) - 1, 2 * v(6, i) - 1],
    sky: [v(7, i), v(8, i)],
  }));
};

const QUAD_VERTEX = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";

export class Accumulator {
  readonly renderer: THREE.WebGLRenderer;
  private readonly one: THREE.WebGLRenderTarget;
  private readonly sum: THREE.WebGLRenderTarget;
  private readonly quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly add: THREE.ShaderMaterial;
  private readonly finish: THREE.ShaderMaterial;
  private readonly stage = new THREE.Scene();

  constructor(canvas: HTMLCanvasElement, readonly width: number, readonly height: number) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(width, height, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.autoClear = false;
    const target = (type: THREE.TextureDataType, depthBuffer: boolean) =>
      new THREE.WebGLRenderTarget(width, height, { type, depthBuffer, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.one = target(THREE.HalfFloatType, true);
    this.sum = target(THREE.FloatType, false);
    this.add = new THREE.ShaderMaterial({
      uniforms: { map: { value: this.one.texture }, weight: { value: 1 } },
      vertexShader: QUAD_VERTEX,
      // A single very bright pixel in one pass would leave a dot in the average.
      fragmentShader: "uniform sampler2D map; uniform float weight; varying vec2 vUv; void main() { gl_FragColor = vec4(min(texture2D(map, vUv).rgb, vec3(6.0)) * weight, 1.0); }",
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      depthTest: false,
      depthWrite: false,
    });
    this.finish = new THREE.ShaderMaterial({
      uniforms: { map: { value: this.sum.texture }, exposure: { value: 1 }, vignette: { value: 0 } },
      vertexShader: QUAD_VERTEX,
      fragmentShader: /* glsl */ `
        uniform sampler2D map; uniform float exposure; uniform float vignette; varying vec2 vUv;
        // Khronos PBR Neutral: keeps a brand color the color it is, and only bends the highlights.
        vec3 neutral(vec3 c) {
          float start = 0.76; float x = min(c.r, min(c.g, c.b));
          c -= x < 0.08 ? x - 6.25 * x * x : 0.04;
          float peak = max(c.r, max(c.g, c.b)); if (peak < start) return c;
          float d = 1.0 - start; float np = 1.0 - d * d / (peak + d - start); c *= np / peak;
          return mix(c, vec3(np), 1.0 - 1.0 / (0.15 * (peak - np) + 1.0));
        }
        float hash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
        void main() {
          vec2 q = vUv - 0.5;
          vec3 c = texture2D(map, vUv).rgb * exposure * (1.0 - vignette * dot(q, q) * 2.0);
          c = clamp(neutral(c), 0.0, 1.0);
          c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
          gl_FragColor = vec4(c + (hash(gl_FragCoord.xy) + hash(gl_FragCoord.yx + 47.0) - 1.0) * 2.0 / 255.0, 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.add);
    this.quad.frustumCulled = false;
    this.stage.add(this.quad);
  }

  /** `draw` puts everything in place for one pass and says what to render. */
  render(list: Pass[], draw: (pass: Pass) => { scene: THREE.Scene; camera: THREE.PerspectiveCamera }, look: { exposure: number; vignette: number }) {
    const { renderer } = this;
    renderer.setRenderTarget(this.sum);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    this.add.uniforms.weight!.value = 1 / list.length;
    for (const pass of list) {
      const { scene, camera } = draw(pass);
      camera.setViewOffset(this.width, this.height, pass.pixel[0], pass.pixel[1], this.width, this.height);
      renderer.setRenderTarget(this.one);
      renderer.clear();
      renderer.render(scene, camera);
      this.quad.material = this.add;
      renderer.setRenderTarget(this.sum);
      renderer.render(this.stage, this.flat);
    }
    this.finish.uniforms.exposure!.value = look.exposure;
    this.finish.uniforms.vignette!.value = look.vignette;
    this.quad.material = this.finish;
    renderer.setRenderTarget(null);
    renderer.render(this.stage, this.flat);
    renderer.getContext().finish();
  }
}
