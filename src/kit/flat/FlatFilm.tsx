import { useCallback, useEffect, useRef, useState } from "react";
import { cancelRender, continueRender, delayRender, getRemotionEnvironment, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { useFontsReady } from "../fontsReady";
import { type Screen, straight, useScreens } from "../screens";
import { Blur } from "./blur";
import type { C } from "./draw";

/** What the drawing knows besides the time */
export interface Page {
  width: number;
  height: number;
  vertical: boolean;
  /** Pictures by the name they were given, ready to draw */
  images: Record<string, HTMLImageElement>;
  /** Screens by name, as they are at this frame. Draw them with `drawImage` */
  screens: Record<string, HTMLCanvasElement>;
}

export interface FlatFilmProps {
  /**
   * Draws one moment on an empty page, from nothing but the time in seconds. It must fill the whole page, and remember
   * nothing: frames are drawn in any order, each one many times.
   */
  draw: (c: C, t: number, page: Page) => void;
  /** Every font it writes with, like in CSS: "700 40px Inter" */
  fonts: string[];
  /** Pictures inside /public, by name. For logos, which are drawn at any size */
  images?: Record<string, string>;
  /** Recordings, screenshots and drawn screens, by name. Define the list outside of the component */
  screens?: Record<string, Screen>;
  /** Drawings for one frame. 4 is a sketch, 32 is finished. The preview never uses more than 5 */
  quality?: number;
}

const NO_IMAGES: Record<string, string> = {};
const NO_SCREENS: Record<string, Screen> = {};

const useImages = (images: Record<string, string>) => {
  const [handle] = useState(() => delayRender("Pictures of the flat film"));
  const [loaded, setLoaded] = useState<Record<string, HTMLImageElement> | null>(null);
  const list = JSON.stringify(images);
  useEffect(() => {
    let alive = true;
    Promise.all(
      Object.entries(JSON.parse(list) as Record<string, string>).map(async ([name, file]) => {
        const image = new Image();
        image.src = staticFile(file);
        await image.decode().catch(() => {
          throw new Error(`public/${file} is not a picture the browser can show.`);
        });
        return [name, image] as const;
      }),
    )
      .then((all) => {
        if (alive) setLoaded(Object.fromEntries(all));
        continueRender(handle);
      })
      .catch(cancelRender);
    return () => {
      alive = false;
    };
  }, [handle, list]);
  return loaded;
};

/** Everything flat: type, shapes, pictures and lines on one page, with real motion blur. Sound goes next to it. */
export const FlatFilm: React.FC<FlatFilmProps> = ({ draw, fonts, images = NO_IMAGES, screens = NO_SCREENS, quality = 32 }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const ready = useFontsReady(fonts);
  const pictures = useImages(images);
  const canvas = useRef<HTMLCanvasElement>(null);
  const blur = useRef<Blur | null>(null);

  const paint = useCallback(
    (shown: Record<string, HTMLCanvasElement>) => {
      if (!canvas.current || !pictures) return;
      blur.current ??= new Blur(canvas.current, width, height);
      const page = { width, height, vertical: height > width, images: pictures, screens: shown };
      const count = getRemotionEnvironment().isRendering ? quality : Math.min(quality, 5);
      // The shutter is open for half of the frame, like a film camera.
      blur.current.render(count, (c, moment) => draw(c, (frame + 0.25 + moment * 0.5) / fps, page));
    },
    [draw, fps, frame, height, pictures, quality, width],
  );
  const { players } = useScreens(screens, straight, ready && pictures !== null, paint);
  useEffect(
    () => () => {
      blur.current?.dispose();
      blur.current = null;
    },
    [height, width],
  );
  return (
    <>
      {players}
      <canvas key={`${width}x${height}`} ref={canvas} width={width} height={height} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
    </>
  );
};
