import { Check, Image, Play, VolumeX } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from "remotion";
import timing from "../../../public/projects/example/starter-song.timing.json";
import { launchStudioBrand as brand } from "../../brands/launch-studio";
import {
  AudioBed,
  CAMERA_EASE,
  type CameraStop,
  type CameraTransform,
  cue,
  CursorLayer,
  DeviceFrame,
  FeatureBadge,
  fitMusic,
  KineticHeadline,
  SfxTrack,
  springProgress,
  type SPRINGS,
  Stage,
  useCameraTransform,
  useFormat,
} from "../../kit";

/**
 * Reference video: one component for two registrations (16:9 and 9:16), cut to the music.
 *
 * There are no scenes to cut between. What the orange shape does:
 *
 *  1. Hook       it is the text cursor after "your agent"
 *  2. Export     it lands in the window as the Export button; the click splits it in three
 *  3. Files      it is the picture inside the Master file, and the camera dives into it
 *  4. Formats    it is the scene itself, laid out again from 16:9 to 9:16
 *  5. Outro      it flattens into the bar of the logo, and the triangle launches from it
 *
 * The window lives in a world that the camera moves over. The orange shape is drawn on the
 * screen, at the place the camera says, so it stays sharp however deep the camera goes.
 */
export const STARTER_LAUNCH_FPS = 60;
const FPS = STARTER_LAUNCH_FPS;
const OUTRO_AT = 760;
export const STARTER_LAUNCH_DURATION = OUTRO_AT + 200;

const MUSIC_VOLUME = 0.31;
// 37 s is the song's last hit. Bars land on 100, 220, 340, 460, 580 and 700.
const music = fitMusic(timing, { endingSec: 37, landAt: OUTRO_AT, jumpNear: 460, fps: FPS });
const musicDb = (frame: number) => music.levelDb(frame) + 20 * Math.log10(MUSIC_VOLUME);
const [LAND, CLICK, RESULTS, OPEN, TURN, FLATTEN] = music.bars;
const BEAT = FPS / 2;

/** The files, in reading order. A poster renders faster than a master, so it is done first. */
const FILES = [
  { name: "Master", detail: "1080p, with sound", Icon: Play, done: CLICK + 86 },
  { name: "Changelog", detail: "720p, muted", Icon: VolumeX, done: CLICK + 75 },
  { name: "Poster", detail: "PNG", Icon: Image, done: CLICK + 64 },
].map((file, i) => ({ ...file, named: RESULTS + (i - 1) * BEAT }));
const FALL = 20;
/** The drop for the lowest file leaves first, so no drop crosses another. */
const dropAt = (i: number) => CLICK + 8 + (2 - i) * 7;

const SOUNDS = [
  cue("whoosh", 0.8)(LAND - 26),
  cue("pop", 0.8)(LAND + 4),
  cue("click")(CLICK),
  ...FILES.map((_, i) => cue("pop", 0.45)(dropAt(i) + FALL)),
  ...FILES.map((file) => cue("pop", 0.8)(file.done)),
  cue("whoosh")(OPEN - 34),
  cue("pop", 0.6)(OPEN + 62),
  cue("whoosh")(TURN - 6),
  cue("pop", 0.6)(TURN + 78),
  cue("whoosh", 0.7)(FLATTEN + 14),
  cue("chime")(OUTRO_AT + 2),
];

