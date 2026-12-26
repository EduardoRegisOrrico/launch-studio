import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { continueRender, delayRender, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { CameraRig } from "../../kit/CameraRig";
import { CursorLayer } from "../../kit/CursorLayer";
import { DeviceFrame } from "../../kit/DeviceFrame";
import { ViewportProvider } from "../../kit/format";
import { springProgress } from "../../kit/motion";
import type { BrandTokens } from "../../kit/types";
import { pointOf } from "./schema.mjs";
import { cameraStops, cursorPath, scrollAt, typingFrames } from "./steps";
import type { Box, FrameStep, Screen, StoryboardProps } from "./types";

/** Motion comes from the frame number. A page's own animation would differ on every render. */
const STILL = "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}html{scrollbar-width:none;-webkit-font-smoothing:antialiased}body{margin:0}";

const escapeAttribute = (value: string) => value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/**
 * The page inside the frame. The iframe has no `allow-scripts`, so nothing in it runs, and the policy
 * lets it load only the person's own files and the brand's fonts. The first <base> wins, so the
 * HTML cannot point file names anywhere else.
 */
const pageSource = (screen: Screen, storyboard: StoryboardProps["storyboard"], props: Pick<StoryboardProps, "filesUrl" | "fontCss" | "tailwindCss">) => {
  const files = escapeAttribute(props.filesUrl);
  const policy = `default-src 'none'; style-src 'unsafe-inline'; img-src ${files} data:; font-src ${files} https://fonts.gstatic.com data:`;
  const body = screen.image ? `<img src="${escapeAttribute(encodeURIComponent(screen.image))}" style="display:block;width:100%" alt="">` : screen.html;
  const styles = [props.fontCss, `html{color-scheme:${storyboard.brand.mode}}body{font-family:"${storyboard.brand.bodyFont}",system-ui,"Noto Sans",sans-serif}`, screen.image ? "" : storyboard.css, props.tailwindCss[screen.id] ?? screen.css ?? "", STILL];
  return `<!doctype html><html><head><meta charset="utf-8"><base href="${files}"><meta http-equiv="Content-Security-Policy" content="${policy}">${styles.map((css) => `<style>${css}</style>`).join("")}</head><body>${body}</body></html>`;
};

const isField = (element: Element): element is HTMLInputElement | HTMLTextAreaElement => ["INPUT", "TEXTAREA"].includes(element.tagName);

interface Original {
  opacity: number;
  text: string;
  className: string;
}

/** Puts the page in the state it has at `frame`, from its original state, so frames can render in any order. */
const applySteps = (page: Document, steps: FrameStep[], originals: Map<HTMLElement, Original>, frame: number, fps: number) => {
  for (const [element, original] of originals) {
    if (element.getAttribute("class") !== original.className) element.setAttribute("class", original.className);
  }
  const seen = new Map<HTMLElement, number>();
  for (const step of steps) {
    if (!step.target || pointOf(step.target)) continue;
    page.querySelectorAll<HTMLElement>(step.target).forEach((element, i) => {
      const original = originals.get(element);
      if (!original) return;
      const at = step.at + i * 3; // several matches come in one after the other
      if (step.do === "show" || step.do === "hide") {
        const started = frame >= at;
        const progress = springProgress(frame, fps, at, "crisp");
        // Before a first `show` the element waits hidden, and keeps its place in the layout.
        if (!started && seen.has(element)) return;
        const visible = step.do === "show" ? (started ? progress : 0) : started ? 1 - progress : 1;
        seen.set(element, visible);
        element.style.setProperty("visibility", visible > 0.001 ? "visible" : "hidden", "important");
        element.style.setProperty("opacity", String(visible * original.opacity), "important");
        element.style.setProperty("translate", `0 ${((1 - visible) * 14).toFixed(2)}px`);
      } else if (step.do === "type" && step.text) {
        const shown = frame < step.at ? original.text : step.text.slice(0, Math.ceil(((frame - step.at) / typingFrames(step.text)) * step.text.length));
        if (isField(element)) element.value = shown;
        else element.textContent = shown;
      } else if (step.do === "click") {
        const age = frame - step.at;
        element.style.setProperty("scale", age >= 0 && age < 10 ? String(interpolate(age, [0, 3, 10], [1, 0.965, 1])) : "1");
      } else if (step.do === "class" && frame >= step.at) {
        const names = (list?: string) => (list ?? "").split(/\s+/).filter(Boolean);
        element.classList.add(...names(step.add));
        element.classList.remove(...names(step.remove));
      }
    });
  }
};

export interface ScreenSize {
  width: number;
  height: number;
}

/** Size the page is laid out at, before it is scaled into the video. */
export const pageSize = (screen: Screen, vertical: boolean, picture?: ScreenSize): ScreenSize => {
  if (picture) {
    const width = screen.width ?? (picture.height > picture.width * 1.3 ? 390 : 1280);
    return { width, height: Math.round((width * picture.height) / picture.width) };
  }
  if (vertical && screen.tall) return screen.tall;
  const width = screen.width ?? 1280;
  return { width, height: screen.height ?? (width < 600 ? Math.round(width * 2.05) : Math.round(width * 0.6)) };
};

export const isPhone = ({ width, height }: ScreenSize) => width < 600 && height > width * 1.3;

const CHROME = 46;
const BEZEL = 14;

export const ScreenShot: React.FC<{
  props: StoryboardProps;
  screen: Screen;
  tokens: BrandTokens;
  steps: FrameStep[];
  /** Largest area the device may take in the video */
  room: ScreenSize;
  duration: number;
  delay: number;
}> = ({ props, screen, tokens, steps, room, duration, delay }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const picture = screen.image ? props.pictures[screen.image] : undefined;
  const size = pageSize(screen, props.format === "9:16", picture);
  const phone = isPhone(size);
  const [extraWidth, extraHeight] = phone ? [BEZEL * 2, BEZEL * 2] : [0, CHROME];
  const scale = Math.min((room.width - extraWidth) / size.width, (room.height - extraHeight) / size.height);
  const content = { width: Math.round(size.width * scale), height: Math.round(size.height * scale) };

  const iframe = useRef<HTMLIFrameElement>(null);
  const originals = useRef(new Map<HTMLElement, Original>());
  const [measured, setMeasured] = useState<{ boxes: Record<string, Box>; pageHeight: number } | null>(null);
  const [handle] = useState(() => delayRender(`Loading screen "${screen.id}"`));
  const source = useMemo(() => pageSource(screen, props.storyboard, props), [screen, props]);

  const onLoad = useCallback(async () => {
    const page = iframe.current?.contentDocument;
    if (!page?.body) return;
    page.body.getBoundingClientRect(); // lays the page out, which starts loading the fonts it uses
    await page.fonts.ready;
    const boxes: Record<string, Box> = {};
    for (const { target } of steps) {
      if (!target || boxes[target]) continue;
      const point = pointOf(target);
      if (point) {
        boxes[target] = { x: point.x * size.width, y: point.y * size.height, width: size.width * 0.3, height: size.height * 0.3 };
        // A point has no size: keep the zoom of a focus on it moderate and centered there.
        boxes[target].x -= boxes[target].width / 2;
        boxes[target].y -= boxes[target].height / 2;
        continue;
      }
      let found: HTMLElement[] = [];
      try {
        found = [...page.querySelectorAll<HTMLElement>(target)];
      } catch {
        // An invalid selector is reported like one that matches nothing.
      }
      if (!found.length) {
        console.warn(`[storyboard] In screen "${screen.id}", nothing matches the target ${target}`);
        continue;
      }
      const box = found[0].getBoundingClientRect();
      if (box.width === 0 || box.height === 0) console.warn(`[storyboard] In screen "${screen.id}", ${target} has no size, so it cannot be seen`);
      boxes[target] = { x: box.x, y: box.y, width: box.width, height: box.height };
      for (const element of found) {
        const style = page.defaultView?.getComputedStyle(element);
        originals.current.set(element, {
          opacity: Number(style?.opacity ?? 1),
          text: isField(element) ? element.value : (element.textContent ?? ""),
          className: element.getAttribute("class") ?? "",
        });
      }
    }
    for (const image of page.images) {
      if (!image.naturalWidth) console.warn(`[storyboard] In screen "${screen.id}", the picture ${image.getAttribute("src")?.slice(0, 80)} did not load`);
    }
    const pageHeight = page.documentElement.scrollHeight;
    if (page.documentElement.scrollWidth > size.width + 2) console.warn(`[storyboard] Screen "${screen.id}" is ${page.documentElement.scrollWidth} px wide and is cut at ${size.width} px`);
    setMeasured({ boxes, pageHeight });
  }, [screen.id, size.width, size.height, steps]);

  useLayoutEffect(() => {
    const page = iframe.current?.contentDocument;
    if (!measured || !page) return;
    applySteps(page, steps, originals.current, frame, fps);
    page.defaultView?.scrollTo(0, scrollAt(steps, measured.boxes, frame, { height: measured.pageHeight, view: size.height }));
    continueRender(handle);
  }, [measured, steps, frame, fps, handle, size.height]);

  const view = {
    ...size,
    pageHeight: measured?.pageHeight ?? size.height,
    scale,
    // Past its own pixels a screenshot turns soft. HTML stays sharp at any zoom.
    maxZoom: picture ? Math.max(1.15, picture.width / content.width) : 3,
  };
  const boxes = measured?.boxes ?? {};
  const inside = (
    <CameraRig stops={cameraStops(steps, boxes, view, duration)}>
      <iframe
        ref={iframe}
        title={screen.id}
        sandbox="allow-same-origin"
        srcDoc={source}
        onLoad={onLoad}
        style={{ position: "absolute", left: 0, top: 0, width: size.width, height: size.height, border: 0, transform: `scale(${scale})`, transformOrigin: "0 0", backgroundColor: tokens.colors.background }}
      />
      <CursorLayer brand={tokens} waypoints={cursorPath(steps, boxes, view)} size={phone ? 40 : 36} />
    </CameraRig>
  );

  if (!phone) {
    return (
      <DeviceFrame brand={tokens} url={screen.address} width={content.width} height={content.height + CHROME} delay={delay} tilt>
        {inside}
      </DeviceFrame>
    );
  }
  const enter = springProgress(frame, fps, delay, "smooth");
  const dark = tokens.mode === "dark";
  return (
    <div
      style={{
        width: content.width + BEZEL * 2,
        height: content.height + BEZEL * 2,
        padding: BEZEL,
        borderRadius: content.width * 0.145,
        backgroundColor: dark ? "#1b1d22" : "#111317",
        boxShadow: `0 44px 100px -28px rgba(15,23,42,${dark ? 0.8 : 0.34}), 0 0 0 1px ${dark ? "rgba(255,255,255,0.16)" : "rgba(15,23,42,0.2)"}`,
        opacity: interpolate(enter, [0, 0.35], [0, 1], { extrapolateRight: "clamp" }),
        transform: `translateY(${(1 - enter) * 60}px)`,
      }}
    >
      <div style={{ position: "relative", width: content.width, height: content.height, overflow: "hidden", borderRadius: content.width * 0.145 - BEZEL }}>
        <ViewportProvider value={content}>{inside}</ViewportProvider>
      </div>
    </div>
  );
};
