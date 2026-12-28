import type { CSSProperties } from "react";
import { Easing, interpolate, interpolateColors, random, useCurrentFrame, useVideoConfig } from "remotion";

/**
 * Text that is edited, spoken or counted on screen. Copy this file into the video's folder.
 * Font, size and weight come from the element around it. Frame counts are for 30 fps; double them at 60.
 */

const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ramp = (frame: number, from: number, to: number, easing?: (t: number) => number) =>
  interpolate(frame, [from, Math.max(from + 0.001, to)], [0, 1], { ...CLAMP, easing });

export interface Run {
  text: string;
  /** Frame of the first letter. Leave it out for text that is there from the start */
  typeAt?: number;
  /** Frames for each letter (default 2) */
  perLetter?: number;
  /** The selection starts here and grows from right to left */
  selectAt?: number;
  /** The selected text disappears and the rest closes the gap, done 5 frames later */
  deleteAt?: number;
  color?: string;
}

/** Frame on which each letter of a run appears. Feed it to key sounds: `thinKeys(typedFrames(run)).map(cue("key"))`. */
export const typedFrames = (run: Run): number[] =>
  run.typeAt === undefined ? [] : [...run.text].map((_, i) => run.typeAt! + Math.floor(i * (run.perLetter ?? 2)));

/** Frame on which `word` is complete while a run is typed. Let the screen react there, not after the last letter. */
export const typedWord = (run: Run, word: string): number => {
  const end = run.text.indexOf(word) + word.length - 1;
  if (!run.text.includes(word)) throw new Error(`"${word}" is not in "${run.text}"`);
  return typedFrames(run)[end];
};

/**
 * One sentence that is edited in place: kept words slide together, new words push the others aside. Write both
 * versions first and split them into runs, so that everything they share stays on screen.
 */
export const EditLine: React.FC<{
  runs: Run[];
  caret: { color: string; from?: number; to?: number };
  selection: { background: string; color: string };
  style?: CSSProperties;
}> = ({ runs, caret, selection, style }) => {
  const frame = useCurrentFrame();
  // The caret stays with the run that was touched last.
  const touched = runs.map((run) =>
    Math.max(...[run.typeAt, run.selectAt, run.deleteAt].map((f) => (f !== undefined && frame >= f ? f : -1))),
  );
  const last = Math.max(...touched);
  const owner = last < 0 ? runs.length - 1 : touched.lastIndexOf(last);
  // It is solid while it works, and blinks when it waits: half a second on, half a second off.
  const { fps } = useVideoConfig();
  const work = runs.flatMap((run) => [...typedFrames(run), (run.selectAt ?? -99) + 9, (run.deleteAt ?? -99) + 5]);
  const idle = frame - Math.max(caret.from ?? 0, ...work.filter((f) => f <= frame));
  const caretOn = frame >= (caret.from ?? 0) && frame < (caret.to ?? Infinity) && idle % fps < fps / 2;
  const bar = (key: string) => (
    <span key={key} style={{ display: "inline-block", width: 0, height: "1em", verticalAlign: "-0.14em", position: "relative" }}>
      <span style={{ position: "absolute", left: "-0.03em", top: 0, width: "0.06em", height: "100%", backgroundColor: caret.color }} />
    </span>
  );
  return (
    <div style={{ whiteSpace: "pre", ...style }}>
      {runs.map((run, i) => {
        const letters = [...run.text];
        const shown = run.typeAt === undefined ? letters.length : typedFrames(run).filter((f) => frame >= f).length;
        const gone = run.deleteAt === undefined ? 0 : ramp(frame, run.deleteAt, run.deleteAt + 5, Easing.out(Easing.cubic));
        const picked =
          run.selectAt === undefined
            ? 0
            : Math.round(letters.length * ramp(frame, run.selectAt, run.selectAt + 9, Easing.inOut(Easing.quad)));
        const typed = letters.slice(0, shown);
        const cutAt = letters.length - picked;
        const mine = caretOn && i === owner;
        const first = mine && picked > 0 && gone === 0;
        return (
          <span key={i} style={{ color: run.color }}>
            {gone > 0 ? (
              // An empty run that keeps its width and gives it back: the grid column shrinks from 1fr to 0fr.
              <span style={{ display: "inline-grid", gridTemplateColumns: `${1 - gone}fr`, verticalAlign: "bottom" }}>
                <span style={{ minWidth: 0, overflow: "hidden", visibility: "hidden" }}>{run.text}</span>
              </span>
            ) : (
              <>
                {typed.slice(0, cutAt).join("")}
                {first ? bar("start") : null}
                {picked > 0 ? (
                  <span style={{ backgroundColor: selection.background, color: selection.color }}>{typed.slice(cutAt).join("")}</span>
                ) : null}
              </>
            )}
            {mine && !first ? bar("end") : null}
          </span>
        );
      })}
    </div>
  );
};

/** Arabic letters join and Hindi vowels sit on their neighbour, so such a word moves as one piece */
const pieces = (text: string): string[] =>
  /[\p{M}\p{Script=Arabic}\p{Script=Syriac}\p{Script=Mongolian}]/u.test(text) ? [text] : [...text];

export interface TimedText {
  text: string;
  /** Frame on which the word is complete enough to read. From `wordFrame()` for a voice, `grid.at()` for a song */
  at: number;
  /** Keeps the arrival color. One word for each sentence */
  hot?: boolean;
}

/**
 * Words that arrive on given frames. `rise` brings the letters up from below in a hot color that cools down; `block`
 * shows a solid bar of the word's own width for two frames, then the word.
 */