// ───────────────────────── motion ─────────────────────────

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const ramp = (frame: number, from: number, to: number) =>
  interpolate(frame, [from, to], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
const ease = (frame: number, from: number, to: number) => CAMERA_EASE(ramp(frame, from, to));
const spring = (frame: number, at: number, preset: keyof typeof SPRINGS = "smooth") =>
  springProgress(frame, FPS, at, preset);
/** 0 → 1 → 0, for a squash or a swell that comes back. */
const bump = (frame: number, from: number, to: number) => Math.sin(Math.PI * ramp(frame, from, to));

/**
 * Chrome snaps upright text to whole pixels, which makes a slow camera tick. A turn too small
 * to see switches the snapping off.
 */
const SMOOTH_TEXT = "rotate(0.03deg)";

interface Box {
  /** Centre */
  x: number;
  y: number;
  w: number;
  h: number;
}

const placed = ({ x, y, w, h }: Box): CSSProperties => ({
  position: "absolute",
  left: x - w / 2,
  top: y - h / 2,
  width: w,
  height: h,
});

/**
 * Chrome paints a box on whole pixels too. This one is laid out at eight times its size and
 * scaled back, so it moves in eighths of a pixel. Lengths inside it are multiplied by `FINE`.
 */
const FINE = 8;
const floating = ({ x, y, w, h }: Box): CSSProperties => ({
  position: "absolute",
  left: 0,
  top: 0,
  width: w * FINE,
  height: h * FINE,
  transformOrigin: "0 0",
  transform: `translate(${x - w / 2}px, ${y - h / 2}px) scale(${1 / FINE})`,
});

// ───────────────────────── layout ─────────────────────────

/** Every position both the window and the orange shape need, in world pixels. */
const useLayout = () => {
  const { pick, safe, width, height } = useFormat();
  const win = { w: pick(1560, 952), h: pick(850, 1180), y: pick(148, safe.top + 236) };
  const left = (width - win.w) / 2;
  const top = win.y + 46; // under the window's title bar
  const pad = pick(56, 40);
  const row = { h: pick(168, 252), gap: pick(20, 28), y: pick(200, 260) };
  const thumb = { w: pick(208, 272), h: pick(117, 153) };
  const inset = pick(26, 28);
  const rowCentre = (i: number) => top + row.y + i * (row.h + row.gap) + row.h / 2;
  const button = { w: pick(230, 250), h: pick(80, 92) };
  return {
    win: { ...win, left, top, pad, inset },
    row,
    rowCentre,
    thumb: (i: number): Box => ({ x: left + pad + inset + thumb.w / 2, y: rowCentre(i), ...thumb }),
    status: (i: number) => ({ x: left + win.w - pad - pick(66, 68), y: rowCentre(i), size: pick(64, 76) }),
    button: { x: left + win.w - pad - button.w / 2, y: top + pick(56, 60) + button.h / 2, ...button },
    /** Right after the last letter of the headline. */
    caret: { x: pick(1662, 868), y: pick(664, 1140), w: pick(20, 18), h: pick(122, 108) },
    /** The launch scene, at the size it has when the camera is in it. */
    wide: { w: pick(1320, 940), h: pick(742, 529) },
    tall: { w: pick(462, 610), h: pick(822, 1085) },
    scene: { x: width / 2, y: pick(600, 1050) },
    mark: { x: width / 2, y: pick(286, 560), size: pick(210, 280) },
  };
};
type Layout = ReturnType<typeof useLayout>;

const useCamera = (l: Layout): CameraTransform => {
  const { width, height, pick } = useFormat();
  const thumb = l.thumb(0);
  const deep = l.wide.w / thumb.w;
  const look = (x: number, y: number) => ({ fx: x / width, fy: y / height });
  const file = look(
    thumb.x - (l.scene.x - width / 2) / deep,
    thumb.y - (l.scene.y - height / 2) / deep,
  );
  const button = look(l.button.x - pick(210, 90), l.button.y + pick(140, 220));
  const drift = { easing: Easing.linear };
  // It never stands still: between two moves it keeps creeping forward.
  const stops: CameraStop[] = [
    { at: 0, scale: 1.09 },
    { at: LAND - 8, scale: 1, easing: Easing.out(Easing.cubic) },
    { at: CLICK - 78, scale: 1.012, ...drift },
    { at: CLICK - 14, scale: pick(1.42, 1.22), ...button },
    { at: CLICK + 8, scale: pick(1.45, 1.24), ...button, ...drift },
    { at: CLICK + 72, scale: 1 },
    { at: OPEN - 50, scale: 1.03, ...drift },
    { at: OPEN + 6, scale: deep, ...file },
    { at: OUTRO_AT, scale: deep * 1.06, ...file, ...drift },
  ];
  return useCameraTransform(stops, { clampBounds: false });
};

/** Where a world box is on the screen. */
const useProject = (camera: CameraTransform) => {
  const { width, height } = useFormat();
  return (box: Box): Box => ({
    x: width / 2 + camera.tx + camera.scale * (box.x - width / 2),
    y: height / 2 + camera.ty + camera.scale * (box.y - height / 2),
    w: box.w * camera.scale,
    h: box.h * camera.scale,
  });
};

/** How far below its place the window still is. It slows down as it lands. */
const windowRise = (frame: number, height: number) =>
  (1 - spring(frame, LAND - 34)) * height * 1.05;

export const StarterLaunch: React.FC = () => (
  <Stage brand={brand} grid={false}>
    <AudioBed
      src="projects/example/starter-song.mp3"
      volume={MUSIC_VOLUME}
      duckingRanges={[{ from: FLATTEN + 22, to: OUTRO_AT - 14 }]}
      duckVolume={MUSIC_VOLUME * 0.35}
      fadeInFrames={10}
      fadeOutFrames={50}
      fit={music}
    />
    <SfxTrack cues={SOUNDS} musicDb={musicDb} />
    <Film />
  </Stage>
);

const Film: React.FC = () => {
  const l = useLayout();
  const camera = useCamera(l);
  const world: CSSProperties = { transform: camera.cssTransform, transformOrigin: "center center" };
  return (
    <>
      <AbsoluteFill style={world}>
        <Hook l={l} />
        <ExportWindow l={l} />
      </AbsoluteFill>
      <Orange l={l} camera={camera} />
      <AbsoluteFill style={world}>
        <Pointer l={l} />
      </AbsoluteFill>
      <Captions />
      <Outro l={l} />
    </>
  );
};

// ───────────────────────── 1. hook ─────────────────────────

const Hook: React.FC<{ l: Layout }> = ({ l }) => {
  const frame = useCurrentFrame();
  const { pick, height } = useFormat();
  // The window pushes the headline out: nothing moves until its edge gets there.
  const edge = l.win.y + windowRise(frame, height);
  const push = Math.max(0, pick(770, 1190) - edge);
  if (frame > LAND + 30) return null;
  return (
    <AbsoluteFill
      style={{
        alignItems: "center",
        justifyContent: "center",
        gap: pick(36, 44),
        transform: `translateY(${-push * 1.35}px) ${SMOOTH_TEXT}`,
        opacity: 1 - ramp(push, pick(300, 340), pick(560, 640)),
      }}
    >
      <FeatureBadge brand={brand} label="Launch Studio" delay={-60} />
      <KineticHeadline
        brand={brand}
        text="Launch videos, edited by your agent"
        highlight="your agent"
        reveal="mask"
        delay={-90}
        fontSize={pick(136, 116)}
        maxWidth={pick(1500, 952)}
      />
    </AbsoluteFill>
  );
};

// ───────────────────────── 2. the window ─────────────────────────

const ExportWindow: React.FC<{ l: Layout }> = ({ l }) => {
  const frame = useCurrentFrame();
  const { pick, height } = useFormat();
  // The camera leaves it behind on the way into the Master file.
  const gone = ramp(frame, OPEN - 32, OPEN - 10);
  if (frame < LAND - 40 || gone >= 1) return null;
  const finished = Math.max(...FILES.map((file) => file.done));
  const label = frame < finished ? "Exporting" : "Done";
  const { win, row } = l;
  /** From world pixels to pixels inside the window. */
  const inside = (box: Box): Box => ({ ...box, x: box.x - win.left, y: box.y - win.top });

  return (
    <div
      style={{
        position: "absolute",
        left: win.left,
        top: win.y,
        transform: `translateY(${windowRise(frame, height)}px)`,
        opacity: 1 - gone,
      }}
    >
      <DeviceFrame brand={brand} width={win.w} height={win.h} url="Export" delay={-120} sheen={false}>
        <div style={{ position: "absolute", left: win.pad, top: pick(48, 56), transform: SMOOTH_TEXT }}>
          <div
            style={{
              fontFamily: brand.fonts.display,
              fontSize: pick(50, 52),
              fontWeight: 700,
              letterSpacing: "-0.03em",
              lineHeight: 1.1,
              maxWidth: pick(1000, 560),
            }}
          >
            Shared boards launch
          </div>
          <div style={{ marginTop: 8, fontSize: pick(28, 32), color: brand.colors.textSecondary }}>
            16 seconds, 1920×1080
          </div>
        </div>

        {/* What is left of the button once the orange has gone to the files. */}
        <div
          style={{
            ...placed(inside(l.button)),
            borderRadius: 18,
            display: "grid",
            placeItems: "center",
            backgroundColor: brand.colors.surfaceSubtle,
            color: brand.colors.textSecondary,
            fontSize: pick(30, 34),
            fontWeight: 600,
            opacity: ramp(frame, CLICK - 2, CLICK),
          }}
        >
          <span style={{ transform: SMOOTH_TEXT }}>{label}</span>
        </div>

        {FILES.map((file, i) => {
          // Each file steps forward as the caption names it.
          const next = FILES[i + 1]?.named ?? OPEN - 66;
          const named = spring(frame, file.named - 6, "crisp") * (1 - ease(frame, next - 8, next + 10));
          const anyNamed = ramp(frame, RESULTS - 40, RESULTS - 30) * (1 - ramp(frame, OPEN - 72, OPEN - 54));
          const thumb = inside(l.thumb(i));
          return (
            <div
              key={file.name}
              style={{
                position: "absolute",
                left: win.pad,
                right: win.pad,
                top: row.y + i * (row.h + row.gap),
                height: row.h,
                borderRadius: 22,
                border: `2px solid ${brand.colors.border}`,
                backgroundColor: brand.colors.surface,
                boxShadow: `0 ${26 * named}px ${54 * named}px -22px rgba(28, 25, 23, ${0.34 * named})`,
                opacity: 1 - 0.5 * anyNamed * (1 - named),
                transform: `scale(${1 + 0.022 * named})`,
              }}
            >
              {/* The Master's picture is the orange shape itself, unless its row is moving. */}
              <Thumb l={l} index={i} hidden={i === 0 && frame >= OPEN - 50} />
              <div
                style={{
                  position: "absolute",
                  left: thumb.x + thumb.w / 2 - win.pad + pick(36, 32),
                  top: "50%",
                  transform: `translateY(-50%) ${SMOOTH_TEXT}`,
                }}
              >
                <div style={{ fontSize: pick(38, 42), fontWeight: 600, letterSpacing: "-0.02em" }}>{file.name}</div>
                <div style={{ marginTop: 2, fontSize: pick(28, 32), color: brand.colors.textSecondary }}>
                  {file.detail}
                </div>
              </div>
              <Status l={l} index={i} />
            </div>
          );
        })}
      </DeviceFrame>
    </div>
  );
};

const rendered = (frame: number, i: number) => ease(frame, dropAt(i) + FALL, FILES[i].done);

/** The file's picture, drawn from left to right while the file renders. */
const Thumb: React.FC<{ l: Layout; index: number; hidden: boolean }> = ({ l, index, hidden }) => {
  const frame = useCurrentFrame();
  const { pick } = useFormat();
  const { w, h } = l.thumb(index);
  const { Icon, done } = FILES[index];
  const size = pick(40, 46);
  return (
    <div
      style={{
        position: "absolute",
        left: l.win.inset - 2,
        top: (l.row.h - h) / 2 - 2,
        width: w,
        height: h,
        borderRadius: 12,
        backgroundColor: brand.colors.surfaceSubtle,
      }}
    >
      {!hidden && (
        <div style={{ position: "absolute", inset: 0, clipPath: `inset(0 ${100 * (1 - rendered(frame, index))}% 0 0 round 12px)` }}>
          <LaunchScene l={l} box={{ x: w / 2, y: h / 2, w, h }} turn={{ narrow: 0, rise: 0 }} />
        </div>
      )}
      <div
        style={{
          position: "absolute",
          right: -size * 0.28,
          bottom: -size * 0.28,
          width: size,
          height: size,
          borderRadius: size,
          display: "grid",
          placeItems: "center",
          backgroundColor: brand.colors.surface,
          color: brand.colors.textPrimary,
          boxShadow: `0 0 0 2px ${brand.colors.border}, 0 6px 14px rgba(28, 25, 23, 0.14)`,
          // The Master's badge steps aside before the camera dives into the picture.
          transform: `scale(${spring(frame, done, "gentlePop") * (index === 0 ? 1 - ease(frame, OPEN - 68, OPEN - 50) : 1)})`,
        }}
      >
        <Icon size={size * 0.52} strokeWidth={2.2} />
      </div>
    </div>
  );
};

/** A drop of the button lands here, runs around as progress, and turns into the check. */
const Status: React.FC<{ l: Layout; index: number }> = ({ l, index }) => {
  const frame = useCurrentFrame();
  const { x, size } = l.status(index);
  const landed = dropAt(index) + FALL;
  if (frame < landed) return null;
  const { done } = FILES[index];
  const radius = size / 2 - 4;
  const length = 2 * Math.PI * radius;
  const filled = spring(frame, done, "gentlePop");
  const squash = 0.35 * bump(frame, landed, landed + 12);
  return (
    <div
      style={{
        position: "absolute",
        left: x - l.win.left - l.win.pad - size / 2 - 2,
        top: (l.row.h - size) / 2 - 2,
        width: size,
        height: size,
      }}
    >
      <svg width={size} height={size} style={{ position: "absolute", transform: "rotate(-90deg)" }}>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={brand.colors.surfaceSubtle} strokeWidth={7} opacity={ramp(frame, landed, landed + 8)} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={brand.colors.primary}
          strokeWidth={7}
          strokeLinecap="round"
          strokeDasharray={length}
          strokeDashoffset={length * (1 - rendered(frame, index))}
          opacity={ramp(rendered(frame, index), 0, 0.02)}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={mix(DROP / 2, 7, ease(frame, landed + 6, landed + 26))}
          fill={brand.colors.primary}
          transform={`translate(${size / 2} ${size / 2}) scale(${1 - squash} ${1 + squash}) translate(${-size / 2} ${-size / 2})`}
        />
      </svg>
      <div
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: size,
          display: "grid",
          placeItems: "center",
          backgroundColor: brand.colors.success,
          transform: `scale(${filled})`,
        }}
      >
        <Check
          size={size * 0.58}
          strokeWidth={3}
          color="#ffffff"
          strokeDasharray={24}
          strokeDashoffset={24 * (1 - ease(frame, done + 5, done + 20))}
        />
      </div>
    </div>
  );
};

