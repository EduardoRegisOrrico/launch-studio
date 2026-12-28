import { launchStudioBrand } from "../../../brands/launch-studio";
import type { Take } from "../../../kit";
import type { Screen } from "../../../kit/flat";
import { studioScreen } from "../studioScreen";

/** What this film is about. Everything else is in the file next to it. */
export const brand = launchStudioBrand;

/** One line for each part of the film. If somebody speaks it, this is the script. */
export const WORDS = {
  /** Over the first shot. The colored shape underlines it */
  hook: "You built it.",
  /** On the label in the second shot, three words at most */
  label: "They missed it.",
  /** Under the product */
  screen: "So show it moving.",
  /** On the small label in the last shot, next to a light */
  live: "Live",
  /** Over the last shot */
  end: "Now they see it.",
  name: brand.name,
  /** Under the name at the end: an address or a command */
  close: "pnpm new:video --mode footage",
};

/**
 * The shots. Until a file is there, the film shows a slate with what belongs in it, so it can be planned first.
 * From an AI:    pnpm clip:generate, or pnpm clip:add for a clip made elsewhere (into generated/)
 * From a person: pnpm clip:own --from <file> --video <project>/<slug> --name <name>   (into own/)
 */
const FOLDER = "projects/example/footage";
export const TAKES: Take[] = [
  { src: `${FOLDER}/own/desk.mp4`, what: "Late evening, someone closes a laptop and leans back", from: 0, to: 3, focus: { x: 0.5, y: 0.45 }, volume: 0.5 },
  { src: `${FOLDER}/own/phone.mp4`, what: "Someone on a bus scrolls past it on a phone", from: 3, to: 5, focus: { x: 0.6, y: 0.5 }, volume: 0.5, lead: 0.2 },
  { src: `${FOLDER}/own/team.mp4`, what: "Three people around one screen, laughing", from: 9, to: 13, focus: { x: 0.45, y: 0.45 }, volume: 0.5, lead: 0.3 },
];

/** Where the label points in the second shot, 0 to 1 */
export const SUBJECT = { wide: { x: 0.62, y: 0.56 }, tall: { x: 0.5, y: 0.52 } };

/** The product: a recording, a screenshot, or something drawn */
export const SCREEN: Screen = { width: 2560, height: 1440, draw: studioScreen };

/**
 * A voice, if there is one: the file in /public, the second it starts, and the seconds in which it speaks, so that the
 * music steps back. `pnpm audio:tts` and `pnpm audio:words` write every word and its moment next to the sound.
 */
export const VOICE: { src: string; from: number; speaks: [number, number][] } | null = null;
