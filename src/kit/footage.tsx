import { type CSSProperties, useId } from "react";
import { AbsoluteFill, Audio, Img, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { FONTS } from "./fonts";
import { heard } from "./render";
import { isThere } from "./screens";

/** Moves the colors of a clip: red, green and blue times `gain` plus `lift`. `pnpm clip:match` works these out. */
export interface Look {
  gain: number[];
  lift: number[];
  /** 1 leaves it as it is, 0 is black and white */
  saturation?: number;
}

/** One piece of live footage: a clip from an AI, one somebody filmed, or a photo */
export interface Take {
  /** Path inside /public. While the file is not there, a slate stands in for it */
  src: string;
  /** What it shows, in a few words. Written on the slate, so it is also the list of what to film or generate */
  what: string;
  /** Seconds of the film */
  from: number;
  to: number;
  /** Second of the clip where it starts (default 0) */
  in?: number;
  speed?: number;
  /** The point that must stay in the picture in every format, 0 to 1 (default the middle) */
  focus?: { x: number; y: number };
  /** How much closer than the clip itself. Two numbers make a slow push or pull (default [1, 1.05]) */
  zoom?: number | [number, number];
  look?: Look;
  /** The clip's own sound, 0 to 1 (default 0: silent) */
  volume?: number;
  /** Its sound is somebody speaking, so `pnpm audit:video` checks that it can be understood. `talk()` sets it */
  voice?: boolean;
  /** Its sound starts this many seconds before the picture (default 0). A cut is softer when sound and picture don't change together */
  lead?: number;
  /** Its sound goes on this many seconds after the picture (default 0) */
  tail?: number;
}

/** Colors through an SVG filter, because CSS can't move the three channels apart. */
const Graded: React.FC<{ look?: Look; children: React.ReactNode }> = ({ look, children }) => {
  const id = `look-${useId().replace(/[^\w-]/g, "")}`;
  if (!look) return children;
  const { gain, lift, saturation = 1 } = look;
  return (
    <AbsoluteFill style={{ filter: `url(#${id})` }}>
      <svg width={0} height={0} style={{ position: "absolute" }} aria-hidden>
        <filter id={id} colorInterpolationFilters="sRGB" x="0" y="0" width="100%" height="100%">
          <feColorMatrix type="saturate" values={String(saturation)} />
          <feComponentTransfer>
            <feFuncR type="linear" slope={gain[0]} intercept={lift[0]} />
            <feFuncG type="linear" slope={gain[1]} intercept={lift[1]} />
            <feFuncB type="linear" slope={gain[2]} intercept={lift[2]} />
          </feComponentTransfer>
        </filter>
      </svg>
      {children}
    </AbsoluteFill>
  );
};

const Slate: React.FC<{ take: Take; number: number }> = ({ take, number }) => {
  const { width, height } = useVideoConfig();
  const unit = Math.min(width, height) / 100;
  return (
    <AbsoluteFill
      style={{
        background: `repeating-linear-gradient(135deg, #3a3a3f 0 ${9 * unit}px, #414147 ${9 * unit}px ${18 * unit}px)`,
        color: "#fafafa",
        fontFamily: FONTS.inter,
        // Above the lower half, where the words of a film usually are
        padding: `${(height > width ? 44 : 15) * unit}px ${8 * unit}px 0`,
      }}
    >
      <div style={{ fontSize: 3.4 * unit, fontWeight: 600, color: "#c9c9cf" }}>
        Shot {number}, {(take.to - take.from).toFixed(1)} s
      </div>
      <div style={{ fontSize: 6.4 * unit, fontWeight: 600, lineHeight: 1.15, letterSpacing: "-0.02em", maxWidth: 110 * unit, marginTop: 1.4 * unit }}>{take.what}</div>
      <div style={{ fontFamily: FONTS.mono, fontSize: 2.4 * unit, color: "#c9c9cf", marginTop: 2.4 * unit, overflowWrap: "anywhere" }}>public/{take.src}</div>
    </AbsoluteFill>
  );
};

const Picture: React.FC<{ take: Take; number: number; frames: number }> = ({ take, number, frames }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { focus = { x: 0.5, y: 0.5 }, zoom = [1, 1.05] } = take;
  const [from, to] = typeof zoom === "number" ? [zoom, zoom] : zoom;
  const place = `${focus.x * 100}% ${focus.y * 100}%`;
  const style: CSSProperties = { width: "100%", height: "100%", objectFit: "cover", objectPosition: place, transformOrigin: place, transform: `scale(${interpolate(frame, [0, frames], [from, to])})` };
  if (!isThere(take.src)) return <Slate take={take} number={number} />;
  return (
    <Graded look={take.look}>
      {isPhoto(take.src) ? (
        <Img src={staticFile(take.src)} style={style} />
      ) : (
        <OffthreadVideo src={staticFile(take.src)} trimBefore={Math.round((take.in ?? 0) * fps)} playbackRate={take.speed ?? 1} muted style={style} />
      )}
    </Graded>
  );
};

const isPhoto = (src: string) => /\.(png|jpe?g|webp|avif)$/i.test(src);

/** Frames a clip's sound takes to come and go, so that no cut clicks */
const FADE = 3;

const Sound: React.FC<{ take: Take }> = ({ take }) => {
  const { fps } = useVideoConfig();
  const { from, to, in: first = 0, speed = 1, volume = 0, lead = 0, tail = 0 } = take;
  // Not before the film, and not before the clip
  const early = Math.min(lead, from, first / speed);
  const start = Math.round((from - early) * fps);
  const length = Math.round((to + tail) * fps) - start;
  if (volume <= 0 || !heard(take.voice ? "voice" : "rest") || isPhoto(take.src) || !isThere(take.src)) return null;
  return (
    <Sequence name={`Sound: ${take.what}`} from={start} durationInFrames={length} layout="none">
      <Audio
        src={staticFile(take.src)}
        trimBefore={Math.round((first - early * speed) * fps)}
        playbackRate={speed}
        volume={(f) => volume * interpolate(f, [0, Math.max(FADE, early * fps), length - Math.max(FADE, tail * fps), length], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}
      />
    </Sequence>
  );
};

/** Live footage, cut hard from take to take. Everything else goes on top of it. */
export const Footage: React.FC<{ takes: Take[]; style?: CSSProperties }> = ({ takes, style }) => {
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill style={{ backgroundColor: "#000", overflow: "hidden", ...style }}>
      {takes.map((take, i) => {
        const start = Math.round(take.from * fps);
        const frames = Math.round(take.to * fps) - start;
        return (
          <Sequence key={`${take.src}-${take.from}`} name={take.what} from={start} durationInFrames={frames}>
            <Picture take={take} number={i + 1} frames={frames} />
          </Sequence>
        );
      })}
      {takes.map((take) => (
        <Sound key={`${take.src}-${take.from}-sound`} take={take} />
      ))}
    </AbsoluteFill>
  );
};