const Pointer: React.FC<{ l: Layout }> = ({ l }) => {
  const { pick, height } = useFormat();
  const target = { x: l.button.x + l.button.w * 0.12, y: l.button.y + l.button.h * 0.14 };
  return (
    <CursorLayer
      brand={brand}
      size={pick(42, 54)}
      ripple={false}
      waypoints={[
        // It comes from outside the picture and leaves it again, off the finished button.
        { frame: LAND + 6, x: pick(1240, 620), y: height + 80 },
        { frame: CLICK - 12, ...target },
        { frame: CLICK, ...target, click: true },
        { frame: CLICK + 26, ...target },
        { frame: CLICK + 84, x: target.x + pick(620, 460), y: target.y + pick(420, 560) },
      ]}
    />
  );
};

// ───────────────────────── the orange shape ─────────────────────────

const DROP = 30;

const Orange: React.FC<{ l: Layout; camera: CameraTransform }> = ({ l, camera }) => {
  const frame = useCurrentFrame();
  const project = useProject(camera);
  if (frame < CLICK + 60) return <Button l={l} project={project} zoom={camera.scale} />;
  if (frame < OPEN - 50) return null; // it is in the three files
  return <Card l={l} project={project} />;
};

/** Text cursor → Export button → three drops, one per file. */
const Button: React.FC<{ l: Layout; project: (box: Box) => Box; zoom: number }> = ({ l, project, zoom }) => {
  const frame = useCurrentFrame();
  const { height, pick } = useFormat();
  const { caret, button } = l;
  const LEAVE = LAND - 40;

  // It crouches, dives into the window that is coming up, and rides up with it.
  const crouch = bump(frame, LEAVE - 16, LEAVE + 6);
  const go = ease(frame, LEAVE, LAND + 4);
  const open = spring(frame, LEAVE + 12);
  const grow = spring(frame, LEAVE + 18);
  const landing = { x: button.x, y: button.y + windowRise(frame, height) };
  const press = 1 - 0.07 * bump(frame, CLICK - 2, CLICK + 12);
  const drained = ease(frame, CLICK + 6, CLICK + 30);
  const box = project({
    x: mix(caret.x, landing.x, go) + 40 * Math.sin(Math.PI * go),
    y: mix(caret.y, landing.y, go),
    w: mix(caret.w * (1 + 0.5 * crouch), button.w, open) * press,
    h: mix(caret.h * (1 - 0.24 * crouch), button.h, grow) * press,
  });

  return (
    <>
      <div
        style={{
          ...floating(box),
          borderRadius: mix(6, 18, open) * zoom * FINE,
          overflow: "hidden",
          clipPath: `inset(${100 * drained}% 0 0 0)`,
          backgroundColor: brand.colors.primary,
          color: "#ffffff",
          display: "grid",
          placeItems: "center",
        }}
      >
        <span
          style={{
            fontSize: pick(30, 34) * zoom * FINE,
            fontWeight: 600,
            opacity: ramp(open, 0.72, 0.96),
            transform: `scale(${press}) ${SMOOTH_TEXT}`,
          }}
        >
          Export
        </span>
      </div>
      {FILES.map(({ name }, i) => {
        const at = dropAt(i);
        const status = l.status(i);
        const fall = ramp(frame, at, at + FALL);
        if (fall <= 0 || fall >= 1) return null;
        const from = button.y + button.h / 2 - DROP / 2;
        const stretch = 1 + 0.9 * fall;
        const drop = project({
          x: mix(button.x + (i - 1) * button.w * 0.18, status.x, Easing.out(Easing.quad)(fall)),
          y: mix(from, status.y, Easing.in(Easing.quad)(fall)),
          w: DROP / Math.sqrt(stretch),
          h: DROP * stretch,
        });
        return <div key={name} style={{ ...placed(drop), borderRadius: 999, backgroundColor: brand.colors.primary }} />;
      })}
    </>
  );
};

