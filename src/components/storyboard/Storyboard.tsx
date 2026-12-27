import { linearTiming, TransitionSeries } from "@remotion/transitions";
import { useEffect, useMemo, useState } from "react";
import { AbsoluteFill, Audio, Composition, continueRender, delayRender, Img, interpolate, interpolateColors, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import timing from "../../../public/projects/example/starter-song.timing.json";
import { AudioBed, type DuckingRange, duckAt } from "../../kit/AudioBed";
import { fitMusic } from "../../kit/beats";
import { useFormat } from "../../kit/format";
import { KineticHeadline } from "../../kit/KineticHeadline";
import { springProgress } from "../../kit/motion";
import { SfxTrack } from "../../kit/sfx";
import { Stage } from "../../kit/Stage";
import { blurDissolve, whipPan, zoomBlur } from "../../kit/transitions";
import { type Look, lookOf } from "./look";
import { planShots, pointAt, type Shot, soundCues } from "./plan";
import { isPhone, pageSize, ScreenShot } from "./Screen";
import { FPS } from "./schema.mjs";
import type { FrameStep, Narration, Scene, ScreenScene, StoryboardProps } from "./types";

const MUSIC_VOLUME = 0.5;
/** With a narrator the music sits lower, and about 14 LU under the voice while it speaks. */
const MUSIC_WITH_VOICE = 0.34;
const MUSIC_UNDER_VOICE = 0.14;
/** Song time of the built-in song's last hit, in seconds. It lands on the ending. */
const SONG_ENDING = 37;

const presentation = (into: Scene["into"]) => (into === "zoom" ? zoomBlur() : into === "whip" ? whipPan({ direction: "left" }) : blurDissolve());

interface SceneProps<T extends Scene = Scene> {
  scene: T;
  shot: Shot;
  look: Look;
  props: StoryboardProps;
  first: boolean;
  captions: ScreenScene["captions"];
}

/** Height a line of captions takes from what is above it. */
const useCaptionSpace = (captions: ScreenScene["captions"]) => useFormat().pick(74, 170) * Math.min(1, captions.length);

const Centered: React.FC<{ children: React.ReactNode; gap: number; space: number }> = ({ children, gap, space }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const { safe } = useFormat();
  return (
    <AbsoluteFill
      style={{
        alignItems: "center",
        justifyContent: "center",
        gap,
        padding: `${safe.top}px ${safe.x}px ${safe.top + space}px`,
        textAlign: "center",
        transform: `scale(${interpolate(frame, [0, durationInFrames], [1, 1.04]).toFixed(5)})`,
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

const Logo: React.FC<{ look: Look; height: number; delay: number }> = ({ look, height, delay }) => {
  const frame = useCurrentFrame();
  const enter = springProgress(frame, FPS, delay, "smooth");
  if (!look.logo) return null;
  return <Img src={look.logo} style={{ height, maxWidth: height * 7, objectFit: "contain", opacity: enter, transform: `scale(${interpolate(enter, [0, 1], [0.9, 1])})` }} />;
};

const TitleScene: React.FC<SceneProps<Extract<Scene, { type: "title" }>>> = ({ scene, shot, look, first, captions }) => {
  const { pick } = useFormat();
  const frame = useCurrentFrame();
  const space = useCaptionSpace(captions);
  // The first frame is the thumbnail in every feed, so its words are already there.
  const delay = first ? -40 : shot.lead - 4;
  const long = scene.text.length > 34;
  return (
    <Centered gap={pick(28, 36)} space={space}>
      {scene.logo && <Logo look={look} height={pick(84, 110)} delay={delay} />}
      {scene.above && (
        <div style={{ fontFamily: look.tokens.fonts.body, fontWeight: 500, fontSize: pick(38, 44), color: look.tokens.colors.textSecondary, opacity: springProgress(frame, FPS, delay, "smooth") }}>{scene.above}</div>
      )}
      <KineticHeadline brand={look.tokens} text={scene.text} highlight={look.primaryIsReadable ? scene.highlight : undefined} delay={delay} fontSize={long ? pick(112, 104) : pick(138, 124)} />
    </Centered>
  );
};

/** One title at a time in full color. The ones already read step back. */
const PointsScene: React.FC<SceneProps<Extract<Scene, { type: "points" }>>> = ({ scene, shot, look, captions }) => {
  const frame = useCurrentFrame() - shot.lead;
  const { pick, safe } = useFormat();
  const space = useCaptionSpace(captions);
  const { colors, fonts } = look.tokens;
  const at = scene.points.map((_, i) => pointAt(i, scene.points.length, scene.seconds));
  return (
    <AbsoluteFill style={{ justifyContent: "center", gap: pick(44, 64), padding: `${safe.top}px ${pick(200, safe.x)}px ${safe.top + space}px` }}>
      {scene.points.map((point, i) => {
        const enter = springProgress(frame, FPS, at[i], "smooth");
        const next = at[i + 1] ?? Infinity;
        const past = Number.isFinite(next) ? interpolate(frame, [next, next + 10], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 0;
        return (
          <div key={point.title} style={{ opacity: enter, transform: `translateY(${((1 - enter) * 34).toFixed(2)}px)` }}>
            <div style={{ fontFamily: fonts.display, fontWeight: 700, fontSize: pick(108, 96), lineHeight: 1.08, letterSpacing: "-0.03em", textWrap: "balance", color: interpolateColors(past, [0, 1], [colors.textPrimary, colors.textSecondary]) }}>{point.title}</div>
            {point.detail && <div style={{ marginTop: 10, fontFamily: fonts.body, fontSize: pick(42, 46), lineHeight: 1.35, textWrap: "balance", color: colors.textSecondary }}>{point.detail}</div>}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

const OutroScene: React.FC<SceneProps<Extract<Scene, { type: "outro" }>>> = ({ scene, shot, look, captions }) => {
  const frame = useCurrentFrame();
  const { pick } = useFormat();
  const space = useCaptionSpace(captions);
  const { colors, fonts } = look.tokens;
  const action = scene.action ?? look.tokens.url;
  const enter = springProgress(frame, FPS, shot.lead + 16, "smooth");
  return (
    <Centered gap={pick(36, 48)} space={space}>
      <Logo look={look} height={pick(96, 128)} delay={shot.lead - 6} />
      <KineticHeadline brand={look.tokens} text={scene.headline} delay={shot.lead} fontSize={pick(104, 104)} />
      {action && (
        <div
          style={{
            padding: pick("18px 40px", "24px 48px"),
            borderRadius: 999,
            backgroundColor: colors.primary,
            color: look.onPrimary,
            fontFamily: fonts.body,
            fontWeight: 600,
            fontSize: pick(36, 44),
            opacity: enter,
            transform: `translateY(${((1 - enter) * 20).toFixed(2)}px)`,
          }}
        >
          {action}
        </div>
      )}
    </Centered>
  );
};

const Caption: React.FC<{ look: Look; captions: ScreenScene["captions"]; lead: number; duration: number }> = ({ look, captions, lead, duration }) => {
  const frame = useCurrentFrame();
  const { pick, safe } = useFormat();
  const sorted = [...captions].sort((a, b) => a.at - b.at).map((caption) => ({ ...caption, from: lead + Math.round(caption.at * FPS) }));
  const index = sorted.filter(({ from }) => frame >= from).length - 1;
  if (index === -1) return null;
  const enter = springProgress(frame, FPS, sorted[index].from, "crisp");
  const end = sorted[index + 1]?.from ?? duration;
  const leave = interpolate(frame, [end - 6, end], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", left: safe.x, right: safe.x, bottom: pick(48, safe.bottom), display: "flex", justifyContent: "center", opacity: Math.min(enter, sorted[index + 1] ? leave : 1), transform: `translateY(${((1 - enter) * 18).toFixed(2)}px)` }}>
      <div style={{ maxWidth: pick(1300, 920), padding: pick("18px 34px", "24px 40px"), borderRadius: 20, backgroundColor: "rgba(17,19,24,0.92)", color: "#ffffff", fontFamily: look.tokens.fonts.body, fontWeight: 500, fontSize: pick(36, 46), lineHeight: 1.3, textAlign: "center", textWrap: "balance", boxShadow: "0 0 0 1px rgba(255,255,255,0.12), 0 18px 44px rgba(0,0,0,0.24)" }}>
        {sorted[index].text}
      </div>
    </div>
  );
};

const ScreenSceneView: React.FC<SceneProps<ScreenScene>> = ({ scene, shot, look, props, first, captions }) => {
  const { pick, safe, width, height, vertical } = useFormat();
  const space = useCaptionSpace(captions);
  const screen = props.storyboard.screens.find(({ id }) => id === scene.screen);
  const steps = useMemo<FrameStep[]>(() => scene.steps.map((step) => ({ ...step, at: shot.lead + Math.round(step.at * FPS) })), [scene.steps, shot.lead]);
  if (!screen) return null;
  const phone = isPhone(pageSize(screen, vertical, screen.image ? props.pictures[screen.image] : undefined));
  // A phone leaves room beside it in a wide video, so the headline goes there.
  const beside = Boolean(scene.headline) && phone && !vertical;
  const captionSpace = phone && !vertical ? 0 : space;
  const delay = first ? -40 : 0;
  const headlineSpace = scene.headline && !beside ? pick(150, 210) : 0;
  const room = {
    width: beside ? 760 : width - pick(200, 80),
    height: height - pick(96, safe.top + safe.bottom) - headlineSpace - captionSpace,
  };
  return (
    <AbsoluteFill>
      <AbsoluteFill
        style={{
          flexDirection: beside ? "row" : "column",
          alignItems: "center",
          justifyContent: "center",
          gap: beside ? 120 : pick(32, 44),
          paddingTop: pick(0, safe.top),
          paddingBottom: pick(0, safe.bottom) + captionSpace,
        }}
      >
        {scene.headline && (
          <KineticHeadline brand={look.tokens} text={scene.headline} delay={first ? -40 : shot.lead - 4} align={beside ? "left" : "center"} fontSize={beside ? 100 : pick(72, 84)} maxWidth={beside ? 720 : undefined} />
        )}
        <ScreenShot props={props} screen={screen} tokens={look.tokens} steps={steps} room={room} duration={shot.mounted} delay={delay} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const SceneBody: React.FC<SceneProps> = (all) => {
  const { scene } = all;
  if (scene.type === "title") return <TitleScene {...all} scene={scene} />;
  if (scene.type === "points") return <PointsScene {...all} scene={scene} />;
  if (scene.type === "outro") return <OutroScene {...all} scene={scene} />;
  return <ScreenSceneView {...all} scene={scene} />;
};

const SceneView: React.FC<Omit<SceneProps, "captions"> & { spoken?: Narration["lines"][number] }> = ({ spoken, ...all }) => {
  const { scene, shot, look, first } = all;
  const own = scene.type === "screen" ? scene.captions : [];
  const captions = own.length || !spoken?.captioned ? own : spoken.phrases;
  // A caption of the first scene is already there in the thumbnail. One that is spoken waits for its words.
  const lead = first && own.length ? -20 : shot.lead;
  return (
    <>
      <SceneBody {...all} captions={captions} />
      {captions.length > 0 && <Caption look={look} captions={captions} lead={lead} duration={shot.mounted} />}
    </>
  );
};

const Sound: React.FC<{ props: StoryboardProps; shots: Shot[] }> = ({ props, shots }) => {
  const { music } = props.storyboard;
  const { lines, musicGain } = props.narration;
  const { durationInFrames } = useVideoConfig();
  const said = useMemo(() => lines.map((line) => ({ ...line, from: shots[line.scene].start + Math.round(line.at * FPS) })), [lines, shots]);
  /** Music that comes back for less than a second only pumps, so close lines count as one. */
  const speech = useMemo(
    () =>
      said.reduce<DuckingRange[]>((all, { from, seconds }) => {
        const to = from + Math.round(seconds * FPS);
        const last = all.at(-1);
        return last && from - last.to < FPS ? [...all.slice(0, -1), { ...last, to }] : [...all, { from, to }];
      }, []),
    [said],
  );
  const [volume, under] = lines.length ? [MUSIC_WITH_VOICE, MUSIC_UNDER_VOICE] : [MUSIC_VOLUME, MUSIC_VOLUME];
  const last = shots[shots.length - 1];
  const fit = useMemo(() => fitMusic(timing, { endingSec: SONG_ENDING, landAt: last.scene.type === "outro" ? last.start : durationInFrames - 45, fps: FPS }), [last, durationInFrames]);
  const musicDb = (frame: number) => fit.levelDb(frame) + 20 * Math.log10(volume);
  return (
    <>
      {music === "studio" && <AudioBed src="projects/example/starter-song.mp3" volume={volume} duckVolume={under} duckingRanges={speech} fit={fit} fadeInFrames={8} fadeOutFrames={45} />}
      {!["studio", "none"].includes(music) && (
        <Audio src={props.filesUrl + encodeURIComponent(music)} volume={(f) => musicGain * (volume + (under - volume) * duckAt(f, speech)) * interpolate(f, [0, 8, durationInFrames - 45, durationInFrames], [0, 1, 1, 0])} />
      )}
      {said.map(({ src, from }) => (
        <Sequence key={src} name="Voice" from={from} layout="none">
          <Audio src={src} />
        </Sequence>
      ))}
      <SfxTrack cues={soundCues(shots)} musicDb={music === "studio" ? musicDb : undefined} />
    </>
  );
};

/** Waits for the brand's fonts, so no frame renders in a fallback font. */
const useFonts = (css: string, families: string[]) => {
  const [handle] = useState(() => delayRender("Loading the brand's fonts"));
  useEffect(() => {
    const style = document.createElement("style");
    style.textContent = css;
    document.head.append(style);
    const loads = families.flatMap((family) => [500, 700].map((weight) => document.fonts.load(`${weight} 80px "${family}"`)));
    Promise.allSettled(loads).then((results) => {
      if (results.some(({ status }) => status === "rejected")) console.warn("[storyboard] A font of the brand did not load, so the video uses a standard font");
      continueRender(handle);
    });
    return () => style.remove();
  }, [css, families, handle]);
};

const Film: React.FC<StoryboardProps> = (props) => {
  const { storyboard, filesUrl, fontCss } = props;
  const { brand, scenes, backdrop } = storyboard;
  const families = useMemo(() => [brand.headingFont, brand.bodyFont], [brand.headingFont, brand.bodyFont]);
  useFonts(fontCss, families);
  const look = useMemo(() => lookOf(brand, (name) => filesUrl + encodeURIComponent(name)), [brand, filesUrl]);
  const { shots } = useMemo(() => planShots(scenes), [scenes]);
  return (
    <Stage brand={look.tokens} glow={backdrop !== "plain"} grid={backdrop === "grid"} vignette={backdrop !== "plain"} grain={backdrop !== "plain"}>
      <Sound props={props} shots={shots} />
      <TransitionSeries>
        {shots.flatMap((shot, i) => [
          shot.transition > 0 && <TransitionSeries.Transition key={`into-${i}`} timing={linearTiming({ durationInFrames: shot.transition })} presentation={presentation(shot.scene.into) as ReturnType<typeof blurDissolve>} />,
          <TransitionSeries.Sequence key={`scene-${i}`} durationInFrames={shot.mounted}>
            <SceneView scene={shot.scene} shot={shot} look={look} props={props} first={i === 0} spoken={props.narration.lines.find(({ scene }) => scene === i)} />
          </TransitionSeries.Sequence>,
        ])}
      </TransitionSeries>
    </Stage>
  );
};

/** Shown in Remotion Studio, and replaced by the saved plan's props in every render. */
const SAMPLE: StoryboardProps = {
  format: "16:9",
  fontCss: "",
  filesUrl: "http://127.0.0.1/",
  pictures: {},
  tailwindCss: {},
  narration: { lines: [], musicGain: 1 },
  storyboard: {
    title: "Sample",
    brand: { name: "Sample", mode: "light", colors: { primary: "#d8431a", background: "#ffffff", surface: "#ffffff", text: "#1c1917", mutedText: "#6f6964" }, headingFont: "Inter", bodyFont: "Inter", fontFiles: [], logoHasName: false, foundIn: ["sample"] },
    css: "",
    screens: [],
    scenes: [
      { type: "title", seconds: 3, into: "cut", text: "A video written as data", logo: false },
      { type: "outro", seconds: 3, into: "dissolve", headline: "The end" },
    ],
    backdrop: "glow",
    music: "studio",
  },
};

export const StoryboardRoot: React.FC = () => (
  <Composition
    id="Storyboard"
    component={Film}
    fps={FPS}
    width={1920}
    height={1080}
    durationInFrames={180}
    defaultProps={SAMPLE}
    calculateMetadata={({ props }) => ({
      durationInFrames: planShots(props.storyboard.scenes).durationInFrames,
      ...(props.format === "9:16" ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 }),
    })}
  />
);