export const TimedLine: React.FC<{
  words: TimedText[];
  color: string;
  hotColor: string;
  enter?: "rise" | "block";
  style?: CSSProperties;
}> = ({ words, color, hotColor, enter = "rise", style }) => {
  const frame = useCurrentFrame();
  return (
    <div style={style}>
      {words.map((word, w) => {
        if (enter === "block") {
          const age = frame - word.at + 2;
          return (
            <span key={w}>
              <span
                style={{
                  visibility: age < 0 ? "hidden" : "visible",
                  backgroundColor: age < 2 ? hotColor : "transparent",
                  color: age < 2 ? "transparent" : word.hot ? hotColor : color,
                }}
              >
                {word.text}
              </span>{" "}
            </span>
          );
        }
        const letters = pieces(word.text);
        return (
          <span key={w}>
            <span style={{ display: "inline-block", whiteSpace: "nowrap" }}>
              {letters.map((letter, i) => {
                // The first letters are in place on `at`; the rest follow while the word is being said.
                const start = word.at - 4 + i * Math.min(1, 6 / letters.length);
                const p = ramp(frame, start, start + 5, Easing.out(Easing.cubic));
                const cooled = word.hot ? 0 : ramp(frame, start + 3, start + 10);
                return (
                  <span
                    key={i}
                    style={{
                      display: "inline-block",
                      opacity: p === 0 ? 0 : 1,
                      transform: `translateY(${(1 - p) * 0.4}em) rotate(${(1 - p) * 14}deg)`,
                      filter: p < 0.9 ? `blur(${(1 - p) * 8}px)` : undefined,
                      color: interpolateColors(cooled, [0, 1], [hotColor, color]),
                    }}
                  >
                    {letter}
                  </span>
                );
              })}
            </span>{" "}
          </span>
        );
      })}
    </div>
  );
};

/**
 * Big words that replace each other on the beat. Each flip ENDS on its frame in `beats`; it starts a few frames
 * earlier. For one or two short words that repeat, not for text somebody must read, and not for scripts that join.
 */
export const FlipWords: React.FC<{
  words: string[];
  /** One frame for each word after the first */
  beats: number[];
  colors: string[];
  style?: CSSProperties;
}> = ({ words, beats, colors, style }) => {
  const frame = useCurrentFrame();
  const ROLL = 4;
  const size = Math.max(...words.map((w) => w.length));
  return (
    <div style={{ display: "inline-flex", lineHeight: 1, ...style }}>
      {Array.from({ length: size }, (_, i) => {
        // How many flips has this letter finished, and how far is it in the next one?
        const starts = beats.map((beat) => beat - ROLL - (size - 1 - i));
        const done = starts.filter((s) => frame >= s + ROLL).length;
        const rolling = done < starts.length ? ramp(frame, starts[done], starts[done] + ROLL, Easing.inOut(Easing.quad)) : 0;
        const face = (index: number, y: number) => (
          <span
            style={{
              gridArea: "1 / 1",
              transform: `translateY(${y * 104}%)`,
              color: colors[index % colors.length],
              textAlign: "center",
            }}
          >
            {words[index % words.length][i] ?? " "}
          </span>
        );
        return (
          <span key={i} style={{ display: "inline-grid", overflow: "hidden", whiteSpace: "pre" }}>
            {face(done, -rolling)}
            {rolling > 0 ? face(done + 1, 1 - rolling) : null}
          </span>
        );
      })}
    </div>
  );
};

/**
 * A number whose digits stop one after the other, the last one on `landAt`. The wrong digits are muted, so the eye
 * knows which ones count. Only for a true number with a source. Hold it at least 30 frames.
 */
export const LockingNumber: React.FC<{
  /** As it should be read, for example "98.7%" or "1,240" */
  value: string;
  landAt: number;
  /** Frames between two digits (default 6) */
  gap?: number;
  color: string;
  mutedColor: string;
  style?: CSSProperties;
}> = ({ value, landAt, gap = 6, color, mutedColor, style }) => {
  const frame = useCurrentFrame();
  const characters = [...value];
  const digits = characters.filter((c) => /\d/.test(c)).length;
  let order = -1;
  return (
    <div style={{ display: "inline-flex", lineHeight: 1, fontVariantNumeric: "tabular-nums", ...style }}>
      {characters.map((character, i) => {
        if (!/\d/.test(character)) {
          return (
            <span key={i} style={{ color: frame >= landAt ? color : mutedColor }}>
              {character}
            </span>
          );
        }
        order++;
        const left = Math.max(0, landAt - (digits - 1 - order) * gap - frame);
        // Full speed until 7 frames before the stop, then it brakes.
        const speed = 0.55 + 0.2 * random(`digit-${i}`);
        const away = left > 7 ? speed * (left - 3.5) : (speed * left * left) / 14;
        const place = (((Number(character) - away) % 10) + 10) % 10;
        const whole = Math.floor(place + 1e-6);
        const part = Math.max(0, place - whole);
        const face = (digit: number, y: number) => (
          <span style={{ gridArea: "1 / 1", transform: `translateY(${y * 100}%)` }}>{digit % 10}</span>
        );
        return (
          <span
            key={i}
            style={{
              display: "inline-grid",
              overflow: "hidden",
              color: left > 0 ? mutedColor : color,
              filter: left > 7 ? "blur(1.5px)" : undefined,
            }}
          >
            {face(whole, -part)}
            {part > 0 ? face(whole + 1, 1 - part) : null}
          </span>
        );
      })}
    </div>
  );
};
