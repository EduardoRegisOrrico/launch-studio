/**
 * Every part of song-cut, one-object and moving-words in one 16 s film: 8 bars at 120 BPM.
 * Read it for the timing and the layering. The words, the colors and the shapes are placeholders.
 *
 *   cd <studio folder>
 *   pnpm exec remotion render <this file> OneObjectExample out/one-object.mp4
 */
import { loadFont } from "@remotion/google-fonts/Inter";
import { AbsoluteFill, Composition, registerRoot, Sequence, useCurrentFrame } from "remotion";
import { EditLine, FlipWords, LockingNumber, type Run, TimedLine } from "../moving-words/parts/words";
import { songGrid } from "../song-cut/parts/grid";
import { SongTrack } from "../song-cut/parts/SongTrack";
import { type Box, Carrier, type CarrierStop, carryCut, Dive, EdgeWipe, GrowInto, press, TurnOver } from "./parts/handover";

const { fontFamily } = loadFont("normal", { weights: ["500", "700", "800"], subsets: ["latin"] });
const FPS = 30;
const PAPER = "#f3f1ea";
const INK = "#141513";
const GREEN = "#0b7a53";

// 1. The song first. `one` is the second of the video on which bar 1 starts.
const grid = songGrid({ bpm: 120, one: 0, fps: FPS });
const { at } = grid;

// 2. One event for each bar line.
const DOT: Box = { x: 1600, y: 560, w: 30, h: 30 };
const BUTTON: Box = { x: 960, y: 660, w: 460, h: 132 };
const STATUS: Box = { x: 1192, y: 540, w: 34, h: 34 };
const stops: CarrierStop[] = [
  { at: 0, box: DOT, color: GREEN, radius: 999 },
  { at: at(3), box: BUTTON, color: GREEN, radius: 999 },
];
const CUT = carryCut(stops[1]);
const PRESS = at(4);
const NUMBER = at(5);
const WIPE = at(6);
const TURN = at(6, 3);
const DIVE = at(7);
const END = at(8);

const big = { fontFamily, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1.1 } as const;

const runs: Run[] = [
  { text: "Cut " },
  { text: "on", selectAt: at(1, 2), deleteAt: at(1, 3) },
  { text: "just before", typeAt: at(1, 3) + 5, perLetter: 1.8 },
  { text: " the beat" },
];

const Edit: React.FC = () => (
  <AbsoluteFill style={{ backgroundColor: PAPER }}>
    {/* Set from the right, so the full stop never has to move while the line grows. */}
    <div style={{ position: "absolute", right: 1920 - DOT.x + 19, top: 454, fontSize: 132, color: INK, ...big }}>
      <EditLine runs={runs} caret={{ color: GREEN, from: at(1, 2), to: at(2, 3) }} selection={{ background: GREEN, color: PAPER }} />
    </div>
  </AbsoluteFill>
);

const Carry: React.FC = () => (
  <AbsoluteFill style={{ backgroundColor: INK, alignItems: "center" }}>
    <TimedLine
      words={["The", "full", "stop", "carries", "the", "cut"].map((text, i) => ({ text, at: CUT + 4 + i * 4, hot: text === "carries" }))}
      color={PAPER}
      hotColor="#4fd8a3"
      style={{ ...big, marginTop: 330, fontSize: 116 }}
    />
  </AbsoluteFill>
);

const Early: React.FC = () => (
  <AbsoluteFill style={{ backgroundColor: GREEN, color: PAPER, alignItems: "center", justifyContent: "center" }}>
    <div style={{ display: "flex", alignItems: "baseline", ...big, fontSize: 420 }}>
      <LockingNumber value="33" landAt={NUMBER} color={PAPER} mutedColor="#5fb394" />
      <span style={{ fontSize: 150, marginLeft: 36 }}>ms</span>
    </div>
    <TimedLine
      enter="block"
      words={["Up", "to", "one", "frame", "early.", "Never", "late."].map((text, i) => ({ text, at: at(5, 1.5 + i / 2) }))}
      color={PAPER}
      hotColor={PAPER}
      style={{ ...big, fontSize: 72, letterSpacing: "-0.02em" }}
    />
  </AbsoluteFill>
);

