/** What a command asks of a film while it renders it. In the studio and in a normal render none of this is set. */

const STEM = process.env.REMOTION_STEM;

/**
 * `pnpm audit:video` renders the sound of a film in parts, to measure how far the voice is above everything else.
 * In every other render all of it is heard.
 */
export const heard = (part: "voice" | "rest"): boolean => !STEM || STEM === part;

/**
 * True during `pnpm export --transparent`. `<Stage>` leaves its background out then, and a film that paints its own
 * should do the same: `backgroundColor: seeThrough ? undefined : PAGE`.
 */
export const seeThrough = process.env.REMOTION_TRANSPARENT === "1";