const turnAt = (frame: number) => ({ rise: spring(frame, TURN - 8), narrow: spring(frame, TURN + 2) });
type Turn = ReturnType<typeof turnAt>;

/** The Master's picture → the scene in 16:9 → the scene in 9:16 → the bar of the logo. */
const Card: React.FC<{ l: Layout; project: (box: Box) => Box }> = ({ l, project }) => {
  const frame = useCurrentFrame();
  const { width, height } = useFormat();
  const { wide, tall, mark } = l;
  const thumb = project(l.thumb(0));
  const zoom = thumb.w / wide.w;

  // Height leads the turn, which makes room for the board to go under the words. Before
  // flattening, the card stretches up a little.
  const { narrow, rise } = turnAt(frame);
  const stretch = bump(frame, FLATTEN - 14, FLATTEN + 22);
  const flat = ease(frame, FLATTEN + 6, OUTRO_AT - 4);
  const slim = ease(frame, FLATTEN + 14, OUTRO_AT);
  const unit = mark.size / 240;
  const kick = 14 * bump(frame, OUTRO_AT - 2, OUTRO_AT + 16); // the launch pushes the bar down
  const size = { w: mix(wide.w, tall.w, narrow), h: mix(wide.h, tall.h, rise) };
  const box: Box = {
    x: thumb.x,
    y: mix(thumb.y, mark.y + 209 * unit, slim) + kick,
    w: mix(size.w * zoom * (1 - 0.03 * stretch), 176 * unit, slim),
    h: mix(size.h * zoom * (1 + 0.05 * stretch), 26 * unit, flat),
  };
  // The outro keeps moving forward, bar included.
  const push = outroPush(frame);
  box.x = width / 2 + (box.x - width / 2) * push;
  box.y = height / 2 + (box.y - height / 2) * push;
  box.w *= push;
  box.h *= push;
  const radius = mix(12 * (thumb.w / l.thumb(0).w), 34, ramp(frame, OPEN - 40, OPEN));

  return (
    <div
      style={{
        ...floating(box),
        borderRadius: Math.min(radius, box.h / 2) * FINE,
        overflow: "hidden",
        backgroundColor: brand.colors.primary,
        boxShadow: `0 ${50 * FINE}px ${110 * FINE}px ${-34 * FINE}px ${brand.colors.primary}${Math.round(140 * ramp(frame, OPEN - 20, OPEN + 10) * (1 - flat)).toString(16).padStart(2, "0")}`,
      }}
    >
      <div style={{ position: "absolute", inset: 0, opacity: 1 - ramp(frame, FLATTEN + 8, FLATTEN + 24) }}>
        <LaunchScene
          l={l}
          box={{ x: (box.w / 2) * FINE, y: (box.h / 2) * FINE, w: size.w * zoom * FINE, h: size.h * zoom * FINE }}
          turn={{ narrow, rise }}
        />
      </div>
    </div>
  );
};

