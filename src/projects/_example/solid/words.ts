import { launchStudioBrand } from "../../../brands/launch-studio";
import type { Screen } from "../../../kit/three";
import { studioScreen } from "../studioScreen";

/** What this film is about. Everything else is in the file next to it. */
export const brand = launchStudioBrand;

export const WORDS = {
  /** One or two short lines, readable on the first frame */
  hook: ["Now in", "3D."],
  /** Said over the product's screen, 7 words at most */
  screen: "Your real screen, in the light.",
  /** Three things, two words each */
  steps: ["Your logo", "Your font", "Your screen"],
  /** Under the name at the end: an address or a command */
  close: "pnpm new:video --mode 3d",
};

/** What the devices show: `wide` on the laptop of the 16:9 film, `tall` on the phone of the 9:16 one. */
export const SCREENS: Record<"wide" | "tall", Screen> = {
  wide: { width: 2048, height: 1280, draw: studioScreen },
  tall: { width: 1080, height: 2340, draw: studioScreen },
};