const Side: React.FC<{ title: string; done?: boolean }> = ({ title, done }) => (
  <div
    style={{
      ...big, width: 760, height: 400, borderRadius: 36, display: "flex", alignItems: "center", justifyContent: "center",
      fontSize: 150, color: done ? INK : PAPER, backgroundColor: done ? "#ffffff" : INK, position: "relative",
    }}
  >
    <span style={{ marginRight: done ? 60 : 0 }}>{title}</span>
    {done ? <div style={{ position: "absolute", left: STATUS.x - 580 - STATUS.w / 2, top: 200 - STATUS.h / 2, width: STATUS.w, height: STATUS.h, borderRadius: 999, backgroundColor: GREEN }} /> : null}
  </div>
);

const Turn: React.FC = () => (
  <AbsoluteFill style={{ backgroundColor: PAPER, alignItems: "center", justifyContent: "center" }}>
    <TurnOver at={TURN} front={<Side title="Draft" />} back={<Side title="Sent" done />} />
  </AbsoluteFill>
);

const Flip: React.FC = () => (
  <AbsoluteFill style={{ backgroundColor: GREEN, alignItems: "center", justifyContent: "center" }}>
    <FlipWords
      words={["LOOK", "HEAR"]}
      beats={[at(7, 2), at(7, 3), at(7, 3.5), at(7, 4), at(7, 4.5)]}
      colors={[PAPER, INK]}
      style={{ ...big, fontSize: 520 }}
    />
  </AbsoluteFill>
);

const Last: React.FC = () => (
  <AbsoluteFill style={{ backgroundColor: PAPER, alignItems: "center", justifyContent: "center" }}>
    <TimedLine
      words={[{ text: "Eight", at: END - 7 }, { text: "bars.", at: END - 6 }, { text: "One", at: at(8, 2) }, { text: "object.", at: at(8, 2) + 5, hot: true }]}
      color={INK}
      hotColor={GREEN}
      style={{ ...big, fontSize: 132 }}
    />
  </AbsoluteFill>
);

// 3. Layers, bottom to top. Scenes overlap only while one is turning into the next.
const Film: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ backgroundColor: PAPER }}>
      {frame < CUT ? <Edit /> : null}
      {frame >= CUT && frame < PRESS + 10 ? <Carry /> : null}
      {frame < PRESS + 10 ? (
        <Carrier stops={stops} scale={press(frame, PRESS)}>
          {(stop, p) =>
            stop === 1 || p > 0.8 ? (
              <div style={{ ...big, letterSpacing: "-0.02em", height: "100%", display: "grid", placeItems: "center", color: PAPER, fontSize: 60 }}>Press</div>
            ) : null
          }
        </Carrier>
      ) : null}
      {frame < WIPE ? (
        <GrowInto from={BUTTON} at={PRESS + 10} radius={999} color={GREEN}>
          <Early />
        </GrowInto>
      ) : null}
      {frame >= DIVE && frame < END ? <Flip /> : null}
      {frame < DIVE ? (
        <EdgeWipe at={WIPE} lean={8} edge={{ color: INK, width: 14 }}>
          <Dive focus={STATUS} at={DIVE} to={75}>
            <Turn />
          </Dive>
        </EdgeWipe>
      ) : null}
      {frame >= END ? <Last /> : null}
      <Sequence name="Song" layout="none">
        {/* Half a beat of silence, then the number and the song land together. */}
        <SongTrack src="projects/example/starter-song.mp3" volume={0.5} dips={[{ from: NUMBER - 7, to: NUMBER }]} fadeOut={20} />
      </Sequence>
    </AbsoluteFill>
  );
};

registerRoot(() => (
  <Composition id="OneObjectExample" component={Film} fps={FPS} width={1920} height={1080} durationInFrames={grid.length(8)} />
));
