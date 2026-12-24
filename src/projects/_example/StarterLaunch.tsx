import { linearTiming, TransitionSeries } from "@remotion/transitions";
import { Check, FileImage, FileVideo, MonitorPlay } from "lucide-react";
import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import timing from "../../../public/projects/example/starter-song.timing.json";
import { launchStudioBrand as brand } from "../../brands/launch-studio";
import {
  AudioBed,
  blurDissolve,
  CAMERA_EASE,
  CameraRig,
  CaptionTrack,
  cue,
  CursorLayer,
  DeviceFrame,
  FeatureBadge,
  fitMusic,
  KineticHeadline,
  OutroCard,
  SfxTrack,
  Spotlight,
  springProgress,
  Stage,
  useFormat,
  whipPan,
  zoomBlur,
} from "../../kit";

/**
 * Reference composition for the kit. It is one component for two registrations (16:9 and
 * 9:16), it is cut to the music, and every sound reads the same beat as the picture.
 *
 *  1. Hook       the promise in one line, readable from frame 0
 *  2. Export     click, camera, progress, spotlight on the results
 *  3. Formats    the same scene turning from 16:9 into 9:16
 *  4. Outro      lands on the song's last hit
 */
const X = 12; // transition length
const OUTRO_AT = 380;
const OUTRO_DUR = 120;
export const STARTER_LAUNCH_DURATION = OUTRO_AT + OUTRO_DUR;

const MUSIC_VOLUME = 0.31;
// 37 s is the song's last hit. Bars land on 50, 110, 170, 230, 290 and 350.
const music = fitMusic(timing, { endingSec: 37, landAt: OUTRO_AT, jumpNear: 230 });
const musicDb = (frame: number) =>
  music.levelDb(frame) + 20 * Math.log10(MUSIC_VOLUME);

const [EXPORT_AT, CLICK_BAR, RESULT_BAR, FORMATS_AT, TURN_BAR] = music.bars;

const CLICK = CLICK_BAR - EXPORT_AT;
const RESULT = RESULT_BAR - EXPORT_AT;
const TURN = TURN_BAR - FORMATS_AT;

const FILES = [
  { name: "Master", detail: "1080p, with sound", Icon: FileVideo, done: CLICK + 34 },
  { name: "Changelog", detail: "720p, muted", Icon: MonitorPlay, done: CLICK + 44 },
  { name: "Poster", detail: "PNG", Icon: FileImage, done: CLICK + 54 },
];

const SOUNDS = [
  cue("whoosh", 0.8)(EXPORT_AT - 4),
  cue("click")(CLICK_BAR),
  ...FILES.map((f) => cue("pop", 0.7)(EXPORT_AT + f.done)),
  cue("whoosh")(FORMATS_AT - 4),
  cue("pop", 0.8)(TURN_BAR),
  cue("chime")(OUTRO_AT + 8),
];

export const StarterLaunch: React.FC = () => (
  <Stage brand={brand} grid={false}>
    <AudioBed
      src="projects/example/starter-song.mp3"
      volume={MUSIC_VOLUME}
      fadeInFrames={6}
      fadeOutFrames={18}
      fit={music}
    />
    <SfxTrack cues={SOUNDS} musicDb={musicDb} />
    <TransitionSeries>
      <TransitionSeries.Sequence name="Hook" durationInFrames={EXPORT_AT + X}>
        <HookScene />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition
        presentation={zoomBlur({ direction: "in", maxBlur: 16 })}
        timing={linearTiming({ durationInFrames: X })}
      />
      <TransitionSeries.Sequence
        name="Export"
        durationInFrames={FORMATS_AT - EXPORT_AT + X}
      >
        <ExportScene />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition
        presentation={whipPan({ direction: "left" })}
        timing={linearTiming({ durationInFrames: X })}
      />
      <TransitionSeries.Sequence
        name="Formats"
        durationInFrames={OUTRO_AT - FORMATS_AT + X}
      >
        <FormatsScene />
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition
        presentation={blurDissolve()}
        timing={linearTiming({ durationInFrames: X })}
      />
      <TransitionSeries.Sequence name="Outro" durationInFrames={OUTRO_DUR}>
        <OutroCard
          brand={brand}
          headline="Made for every launch."
          subline="Ask your agent to change scenes, timing or copy."
        />
      </TransitionSeries.Sequence>
    </TransitionSeries>
  </Stage>
);

