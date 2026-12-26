import { linearTiming, TransitionSeries } from "@remotion/transitions";
import type { ReactNode } from "react";
import {
  AbsoluteFill,
  Easing,
  Freeze,
  interpolate,
  Sequence,
  useCurrentFrame,
} from "remotion";
import timing from "../../../../public/projects/example/starter-song.timing.json";
import { launchStudioBrand as brand } from "../../../brands/launch-studio";
import {
  AudioBed,
  blurDissolve,
  type BrandTokens,
  CAMERA_EASE,
  CameraRig,
  CaptionTrack,
  cue,
  DeviceFrame,
  FeatureBadge,
  fitMusic,
  KineticHeadline,
  OutroCard,
  SfxTrack,
  Spotlight,
  Stage,
  thinKeys,
  useBeatPulse,
  useFormat,
  whipPan,
  zoomBlur,
} from "../../../kit";
import laudo from "./laudo.json";
import { Rascunho, RASCUNHO_DURATION, RASCUNHO_SIZE } from "./Rascunho";

/**
 * Example-Laudo: a changelog film for `pnpm audit:video`. See ROTEIRO.md.
 *
 * The viewer watches a flawed draft first, then the command's own output says what they
 * missed. Every line in the terminal comes from `laudo.json`, saved from two real runs.
 */
const X = 12; // transition length
const OUTRO_AT = 620;
export const LAUDO_DURATION = OUTRO_AT + 110;

const MUSIC_VOLUME = 0.31;
// 37 s is the song's last hit. Bars land on 50, 110, 170 and so on, every 60 frames.
const music = fitMusic(timing, { endingSec: 37, landAt: OUTRO_AT, jumpNear: 350 });
const musicDb = (frame: number) => music.levelDb(frame) + 20 * Math.log10(MUSIC_VOLUME);

/** The song's bars where the film plays them, after the trim. */
const heard = {
  ...timing,
  bars: music.bars.map((frame) => ({ ...timing.bars[0], frame, sec: frame / timing.fps })),
};

const DRAFT_AT = music.bars[0];
const TERMINAL_AT = music.bars[3];
const SHEET_AT = music.bars[5];
/** Local to the sheet scene: the thumbnails switch to the repaired version. */
const REPAIR = music.bars[8] - SHEET_AT;

const COMMAND = `pnpm audit:video ${laudo.rascunho.target}`;
const TYPE_FROM = 12;
const ENTER = 44;
const typedAt = (i: number) => TYPE_FROM + Math.round((i / COMMAND.length) * (ENTER - 6 - TYPE_FROM));
const PROBLEM_AT = [60, 71, 82];

/** Sheet-local frames when each finding is pointed at. */
const POINT_AT = [26, 80, 130];
const CLEAN_AT = REPAIR + 44;

const SOUNDS = [
  cue("whoosh", 0.8)(DRAFT_AT - 4),
  cue("whoosh", 0.7)(TERMINAL_AT - 4),
  ...thinKeys([...COMMAND].map((_, i) => TERMINAL_AT + typedAt(i))).map(cue("key")),
  cue("click")(TERMINAL_AT + ENTER),
  ...PROBLEM_AT.map((at) => cue("pop", 0.7)(TERMINAL_AT + at)),
  ...POINT_AT.map((at) => cue("pop", 0.8)(SHEET_AT + at)),
  cue("whoosh", 0.6)(SHEET_AT + REPAIR),
  cue("chime")(SHEET_AT + CLEAN_AT),
];

const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** Terminal and contact sheet are dark in real life; built from the brand's own ink. */
const dark: BrandTokens = {
  ...brand,
  mode: "dark",
  colors: {
    ...brand.colors,
    surface: brand.colors.textPrimary,
    textPrimary: brand.colors.background,
    textSecondary: "rgba(255, 255, 255, 0.62)",
  },
};