// ───────────────────────── 4. the launch scene ─────────────────────────

/** Someone on the shared board: their pointer visits these places, in % of the board. */
interface Person {
  name: string;
  color: string;
  path: { at: number; x: number; y: number }[];
}
const MAYA: Person = {
  name: "Maya",
  color: brand.colors.textPrimary,
  path: [
    { at: OPEN - 6, x: 70, y: 104 },
    { at: OPEN + 24, x: 27, y: 52 },
    { at: OPEN + 60, x: 58, y: 73 },
    { at: TURN - 6, x: 63, y: 90 },
    { at: TURN + 44, x: 60, y: 46 },
    { at: TURN + 78, x: 27, y: 52 },
    { at: FLATTEN, x: 20, y: 74 },
  ],
};
const LEO: Person = {
  name: "Leo",
  color: brand.colors.primary,
  path: [
    { at: OPEN, x: 92, y: 20 },
    { at: OPEN + 66, x: 84, y: 44 },
    { at: TURN - 12, x: 89, y: 60 },
    { at: TURN + 40, x: 82, y: 74 },
    { at: FLATTEN, x: 88, y: 46 },
  ],
};
const whereIs = ({ path }: Person, frame: number) => {
  const next = path.findIndex(({ at }) => at > frame);
  if (next === 0) return path[0];
  if (next === -1) return path[path.length - 1];
  const [a, b] = [path[next - 1], path[next]];
  const k = Easing.inOut(Easing.cubic)(ramp(frame, a.at, b.at));
  return { x: mix(a.x, b.x, k), y: mix(a.y, b.y, k) };
};