const HookScene: React.FC = () => {
  const { pick } = useFormat();
  return (
    // A slow push keeps the title alive after the words have landed.
    <CameraRig
      stops={[
        { at: 0, scale: 1 },
        { at: EXPORT_AT + X, scale: 1.05, easing: Easing.linear },
      ]}
    >
      <AbsoluteFill
        style={{
          alignItems: "center",
          justifyContent: "center",
          gap: pick(36, 44),
        }}
      >
        <FeatureBadge brand={brand} label="Launch Studio" delay={-20} />
        <KineticHeadline
          brand={brand}
          text="Launch videos, edited by your agent"
          highlight="your agent"
          reveal="mask"
          delay={-24}
          fontSize={pick(136, 116)}
          maxWidth={pick(1500, 952)}
        />
      </AbsoluteFill>
    </CameraRig>
  );
};

/** Layout of the export window, in window pixels: the cursor, camera and light all read it. */
const useExportLayout = () => {
  const { pick } = useFormat();
  const width = pick(1560, 980);
  const height = pick(850, 1200);
  const content = height - 46;
  const pad = pick(56, 48);
  const button = { width: pick(230, 250), height: pick(80, 92) };
  const rowHeight = pick(160, 246);
  const rowGap = pick(22, 28);
  const rowsTop = pick(206, 270);
  return {
    width,
    height,
    content,
    pad,
    button: { ...button, x: width - pad - button.width, y: pick(56, 64) },
    row: (i: number) => ({
      x: pad,
      y: rowsTop + i * (rowHeight + rowGap),
      width: width - pad * 2,
      height: rowHeight,
    }),
  };
};

const ExportScene: React.FC = () => {
  const { pick, safe } = useFormat();
  const l = useExportLayout();
  const target = { x: l.button.x + l.button.width * 0.5, y: l.button.y + l.button.height * 0.6 };
  const spot = (i: number, at: number) => ({ at, ...l.row(i) });

  return (
    <AbsoluteFill>
      <CaptionTrack
        brand={brand}
        beats={[
          { text: "Export once.", from: 8 },
          { text: "Get the master, the changelog cut and the poster.", from: RESULT - 14 },
        ]}
      />
      <div
        style={{
          position: "absolute",
          left: `calc(50% - ${l.width / 2}px)`,
          top: pick(148, safe.top + 210),
        }}
      >
        <DeviceFrame brand={brand} width={l.width} height={l.height} url="Export" tilt>
          <CameraRig
            stops={[
              { at: CLICK - 34, scale: 1 },
              {
                at: CLICK - 2,
                scale: pick(1.39, 1.24),
                fx: target.x / l.width,
                fy: target.y / l.content,
              },
              {
                at: CLICK + 10,
                scale: pick(1.39, 1.24),
                fx: target.x / l.width,
                fy: target.y / l.content,
              },
              // Back to the whole window before the results land, then a creep so it stays alive.
              { at: CLICK + 40, scale: 1 },
              {
                at: FORMATS_AT - EXPORT_AT + X,
                scale: 1.035,
                fy: 0.7,
                easing: Easing.linear,
              },
            ]}
          >
            <ExportWindow />
            <Spotlight
              brand={brand}
              stops={[
                spot(0, RESULT),
                spot(1, RESULT + 20),
                spot(2, RESULT + 40),
              ]}
              to={RESULT + 62}
              dim={0.26}
            />
            <CursorLayer
              brand={brand}
              size={pick(40, 52)}
              waypoints={[
                { frame: 16, x: l.width * 0.42, y: l.content * 0.78 },
                { frame: CLICK - 6, ...target },
                { frame: CLICK, ...target, click: true },
              ]}
            />
          </CameraRig>
        </DeviceFrame>
      </div>
    </AbsoluteFill>
  );
};

