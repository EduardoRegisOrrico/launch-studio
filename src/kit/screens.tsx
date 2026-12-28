import { type ReactNode, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { cancelRender, continueRender, delayRender, Freeze, getRemotionEnvironment, getStaticFiles, OffthreadVideo, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { FONTS } from "./fonts";
import { fontsReady } from "./fontsReady";

interface Size {
  /** Pixels of the picture. For a recording, the size it was recorded in */
  width: number;
  height: number;
}

/** A recording (.mp4, .webm, .mov) or a picture (.png, .jpg, .webp, .svg) inside /public */
export interface FileScreen extends Size {
  src: string;
  /** Second of the film in which it starts. Before that its first picture stands still */
  from?: number;
  /** The part of the recording that plays, in seconds. After it the last picture stands still */
  in?: number;
  out?: number;
  speed?: number;
  /** What it should show. Written on the slate that stands in for the file until it is there */
  what?: string;
}

/** Something drawn, from nothing but the second of the film */
export interface DrawnScreen extends Size {
  draw: (c: CanvasRenderingContext2D, t: number, width: number, height: number) => void;
}

/** What a screen in the film shows */
export type Screen = FileScreen | DrawnScreen;

const isRecording = (src: string) => /\.(mp4|webm|mov|m4v)$/i.test(src);
export const isThere = (src: string) => getStaticFiles().some(({ name }) => name === src);

/** Breaks a text into lines that fit */
export const wrap = (c: CanvasRenderingContext2D, text: string, width: number) =>
  text.split(/\s+/).reduce<string[]>((lines, word) => {
    const last = lines.at(-1);
    if (last !== undefined && c.measureText(`${last} ${word}`).width <= width) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
    return lines;
  }, []);

/** Stands in for a file that is not there yet, so that a film can be planned and timed before its footage exists. */
export const slate = (c: CanvasRenderingContext2D, width: number, height: number, what: string, file: string) => {
  const unit = Math.min(width, height) / 100;
  c.fillStyle = "#e4e4e7";
  c.fillRect(0, 0, width, height);
  c.fillStyle = "#d8d8dc";
  const wide = 14 * unit;
  for (let x = -height; x < width; x += 2 * wide) {
    c.beginPath();
    c.moveTo(x, height);
    c.lineTo(x + height, 0);
    c.lineTo(x + height + wide, 0);
    c.lineTo(x + wide, height);
    c.fill();
  }
  c.textAlign = "center";
  c.fillStyle = "#18181b";
  c.font = `600 ${7 * unit}px ${FONTS.inter}`;
  const lines = wrap(c, what, width * 0.72);
  lines.forEach((line, i) => c.fillText(line, width / 2, height / 2 + (i - (lines.length - 1) / 2) * 9 * unit));
  c.fillStyle = "#52525b";
  c.font = `500 ${3 * unit}px ${FONTS.mono}`;
  c.fillText(file, width / 2, height / 2 + (lines.length / 2) * 9 * unit + 6 * unit, width * 0.9);
  c.textAlign = "left";
};

interface Page {
  name: string;
  screen: Screen;
  canvas: HTMLCanvasElement;
  c: CanvasRenderingContext2D;
  /** Which picture of the recording is on the canvas */
  shown: number | null;
}

/** Puts one frame of a recording on its page. What Remotion calls when it is there has to stay the same function, or it loads the frame again. */
const Player: React.FC<{ page: Page & { screen: FileScreen }; picture: number; drawn: () => void }> = ({ page, picture, drawn }) => {
  const now = useRef({ picture, drawn });
  now.current = { picture, drawn };
  const show = useCallback(
    (image: CanvasImageSource) => {
      page.c.drawImage(image, 0, 0, page.canvas.width, page.canvas.height);
      page.shown = now.current.picture;
      now.current.drawn();
    },
    [page],
  );
  return (
    <Freeze frame={picture}>
      <OffthreadVideo src={staticFile(page.screen.src)} muted style={{ position: "absolute", width: 2, height: 2, opacity: 0 }} onVideoFrame={show} />
    </Freeze>
  );
};

/**
 * Keeps one canvas per screen up to date, for films that are drawn (`<FlatFilm>`) or lit (`<ThreeFilm>`), and calls
 * `paint` once for each frame when all of them show it. The frame is not taken before that. Put `players` in the page.
 */
export const useScreens = (screens: Record<string, Screen>, clock: (frame: number, fps: number) => number, ready: boolean, paint: (pages: Record<string, HTMLCanvasElement>) => void) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = clock(frame, fps);
  const [still] = useState(() => delayRender("Pictures for the screens", { timeoutInMilliseconds: 60000 }));
  const [loaded, setLoaded] = useState(false);
  const pages = useMemo(
    () =>
      Object.entries(screens).map(([name, screen]): Page => {
        const canvas = document.createElement("canvas");
        canvas.width = screen.width;
        canvas.height = screen.height;
        return { name, screen, canvas, c: canvas.getContext("2d") as CanvasRenderingContext2D, shown: null };
      }),
    [screens],
  );
  const recordings = useMemo(() => pages.filter((page): page is Page & { screen: FileScreen } => "src" in page.screen && isRecording(page.screen.src) && isThere(page.screen.src)), [pages]);

  // Pictures and slates are drawn once
  useLayoutEffect(() => {
    let alive = true;
    void Promise.all(
      pages.map(async ({ screen, c, canvas: { width, height } }) => {
        if (!("src" in screen)) return;
        if (!isThere(screen.src)) {
          await fontsReady([`600 20px ${FONTS.inter}`, `500 20px ${FONTS.mono}`]);
          return slate(c, width, height, screen.what ?? "Your recording", `public/${screen.src}`);
        }
        if (isRecording(screen.src)) return;
        const image = new Image();
        image.src = staticFile(screen.src);
        await image.decode();
        const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
        c.imageSmoothingQuality = "high";
        c.drawImage(image, (width - image.naturalWidth * scale) / 2, (height - image.naturalHeight * scale) / 2, image.naturalWidth * scale, image.naturalHeight * scale);
      }),
    )
      .then(() => alive && setLoaded(true))
      .catch(cancelRender);
    return () => {
      alive = false;
    };
  }, [pages]);

  const wanted = useCallback(
    ({ from = 0, in: first = 0, out = Infinity, speed = 1 }: FileScreen) => Math.round(Math.min(out - 1 / fps, Math.max(first, first + (t - from) * speed)) * fps),
    [fps, t],
  );
  const [asked, setAsked] = useState<{ frame: number; handle: number } | null>(null);
  useLayoutEffect(() => {
    const handle = delayRender(`Frame ${frame}`, { timeoutInMilliseconds: 120000 });
    setAsked({ frame, handle });
    return () => continueRender(handle);
  }, [frame]);

  const latest = useRef(paint);
  latest.current = paint;
  const finish = useCallback(() => {
    if (!ready || !loaded || asked?.frame !== frame) return;
    const { isRendering } = getRemotionEnvironment();
    // A sound-only render (pnpm export makes one for mastering) has no use for the picture.
    if (!isRendering || window.remotion_videoEnabled) {
      if (isRendering && recordings.some(({ screen, shown }) => shown !== wanted(screen))) return;
      for (const { screen, c, canvas } of pages) if ("draw" in screen) screen.draw(c, t, canvas.width, canvas.height);
      latest.current(Object.fromEntries(pages.map(({ name, canvas }) => [name, canvas])));
    }
    continueRender(asked.handle);
    continueRender(still);
    // `paint` is in the list so that a changed film is drawn again in the preview
  }, [asked, frame, loaded, pages, paint, ready, recordings, still, t, wanted]);
  useLayoutEffect(finish, [finish]);

  const players: ReactNode = recordings.map((page) => <Player key={page.name} page={page} picture={wanted(page.screen)} drawn={finish} />);
  return { pages, players };
};

/** The second of a film at a frame, when it just runs */
export const straight = (frame: number, fps: number) => frame / fps;