/** Notes on the board: column, row, how strong the colour is. */
const NOTES = [
  { col: 0, row: 0, tone: 0.62 },
  { col: 0, row: 2, tone: 0.24 },
  { col: 1, row: 0, tone: 0.24 },
  { col: 1, row: 1, tone: 0.42 },
  { col: 2, row: 0, tone: 0.3 },
] as const;
const COL = (col: number) => 5 + col * 31;
const ROW = (row: number) => 13 + row * 21.5;

/**
 * "The video you made": drawn at any size, so the picture in the file and the full scene are
 * the same thing. `turn` lays the same elements out again, from 16:9 to 9:16.
 */
const LaunchScene: React.FC<{ l: Layout; box: Box; turn: Turn }> = ({ l, box, turn }) => {
  const frame = useCurrentFrame();
  const { wide, tall } = l;
  // Each layout is written once, at a fixed width, and scaled to the shape's real size.
  const a = wide.w / 1320;
  const b = tall.w / 462;
  const across = (inWide: number, inTall: number) => mix(inWide * a, inTall * b, turn.narrow);
  const down = (inWide: number, inTall: number) => mix(inWide * a, inTall * b, turn.rise);
  const size = { w: mix(wide.w, tall.w, turn.narrow), h: mix(wide.h, tall.h, turn.rise) };
  const scale = box.w / size.w;

  const maya = whereIs(MAYA, frame);
  const leo = whereIs(LEO, frame);
  // Maya carries a note from one column to the next, and later brings it back.
  const held = { from: { x: COL(0), y: ROW(1) }, to: { x: COL(1), y: ROW(2) } };
  const grip = { x: 27 - held.from.x, y: 52 - held.from.y };
  const carried =
    frame < OPEN + 24
      ? held.from
      : frame < OPEN + 60
        ? { x: maya.x - grip.x, y: maya.y - grip.y }
        : frame < TURN + 44
          ? held.to
          : frame < TURN + 78
            ? { x: mix(held.to.x, held.from.x, ease(frame, TURN + 44, TURN + 78)), y: mix(held.to.y, held.from.y, ease(frame, TURN + 44, TURN + 78)) }
            : held.from;
  const lift = Math.max(bump(frame, OPEN + 20, OPEN + 66), bump(frame, TURN + 40, TURN + 84));
  const added = spring(frame, OPEN + 78, "gentlePop"); // Leo adds one
  const board = { w: across(560, 382), h: down(566, 424) };

  return (
    <div
      style={{
        ...placed({ ...box, w: size.w, h: size.h }),
        transform: `scale(${scale})`,
        backgroundColor: brand.colors.primary,
        color: "#ffffff",
      }}
    >
      <div style={{ position: "absolute", left: across(84, 40), top: down(210, 46), transform: SMOOTH_TEXT, transformOrigin: "0 0" }}>
        <div
          style={{
            fontFamily: brand.fonts.display,
            fontSize: down(104, 60),
            fontWeight: 700,
            lineHeight: 1.04,
            letterSpacing: "-0.035em",
            whiteSpace: "nowrap",
          }}
        >
          {/* Fixed breaks: automatic wrapping would jump while the card turns. */}
          Shared
          <br />
          boards
          <br />
          are here
        </div>
      </div>
      <Ratio x={across(88, 42)} y={down(620, 256)} size={across(34, 28)} />

      <div
        style={{
          position: "absolute",
          left: across(676, 40),
          top: down(88, 340),
          width: board.w,
          height: board.h,
          borderRadius: across(30, 24),
          backgroundColor: "#ffffff",
          boxShadow: "0 30px 60px -26px rgba(60, 14, 0, 0.5)",
        }}
      >
        {[0, 1, 2].map((col) => (
          <div
            key={col}
            style={{
              position: "absolute",
              left: `${COL(col)}%`,
              top: "5%",
              width: `${[17, 21, 13][col]}%`,
              height: "2.6%",
              borderRadius: 99,
              backgroundColor: "rgba(28, 25, 23, 0.16)",
            }}
          />
        ))}
        {NOTES.map((note) => (
          <Note key={`${note.col}-${note.row}`} x={COL(note.col)} y={ROW(note.row)} tone={note.tone} />
        ))}
        <Note x={COL(2)} y={ROW(1)} tone={0.5} style={{ transform: `scale(${added})`, opacity: Math.min(1, added * 2) }} />
        <Note
          x={carried.x}
          y={carried.y}
          tone={0.85}
          style={{
            transform: `rotate(${-3.5 * lift}deg) scale(${1 + 0.05 * lift})`,
            boxShadow: `0 ${22 * lift}px ${34 * lift}px -12px rgba(60, 14, 0, ${0.45 * lift})`,
          }}
        />
        <Teammate person={LEO} {...leo} size={across(30, 26)} />
        <Teammate person={MAYA} {...maya} size={across(30, 26)} />
      </div>
    </div>
  );
};