export const LaudoVideo: React.FC = () => {
  const pulse = useBeatPulse(heard);
  return (
    <Stage brand={brand} grid={false} pulse={pulse * 0.5}>
      <AudioBed
        src="projects/example/starter-song.mp3"
        volume={MUSIC_VOLUME}
        fadeInFrames={6}
        fadeOutFrames={18}
        fit={music}
      />
      <SfxTrack cues={SOUNDS} musicDb={musicDb} />
      <TransitionSeries>
        <TransitionSeries.Sequence name="Tese" durationInFrames={DRAFT_AT + X}>
          <TeseScene />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={zoomBlur({ direction: "in", maxBlur: 16 })}
          timing={linearTiming({ durationInFrames: X })}
        />
        <TransitionSeries.Sequence name="Rascunho" durationInFrames={TERMINAL_AT - DRAFT_AT + X}>
          <RascunhoScene />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={whipPan({ direction: "left" })}
          timing={linearTiming({ durationInFrames: X })}
        />
        <TransitionSeries.Sequence name="Medição" durationInFrames={SHEET_AT - TERMINAL_AT + X}>
          <MedicaoScene />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={zoomBlur({ direction: "out", maxBlur: 14 })}
          timing={linearTiming({ durationInFrames: X })}
        />
        <TransitionSeries.Sequence name="Folha" durationInFrames={OUTRO_AT - SHEET_AT + X}>
          <FolhaScene />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition
          presentation={blurDissolve()}
          timing={linearTiming({ durationInFrames: X })}
        />
        <TransitionSeries.Sequence name="Fecho" durationInFrames={LAUDO_DURATION - OUTRO_AT}>
          <OutroCard
            brand={brand}
            headline="Meça antes de publicar."
            subline="Um comando aponta o defeito e o segundo em que ele acontece."
            ctaUrl="pnpm audit:video"
          />
        </TransitionSeries.Sequence>
      </TransitionSeries>
    </Stage>
  );
};

const TeseScene: React.FC = () => {
  const { pick } = useFormat();
  return (
    <CameraRig
      stops={[
        { at: 0, scale: 1 },
        { at: DRAFT_AT + X, scale: 1.05, easing: Easing.linear },
      ]}
    >
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: pick(36, 44) }}>
        <FeatureBadge brand={brand} label="Launch Studio" delay={-20} />
        <KineticHeadline
          brand={brand}
          text="Assistir não é revisar."
          highlight="revisar"
          reveal="mask"
          delay={-24}
          fontSize={pick(156, 148)}
          maxWidth={pick(1300, 952)}
        />
      </AbsoluteFill>
    </CameraRig>
  );
};

/**
 * Centred window that starts below the caption. The slow push moves the whole window:
 * inside it, the same push would crop the labels that sit on the sheet's edges.
 */
const Window: React.FC<{
  look: BrandTokens;
  width: number;
  height: number;
  top: number;
  url: string;
  /** Scene length: the push lasts as long as the window is on screen */
  until: number;
  children: ReactNode;
}> = ({ look, width, height, top, url, until, children }) => (
  <CameraRig
    stops={[
      { at: 0, scale: 1 },
      { at: until, scale: 1.03, easing: Easing.linear },
    ]}
  >
    <div style={{ position: "absolute", left: `calc(50% - ${width / 2}px)`, top }}>
      <DeviceFrame brand={look} width={width} height={height} url={url} tilt>
        {children}
      </DeviceFrame>
    </div>
  </CameraRig>
);

const Miniature: React.FC<{ width: number; children: ReactNode }> = ({ width, children }) => {
  const scale = width / RASCUNHO_SIZE.width;
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width,
        height: RASCUNHO_SIZE.height * scale,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          position: "relative",
          ...RASCUNHO_SIZE,
          transform: `scale(${scale})`,
          transformOrigin: "0 0",
        }}
      >
        {children}
      </div>
    </div>
  );
};

const PLAY_FROM = 8;

const RascunhoScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { pick, safe } = useFormat();
  const width = pick(1460, 980);
  const picture = (width * RASCUNHO_SIZE.height) / RASCUNHO_SIZE.width;
  const bar = pick(10, 12);
  const played = interpolate(frame, [PLAY_FROM, PLAY_FROM + RASCUNHO_DURATION], [0, 1], CLAMP);

  return (
    <AbsoluteFill>
      <CaptionTrack
        brand={brand}
        beats={[
          { text: "Você assiste ao rascunho. Parece pronto.", from: 8 },
          { text: "Viu os três defeitos?", from: 112 },
        ]}
      />
      <Window
        look={brand}
        width={width}
        height={picture + bar + 46}
        top={pick(140, safe.top + 410)}
        url={laudo.rascunho.target}
        until={TERMINAL_AT - DRAFT_AT + X}
      >
        <Sequence from={PLAY_FROM} layout="none">
          <Miniature width={width}>
            <Rascunho />
          </Miniature>
        </Sequence>
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            height: bar,
            backgroundColor: brand.colors.border,
          }}
        >
          <div
            style={{
              width: `${played * 100}%`,
              height: "100%",
              backgroundColor: brand.colors.textPrimary,
            }}
          />
        </div>
      </Window>
    </AbsoluteFill>
  );
};

