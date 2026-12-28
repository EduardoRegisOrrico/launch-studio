import { useCallback, useMemo, useRef } from "react";
import { type Screen, straight, useScreens } from "./screens";

/**
 * A recording, a screenshot or a drawn screen as a box of the page. It fills the box and cuts what is too much.
 * Its seconds are those of the film, or of the `<Sequence>` it is in.
 */
export const ScreenView: React.FC<{ screen: Screen }> = ({ screen }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const list = useMemo(() => ({ screen }), [screen]);
  const paint = useCallback((pages: Record<string, HTMLCanvasElement>) => {
    const page = pages.screen;
    if (page) canvas.current?.getContext("2d")?.drawImage(page, 0, 0);
  }, []);
  const { players } = useScreens(list, straight, true, paint);
  return (
    <>
      {players}
      <canvas ref={canvas} width={screen.width} height={screen.height} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
    </>
  );
};