const Note: React.FC<{ x: number; y: number; tone: number; style?: CSSProperties }> = ({ x, y, tone, style }) => {
  const line = tone > 0.7 ? "rgba(255, 255, 255, 0.85)" : "rgba(120, 32, 8, 0.4)";
  return (
    <div
      style={{
        position: "absolute",
        left: `${x}%`,
        top: `${y}%`,
        width: "28%",
        height: "18.5%",
        borderRadius: 12,
        backgroundColor: `color-mix(in srgb, ${brand.colors.primary} ${tone * 100}%, #ffffff)`,
        ...style,
      }}
    >
      <div style={{ position: "absolute", left: "12%", top: "20%", width: "62%", height: "9%", borderRadius: 99, backgroundColor: line }} />
      <div style={{ position: "absolute", left: "12%", top: "42%", width: "44%", height: "9%", borderRadius: 99, backgroundColor: line, opacity: 0.6 }} />
    </div>
  );
};

const Teammate: React.FC<{ person: Person; x: number; y: number; size: number }> = ({ person, x, y, size }) => (
  <div style={{ position: "absolute", left: `${x}%`, top: `${y}%` }}>
    <svg width={size} height={size} viewBox="0 0 28 28" style={{ position: "absolute", left: 0, top: 0 }}>
      <path d="M4 3l20 9-8.500 3L12 24z" fill={person.color} stroke="#ffffff" strokeWidth={2.4} strokeLinejoin="round" />
    </svg>
    <div
      style={{
        position: "absolute",
        left: size * 0.78,
        top: size * 0.82,
        padding: `${size * 0.14}px ${size * 0.38}px`,
        borderRadius: size * 0.32,
        fontSize: size * 0.72,
        lineHeight: 1.2,
        fontWeight: 600,
        backgroundColor: person.color,
        color: "#ffffff",
        boxShadow: "0 0 0 2px #ffffff",
        whiteSpace: "nowrap",
      }}
    >
      <span style={{ display: "inline-block", transform: SMOOTH_TEXT }}>{person.name}</span>
    </div>
  </div>
);

/** "16:9" rolls over into "9:16" with the turn. */
const Ratio: React.FC<{ x: number; y: number; size: number }> = ({ x, y, size }) => {
  const frame = useCurrentFrame();
  const roll = spring(frame, TURN + 2, "gentlePop");
  const line: CSSProperties = { height: size * 1.4, lineHeight: `${size * 1.4}px`, transform: SMOOTH_TEXT };
  return (
    <div style={{ position: "absolute", left: x, top: y, height: size * 1.4, overflow: "hidden", fontSize: size, fontWeight: 600 }}>
      <div style={{ transform: `translateY(${-roll * size * 1.4}px)` }}>
        <div style={line}>16:9</div>
        <div style={line}>9:16</div>
      </div>
    </div>
  );
};

// ───────────────────────── words ─────────────────────────

/** How letters arrive: `p` goes from 0 to 1, `i` is the letter and `n` how many there are. */
const ARRIVALS = {
  focus: (p) => ({ opacity: p, filter: p < 0.98 ? `blur(${10 * (1 - p)}px)` : undefined }),
  apart: (p, i, n) => ({ opacity: p, transform: `translateX(${((n - 1) / 2 - i) * 0.13 * (1 - p)}em) ${SMOOTH_TEXT}` }),
  up: (p) => ({ opacity: Math.min(1, p * 2), transform: `translateY(${0.7 * (1 - p)}em) ${SMOOTH_TEXT}` }),
  sideways: (p) => ({
    opacity: p,
    transform: `translateX(${1.3 * (1 - p)}em) ${SMOOTH_TEXT}`,
    filter: p < 0.98 ? `blur(${8 * (1 - p)}px)` : undefined,
  }),
} satisfies Record<string, (p: number, i: number, n: number) => CSSProperties>;

/** A line that arrives in groups of words, each at its own moment, and leaves all at once. */
const Line: React.FC<{
  parts: { text: ReactNode & string; at: number }[];
  arrive: keyof typeof ARRIVALS;
  until: number;
}> = ({ parts, arrive, until }) => {
  const frame = useCurrentFrame();
  const { pick, safe } = useFormat();
  if (frame < parts[0].at - 4 || frame > until) return null;
  const leave = Easing.in(Easing.quad)(ramp(frame, until - 14, until));
  return (
    <div
      style={{
        position: "absolute",
        left: safe.x,
        right: safe.x,
        top: pick(safe.top, safe.top + 20),
        textAlign: "center",
        fontFamily: brand.fonts.display,
        fontSize: pick(50, 62),
        fontWeight: 600,
        lineHeight: 1.22,
        letterSpacing: "-0.022em",
        fontKerning: "none",
        textWrap: "balance",
        opacity: 1 - leave,
        transform: `translateY(${-18 * leave}px)`,
      }}
    >
      {parts.map(({ text, at }) => {
        let letter = 0;
        const total = text.replace(/\s/g, "").length;
        return text.split(" ").map((word, w) => (
          <span key={`${at}-${w}`}>
            <span style={{ display: "inline-block", whiteSpace: "nowrap" }}>
              {[...word].map((char, c) => {
                const i = letter++;
                const p = Math.min(1, spring(frame, at - 6 + i * 0.7));
                return (
                  <span key={c} style={{ display: "inline-block", transform: SMOOTH_TEXT, ...ARRIVALS[arrive](p, i, total) }}>
                    {char}
                  </span>
                );
              })}
            </span>{" "}
          </span>
        ));
      })}
    </div>
  );
};