/** Keeps a range such as "1.9–2.47s" on one line. */
const unbroken = (text: string) => text.replaceAll("–", "\u2060–\u2060");

const severityColor = (severity: string) =>
  severity === "blocker" ? brand.colors.primaryAccent : brand.colors.warning;

const MedicaoScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { pick, safe } = useFormat();
  const typed = [...COMMAND].filter((_, i) => frame >= typedAt(i)).length;
  const { target, frames, durationSec, fps, problems } = laudo.rascunho;

  const line = (at: number, key: string, content: ReactNode, marginTop = 0) => {
    const shown = interpolate(frame, [at, at + 5], [0, 1], CLAMP);
    return (
      <div
        key={key}
        style={{ marginTop, opacity: shown, transform: `translateX(${(1 - shown) * -16}px)` }}
      >
        {content}
      </div>
    );
  };

  return (
    <AbsoluteFill>
      <CaptionTrack
        brand={brand}
        beats={[{ text: "O comando compara quadro por quadro.", from: 8 }]}
      />
      <Window
        look={dark}
        width={pick(1560, 980)}
        height={pick(800, 1080)}
        top={pick(160, safe.top + 210)}
        url="launch-studio"
        until={SHEET_AT - TERMINAL_AT + X}
      >
        <div
          style={{
            padding: pick("52px 60px", "48px 44px"),
            fontFamily: brand.fonts.mono,
            fontSize: pick(35, 35),
            lineHeight: 1.42,
            color: dark.colors.textPrimary,
          }}
        >
          <div>
            <span style={{ color: brand.colors.primaryAccent }}>$ </span>
            {COMMAND.slice(0, typed)}
            {frame < ENTER && (
              <span
                style={{
                  display: "inline-block",
                  width: 18,
                  height: 38,
                  verticalAlign: "-7px",
                  backgroundColor: dark.colors.textPrimary,
                }}
              />
            )}
          </div>
          {line(
            ENTER + 5,
            "summary",
            <span style={{ color: dark.colors.textSecondary }}>
              {`${target}: ${frames} frames, ${durationSec}s at ${fps} fps`}
            </span>,
            34,
          )}
          {line(ENTER + 10, "title", "Measured problems:", 34)}
          {problems.map((problem, i) =>
            line(
              PROBLEM_AT[i],
              problem.message,
              <>
                <span style={{ color: severityColor(problem.severity) }}>
                  [{problem.severity}]
                </span>{" "}
                {unbroken(problem.message)}
              </>,
              20,
            ),
          )}
        </div>
      </Window>
    </AbsoluteFill>
  );
};

// The frames the command puts on its contact sheet for a 180-frame video.
const SHEET_FRAMES = [
  ...Array.from({ length: RASCUNHO_DURATION / 15 }, (_, i) => i * 15),
  RASCUNHO_DURATION - 1,
];
const GAP = 8;
const LABEL = 28;

const useSheetLayout = () => {
  const { pick } = useFormat();
  const columns = pick(4, 3);
  const thumb = pick(300, 316);
  const picture = (thumb * RASCUNHO_SIZE.height) / RASCUNHO_SIZE.width;
  const rows = Math.ceil(SHEET_FRAMES.length / columns);
  const cell = (i: number) => ({
    x: GAP + (i % columns) * (thumb + GAP),
    y: GAP + Math.floor(i / columns) * (picture + LABEL + GAP),
  });
  /** Pictures `from` to `to`, which must sit on the same row. */
  const region = (from: number, to: number) => ({
    x: cell(from).x,
    y: cell(from).y + LABEL,
    width: cell(to).x - cell(from).x + thumb,
    height: picture,
  });
  const last = cell(SHEET_FRAMES.length - 1);
  const width = columns * (thumb + GAP) + GAP;
  return {
    thumb,
    picture,
    cell,
    region,
    width,
    height: rows * (picture + LABEL + GAP) + GAP,
    /** Empty cells after the last picture: the finding is printed there. */
    free: {
      x: last.x + thumb + GAP * 4,
      y: last.y + LABEL,
      width: width - last.x - thumb - GAP * 7,
      height: picture,
    },
  };
};

const FolhaScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { pick, safe } = useFormat();
  const l = useSheetLayout();
  // f0–f15 empty, f60 empty, and two neighbours from the stretch where nothing moves.
  const still = pick([8, 9], [7, 8]);
  const regions = [l.region(0, 1), l.region(4, 4), l.region(still[0], still[1])];

  return (
    <AbsoluteFill>
      <CaptionTrack
        brand={brand}
        beats={[
          { text: "Abre no vazio: a miniatura sai em branco.", from: 12 },
          { text: "No meio, a tela fica sem nada.", from: POINT_AT[1] - 12 },
          { text: "Depois, quase dois segundos parados.", from: POINT_AT[2] - 12 },
          { text: "Conserte os três e meça de novo.", from: REPAIR },
        ]}
      />
      <Window
        look={dark}
        width={l.width}
        height={l.height + 46}
        top={pick(140, safe.top + 210)}
        url="sheet-1.png"
        until={OUTRO_AT - SHEET_AT + X}
      >
        {SHEET_FRAMES.map((f, i) => (
          <Thumb key={f} index={i} source={f} />
        ))}
        <Spotlight
          brand={brand}
          stops={regions.map((region, i) => ({ at: POINT_AT[i], ...region }))}
          to={REPAIR + 4}
          dim={0.5}
          radius={6}
          padding={4}
        />
        <Readout />
      </Window>
    </AbsoluteFill>
  );
};

const Thumb: React.FC<{ index: number; source: number }> = ({ index, source }) => {
  const frame = useCurrentFrame();
  const l = useSheetLayout();
  const { x, y } = l.cell(index);
  // The repair runs through the sheet in the order the video plays.
  const start = REPAIR + 4 + index * 2.4;
  const repaired = interpolate(frame, [start, start + 14], [0, 1], {
    ...CLAMP,
    easing: CAMERA_EASE,
  });
  return (
    <div style={{ position: "absolute", left: x, top: y, width: l.thumb }}>
      <div
        style={{
          height: LABEL,
          fontFamily: brand.fonts.mono,
          fontSize: 20,
          lineHeight: `${LABEL}px`,
          color: dark.colors.textPrimary,
        }}
      >
        {`f${source} ${(source / 30).toFixed(1)}s`}
      </div>
      <div style={{ position: "relative", height: l.picture }}>
        {repaired < 1 && (
          <Miniature width={l.thumb}>
            <Freeze frame={source}>
              <Rascunho />
            </Freeze>
          </Miniature>
        )}
        {repaired > 0 && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              clipPath: `inset(0 ${(1 - repaired) * 100}% 0 0)`,
            }}
          >
            <Miniature width={l.thumb}>
              <Freeze frame={source}>
                <Rascunho corrigido />
              </Freeze>
            </Miniature>
          </div>
        )}
      </div>
    </div>
  );
};

/** The command's own words for what is being pointed at. */
const Readout: React.FC = () => {
  const frame = useCurrentFrame();
  const { pick } = useFormat();
  const { free } = useSheetLayout();
  const lines = [
    ...laudo.rascunho.problems.map((problem, i) => ({
      from: POINT_AT[i] - 6,
      to: i < 2 ? POINT_AT[i + 1] - 8 : REPAIR,
      text: problem.message.split(/\.\s|\.$/)[0],
      color: severityColor(problem.severity),
    })),
    {
      from: CLEAN_AT,
      to: Infinity,
      // What the command prints when `problems` is empty.
      text: laudo.corrigido.problems.length === 0 ? "No measured problems." : "",
      color: brand.colors.success,
    },
  ];
  const line = lines.find(({ from, to }) => frame >= from && frame < to);
  if (!line) return null;
  const enter = interpolate(frame, [line.from, line.from + 8], [0, 1], {
    ...CLAMP,
    easing: CAMERA_EASE,
  });
  return (
    <div
      style={{
        position: "absolute",
        left: free.x,
        top: free.y,
        width: free.width,
        height: free.height,
        display: "flex",
        alignItems: "center",
        gap: 24,
        fontFamily: brand.fonts.mono,
        fontSize: pick(38, 34),
        fontWeight: 600,
        lineHeight: 1.3,
        color: dark.colors.textPrimary,
        opacity: enter,
        transform: `translateY(${(1 - enter) * 14}px)`,
      }}
    >
      <span
        style={{ width: 8, height: "56%", borderRadius: 8, flexShrink: 0, backgroundColor: line.color }}
      />
      {unbroken(line.text)}
    </div>
  );
};
