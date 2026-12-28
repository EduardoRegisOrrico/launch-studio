import * as THREE from "three";
import { useCallback, useEffect, useRef, useState } from "react";
import { cancelRender, getRemotionEnvironment, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { useFontsReady } from "../fontsReady";
import { type Screen, straight, useScreens } from "../screens";
import { Accumulator, type Pass, passes } from "./accumulate";
import { patchLight } from "./light";

export interface Shot {
  /** Seconds of the film. A shot starts where the one before it ends */
  from: number;
  to: number;
  /** Puts everything where it is at `t`, from nothing but the time, and says what to render */
  draw: (t: number, pass: Pass) => { scene: THREE.Scene; camera: THREE.PerspectiveCamera };
  look?: (t: number) => { exposure?: number; vignette?: number };
}

/** What a shot is made with */
export interface Kit {
  renderer: THREE.WebGLRenderer;
  width: number;
  height: number;
  aspect: number;
  vertical: boolean;
  /** A picture inside /public */
  texture: (file: string) => Promise<THREE.Texture>;
  /** The screen with this name, as it is at the moment */
  screen: (name: string) => THREE.Texture;
}

export interface ThreeFilmProps {
  /** Builds the shots once. Use the same function on every render: define it outside of the component */
  build: (kit: Kit) => Promise<Shot[]> | Shot[];
  /** Every font of its solid type, like in CSS: "700 40px Inter" */
  fonts?: string[];
  /** Recordings, screenshots and drawn screens, by name. Define the list outside of the component */
  screens?: Record<string, Screen>;
  /** Pictures for one frame. 6 is a sketch, 48 is finished. The preview never uses more than 6 */
  quality?: number;
  /** Second of the film to show at a frame, for films that run backwards or stop. Define it outside of the component */
  clock?: (frame: number, fps: number) => number;
}

const NO_FONTS: string[] = [];
const NO_SCREENS: Record<string, Screen> = {};

/** Everything solid: one canvas, one shot at a time, each frame an average of many pictures. Type and sound go on top. */
export const ThreeFilm: React.FC<ThreeFilmProps> = ({ build, fonts = NO_FONTS, screens = NO_SCREENS, quality = 48, clock = straight }) => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const canvas = useRef<HTMLCanvasElement>(null);
  const film = useRef<{ accumulator: Accumulator; shots: Shot[]; textures: Map<string, THREE.CanvasTexture> } | null>(null);
  const [ready, setReady] = useState(false);
  const lettersReady = useFontsReady(fonts);

  const paint = useCallback(() => {
    if (!film.current) return;
    const { accumulator, shots, textures } = film.current;
    for (const texture of textures.values()) texture.needsUpdate = true;
    const time = (f: number) => clock(f, fps);
    const at = (f: number) => shots.find((shot) => time(f) < shot.to) ?? (shots.at(-1) as Shot);
    const now = at(frame);
    const forwards = Math.abs(time(frame + 1) - time(frame) - 1 / fps) < 1e-6;
    accumulator.render(
      passes(getRemotionEnvironment().isRendering ? quality : Math.min(quality, 6)),
      (pass) => {
        // Half of the frame's time, like a film camera. A cut stays a cut, unless the film is being wound.
        const f = frame + 0.25 + pass.time * 0.5;
        const shot = forwards ? now : at(f);
        return shot.draw(Math.min(shot.to - 1e-4, Math.max(shot.from, time(f))), pass);
      },
      { exposure: 1, vignette: 0.2, ...now.look?.(time(frame)) },
    );
  }, [clock, fps, frame, quality]);
  const { pages, players } = useScreens(screens, clock, ready, paint);

  useEffect(() => {
    if (!lettersReady) return;
    let alive = true;
    (async () => {
      patchLight();
      if (!canvas.current) return;
      const accumulator = new Accumulator(canvas.current, width, height);
      const loader = new THREE.TextureLoader();
      const textures = new Map<string, THREE.CanvasTexture>();
      const shots = await build({
        renderer: accumulator.renderer,
        width,
        height,
        aspect: width / height,
        vertical: height > width,
        texture: async (file) => {
          const texture = await loader.loadAsync(staticFile(file));
          texture.colorSpace = THREE.SRGBColorSpace;
          texture.anisotropy = 16;
          return texture;
        },
        screen: (name) => {
          const page = pages.find((one) => one.name === name);
          if (!page) throw new Error(`There is no screen called "${name}".`);
          const texture = textures.get(name) ?? new THREE.CanvasTexture(page.canvas);
          texture.colorSpace = THREE.SRGBColorSpace;
          texture.anisotropy = 16;
          textures.set(name, texture);
          return texture;
        },
      });
      if (!alive) return accumulator.renderer.dispose();
      film.current = { accumulator, shots: [...shots].sort((a, b) => a.from - b.from), textures };
      setReady(true);
    })().catch(cancelRender);
    return () => {
      alive = false;
      film.current?.accumulator.renderer.dispose();
      film.current = null;
      setReady(false);
    };
  }, [build, height, lettersReady, pages, width]);

  return (
    <>
      {players}
      <canvas ref={canvas} width={width} height={height} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
    </>
  );
};

/** How far a camera has to be from something of this size to see all of it, in any format. */
export const distanceFor = (camera: THREE.PerspectiveCamera, width: number, height: number) => Math.max(height, width / camera.aspect) / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