const Captions: React.FC = () => (
  <>
    <Line arrive="focus" until={CLICK + 80} parts={[{ text: "Export once.", at: LAND + 14 }]} />
    <Line
      arrive="up"
      until={OPEN - 38}
      parts={[
        { text: "Get the master,", at: FILES[0].named - 6 },
        { text: "the changelog cut", at: FILES[1].named },
        { text: "and the poster.", at: FILES[2].named },
      ]}
    />
    <Line arrive="apart" until={TURN - 2} parts={[{ text: "The scene you made for YouTube", at: OPEN + 2 }]} />
    <Line
      arrive="sideways"
      until={FLATTEN + 18}
      parts={[
        { text: "becomes a Reel,", at: TURN + 6 },
        { text: "with nothing rebuilt.", at: TURN + 6 + BEAT },
      ]}
    />
  </>
);

// ───────────────────────── 5. outro ─────────────────────────

const outroPush = (frame: number) => 1 + 0.05 * ramp(frame, OUTRO_AT, STARTER_LAUNCH_DURATION);

const Outro: React.FC<{ l: Layout }> = ({ l }) => {
  const frame = useCurrentFrame();
  const { pick } = useFormat();
  if (frame < OUTRO_AT - 6) return null;
  const { mark } = l;
  const unit = mark.size / 240;
  const launch = spring(frame, OUTRO_AT - 3, "gentlePop");
  const lines = pick([["Made", "for", "every", "launch."]], [["Made", "for"], ["every", "launch."]]);
  const size = pick(112, 136);
  const top = mark.y + mark.size + pick(34, 50);
  const sub = OUTRO_AT + 34;
  const thrown = spring(frame, OUTRO_AT + 4);

  return (
    <AbsoluteFill style={{ transform: `scale(${outroPush(frame)})` }}>
      {/* Cut at the bar's top edge, so the triangle comes out of the bar. */}
      <div style={{ position: "absolute", left: mark.x - mark.size / 2, top: mark.y - 200, width: mark.size, height: 200 + 197 * unit, overflow: "hidden" }}>
        <svg
          width={mark.size}
          height={mark.size}
          viewBox="0 0 240 240"
          style={{ position: "absolute", left: 0, top: 200, overflow: "visible", transform: `translateY(${(1 - launch) * 185 * unit}px)` }}
        >
          <path
            fill={brand.colors.primary}
            d="M106.500 27.500a15.600 15.600 0 0 1 27 0l74 128.200a15.600 15.600 0 0 1-13.500 23.400H46a15.600 15.600 0 0 1-13.500-23.400z"
          />
        </svg>
      </div>

      <div style={{ position: "absolute", left: 0, right: 0, top, textAlign: "center" }}>
        {/* Thrown out of the bar by the launch: the line grows from there as one piece, so no word
            runs into the next, and the middle words show first. */}
        <div style={{ transform: `translateY(${-0.5 * size * (1 - thrown)}px) scale(${mix(0.3, 1, thrown)})`, transformOrigin: "50% 0" }}>
        {lines.map((line, row) => (
          <div
            key={row}
            style={{
              display: "flex",
              justifyContent: "center",
              gap: "0.26em",
              fontFamily: brand.fonts.display,
              fontSize: size,
              lineHeight: 1.16,
              fontWeight: 700,
              letterSpacing: "-0.035em",
            }}
          >
            {line.map((word) => {
              const fromMiddle = line.indexOf(word) - (line.length - 1) / 2;
              const p = spring(frame, OUTRO_AT + 4 + row * 4 + Math.abs(fromMiddle) * 4);
              return (
                <span
                  key={word}
                  style={{
                    display: "inline-block",
                    opacity: ramp(p, 0.05, 0.5),
                    transform: `translateY(${-0.6 * (1 - p)}em) ${SMOOTH_TEXT}`,
                    filter: p < 0.97 ? `blur(${9 * (1 - p)}px)` : undefined,
                  }}
                >
                  {word}
                </span>
              );
            })}
          </div>
        ))}
        </div>
        <div style={{ marginTop: pick(20, 34), fontSize: pick(36, 44), lineHeight: 1.4, color: brand.colors.textSecondary }}>
          {pick([["Ask your agent to change", "scenes,", "timing", "or", "copy."]], [["Ask your agent to change"], ["scenes,", "timing", "or", "copy."]]).map((line, row) => (
            <div key={row}>
              {line.map((word) => {
                const p = spring(frame, sub + row * 8);
                // The three things you can change light up one after another.
                const nth = ["scenes,", "timing", "copy."].indexOf(word);
                const lit = nth < 0 ? 0 : ease(frame, OUTRO_AT + 60 + nth * BEAT, OUTRO_AT + 76 + nth * BEAT);
                return (
                  <span
                    key={word}
                    style={{
                      display: "inline-block",
                      whiteSpace: "pre",
                      opacity: p,
                      transform: `translateY(${22 * (1 - p) - 7 * bump(frame, OUTRO_AT + 58 + nth * BEAT, OUTRO_AT + 80 + nth * BEAT) * (nth < 0 ? 0 : 1)}px) ${SMOOTH_TEXT}`,
                      color: `color-mix(in srgb, ${brand.colors.primary} ${100 * lit}%, ${brand.colors.textSecondary})`,
                    }}
                  >
                    {`${word} `}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
};
