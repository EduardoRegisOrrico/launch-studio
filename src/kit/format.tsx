import { createContext, useContext } from "react";
import { useVideoConfig } from "remotion";

export interface VideoFormat {
  vertical: boolean;
  width: number;
  height: number;
  /**
   * Area that stays visible on every platform. In 9:16, Reels/Shorts/TikTok draw
   * their own UI over the top ~200 px and the bottom ~260 px of the frame.
   */
  safe: { top: number; bottom: number; x: number };
  /** Picks the value for the current format: `pick(horizontal, vertical)`. */
  pick: <T>(horizontal: T, vertical: T) => T;
}

/**
 * Lets one component serve both the 16:9 and the 9:16 composition: beats, copy and
 * audio stay shared and only layout constants change.
 */
export const useFormat = (): VideoFormat => {
  const { width, height } = useVideoConfig();
  const vertical = height > width;
  return {
    vertical,
    width,
    height,
    safe: vertical
      ? { top: 230, bottom: 260, x: 64 }
      : { top: 44, bottom: 44, x: 120 },
    pick: (horizontal, vert) => (vertical ? vert : horizontal),
  };
};

export interface Viewport {
  width: number;
  height: number;
}

const ViewportContext = createContext<Viewport | null>(null);

/** Set by `<DeviceFrame>` so cameras, cursors and captures inside it know their real size. */
export const ViewportProvider = ViewportContext.Provider;

/** Size of the closest `<DeviceFrame>` content area, or the whole composition. */
export const useViewport = (): Viewport => {
  const { width, height } = useVideoConfig();
  return useContext(ViewportContext) ?? { width, height };
};
