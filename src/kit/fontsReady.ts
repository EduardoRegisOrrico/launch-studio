import { useLayoutEffect, useState } from "react";
import { continueRender, delayRender } from "remotion";

/** The browser says "loaded" about a font it has not heard of yet, so this asks until it has. */
const fontReady = async (font: string) => {
  for (let tries = 0; (await document.fonts.load(font)).length === 0; tries++) {
    if (tries > 1000) throw new Error(`The font "${font}" did not load. Is it loaded in the brand file, with this weight?`);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
};

/** For fonts that are drawn or measured on a canvas, which does not wait for them. Written like in CSS: "700 40px Inter". */
export const fontsReady = (fonts: string[]) => Promise.all(fonts.map(fontReady));

/** False until every font can be measured. The frame is not taken before that. */
export const useFontsReady = (fonts: string[]) => {
  const [handle] = useState(() => delayRender("Fonts"));
  const [ready, setReady] = useState(false);
  const list = fonts.join("|");
  useLayoutEffect(() => {
    if (ready) return continueRender(handle);
    let alive = true;
    void fontsReady(list.split("|")).then(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, [handle, list, ready]);
  return ready;
};