const ExportWindow: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { pick } = useFormat();
  const l = useExportLayout();
  const press = interpolate(frame, [CLICK, CLICK + 3, CLICK + 9], [1, 0.95, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const label =
    frame < CLICK + 2 ? "Export" : frame < FILES[2].done ? "Exporting" : "Done";
  const idle = label === "Export";

  return (
    <AbsoluteFill style={{ backgroundColor: brand.colors.surface }}>
      <div style={{ position: "absolute", left: l.pad, top: l.button.y - 6 }}>
        <div
          style={{
            fontFamily: brand.fonts.display,
            fontSize: pick(50, 48),
            fontWeight: 700,
            letterSpacing: "-0.03em",
            maxWidth: pick(1000, 600),
            lineHeight: 1.1,
          }}
        >
          Shared boards launch
        </div>
        <div style={{ marginTop: 8, fontSize: pick(28, 32), color: brand.colors.textSecondary }}>
          16 seconds, 1920×1080
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          left: l.button.x,
          top: l.button.y,
          width: l.button.width,
          height: l.button.height,
          borderRadius: 18,
          display: "grid",
          placeItems: "center",
          backgroundColor: idle ? brand.colors.primary : brand.colors.surfaceSubtle,
          color: idle ? "#ffffff" : brand.colors.textSecondary,
          fontSize: pick(30, 34),
          fontWeight: 600,
          transform: `scale(${press})`,
        }}
      >
        {label}
      </div>

      {FILES.map(({ name, detail, Icon, done }, i) => {
        const row = l.row(i);
        const progress = interpolate(frame, [CLICK + 4 + i * 4, done], [0, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
          easing: CAMERA_EASE,
        });
        const tick = springProgress(frame, fps, done, "gentlePop");
        const isDone = frame >= done;
        return (
          <div
            key={name}
            style={{
              position: "absolute",
              left: row.x,
              top: row.y,
              width: row.width,
              height: row.height,
              borderRadius: 20,
              border: `2px solid ${brand.colors.border}`,
              backgroundColor: brand.colors.surface,
              display: "flex",
              alignItems: "center",
              gap: 30,
              padding: `0 ${pick(38, 32)}px`,
            }}
          >
            <Icon
              size={pick(58, 64)}
              strokeWidth={1.7}
              color={isDone ? brand.colors.primary : brand.colors.textSecondary}
            />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: pick(36, 40), fontWeight: 600, letterSpacing: "-0.02em" }}>
                {name}
              </div>
              <div style={{ fontSize: pick(27, 32), color: brand.colors.textSecondary }}>
                {detail}
              </div>
              <div
                style={{
                  marginTop: 14,
                  height: 8,
                  borderRadius: 8,
                  backgroundColor: brand.colors.surfaceSubtle,
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: `${progress * 100}%`,
                    height: "100%",
                    borderRadius: 8,
                    backgroundColor: isDone ? brand.colors.success : brand.colors.primary,
                  }}
                />
              </div>
            </div>
            <div
              style={{
                width: 60,
                height: 60,
                borderRadius: 60,
                display: "grid",
                placeItems: "center",
                backgroundColor: brand.colors.success,
                transform: `scale(${tick})`,
              }}
            >
              <Check size={36} strokeWidth={3} color="#ffffff" />
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

const FormatsScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { pick, safe } = useFormat();
  const turn = springProgress(frame, fps, TURN, "smooth");
  const mix = (a: number, b: number) => a + (b - a) * turn;
  const width = mix(pick(1320, 940), pick(456, 660));
  const height = mix(pick(742, 529), pick(810, 1174));
  const areaTop = pick(150, safe.top + 180);
  const areaHeight = pick(860, 1250);

  return (
    <CameraRig
      stops={[
        { at: 0, scale: 1 },
        { at: OUTRO_AT - FORMATS_AT + X, scale: 1.04, easing: Easing.linear },
      ]}
    >
      <CaptionTrack
        brand={brand}
        beats={[
          { text: "The scene you made for YouTube", from: 6 },
          { text: "becomes a Reel, with nothing rebuilt.", from: TURN - 6 },
        ]}
      />
      <div
        style={{
          position: "absolute",
          top: areaTop + (areaHeight - height) / 2,
          left: `calc(50% - ${width / 2}px)`,
          width,
          height,
          borderRadius: 32,
          overflow: "hidden",
          backgroundColor: brand.colors.primary,
          boxShadow: `0 50px 110px -30px ${brand.colors.primary}99`,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 34,
          padding: 48,
          color: "#ffffff",
          textAlign: "center",
        }}
      >
        <Img
          src={staticFile("brands/launch-studio/logo-mark.svg")}
          style={{ height: pick(110, 130), filter: "brightness(0) invert(1)" }}
        />
        <div
          style={{
            fontFamily: brand.fonts.display,
            fontSize: mix(pick(128, 96), pick(58, 92)),
            fontWeight: 700,
            lineHeight: 1.06,
            letterSpacing: "-0.035em",
            whiteSpace: "nowrap",
          }}
        >
          {/* Fixed break: automatic wrapping would jump while the card turns. */}
          Shared boards
          <br />
          are here
        </div>
        <div style={{ position: "relative", height: 44, width: "100%", fontSize: 34, fontWeight: 600 }}>
          <span style={{ position: "absolute", inset: 0, opacity: 1 - Math.min(1, turn * 2) }}>16:9</span>
          <span style={{ position: "absolute", inset: 0, opacity: Math.max(0, turn * 2 - 1) }}>9:16</span>
        </div>
      </div>
    </CameraRig>
  );
};
