import { launchStudioBrand } from "../../../brands/launch-studio";
import type { Screen } from "../../../kit/flat";
import { studioScreen } from "../studioScreen";

/** What this film is about. Everything else is in the file next to it. */
export const brand = launchStudioBrand;

export const WORDS = {
  /** Two short lines. The first is there on the first frame, the second is typed */
  hook: ["One line", "runs it all."],
  /** Three things, two or three words each */
  steps: ["It types.", "It wipes.", "It opens."],
  /** Under the product's screen, 7 words at most */
  screen: "Your real screen goes here.",
  /** One sentence of four words, one on every beat */
  claim: ["Every", "frame", "is", "code."],
  name: brand.name,
  /** Under the name at the end: an address or a command */
  close: "pnpm new:video --mode flat",
};

/** What the window shows: `wide` in the 16:9 film, `tall` in the 9:16 one. */
export const SCREENS: Record<"wide" | "tall", Screen> = {
  wide: { width: 2560, height: 1440, draw: studioScreen },
  tall: { width: 1440, height: 1800, draw: studioScreen },
};

/** Two places on the screen to look at closely, from 0 to 1 */
export const LOOK = [
  { x: 0.5, y: 0.36 },
  { x: 0.42, y: 0.8 },
];
