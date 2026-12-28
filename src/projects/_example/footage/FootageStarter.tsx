import { AbsoluteFill, Img, staticFile, useCurrentFrame } from "remotion";
import timing from "../../../../public/projects/example/starter-song.timing.json";
import { AudioBed, cue, fitMusic, Footage, land, type Look, NarrationTrack, SfxTrack, useFormat } from "../../../kit";
import { readable } from "../../../kit/colors";
import { type Face, widthOf } from "../../../kit/flat";
import { useFontsReady } from "../../../kit/fontsReady";
import { arrive, bump, leave, mix, ramp, settle, smooth } from "../../../kit/moves";
import { ScreenView } from "../../../kit/ScreenView";
import { type Box, carryCut, Carrier, type CarrierStop } from "../../../../skills/one-object/parts/handover";
import looks from "./looks.json";
import { brand, SCREEN, SUBJECT, TAKES, VOICE, WORDS } from "./words";

/**
 * Live footage with one colored shape on top of it. The shape is the only graphic, and it always has a job:
 *
 *   0 to 3    it underlines the first line
 *   3 to 5    it flew over the cut, and is a label on somebody
 *   5 to 9    it opened, and the product is inside
 *   9 to 12   it closed to a small light on the last shot
 *   12 to 16  everything goes dark but the light, and on the last hit of the song that is the logo
 *
 * The cuts are plain. They happen while the shape is on its way, so the eye goes with it.
 */
export const FOOTAGE_STARTER_FPS = 30;
const FPS = FOOTAGE_STARTER_FPS;
const LENGTH = 16;
export const FOOTAGE_STARTER_DURATION = LENGTH * FPS;
/** The last hit of the song */
const HIT = 13;

const TITLE: Face = { family: brand.fonts.display, weight: 700, tight: -0.035 };
const FONTS = [`700 40px ${brand.fonts.display}`, `600 40px ${brand.fonts.mono}`];
const { colors } = brand;
const MAIN = colors.primary;
const ON_MAIN = readable(MAIN, "#ffffff", "#141414");
const PAGE = brand.mode === "dark" ? colors.background : colors.surfaceSubtle;
const NIGHT = "#0c0c0d";

/** The stop whose move covers a cut on `second`: the shape has done `share` of its way when the picture changes. */
const over = (second: number, share: number, stop: Omit<CarrierStop, "at">): CarrierStop => {
  const cut = Math.round(second * FPS);
  return { ...stop, at: 2 * cut - carryCut({ ...stop, at: cut }, share) };
};

/** Words that come up from behind their own line, one after the other */
const Line: React.FC<{ text: string; from: number; to: number; size: number; color: string; style: React.CSSProperties; mono?: boolean }> = ({ text, from, to, size, color, style, mono }) => {
  const t = useCurrentFrame() / FPS;
  if (t < from || t >= to) return null;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, textAlign: "center", whiteSpace: "nowrap", fontFamily: mono ? brand.fonts.mono : brand.fonts.display, fontWeight: mono ? 600 : 700, fontSize: size, lineHeight: 1.1, letterSpacing: mono ? 0 : `${TITLE.tight}em`, color, ...style }}>
      {text.split(" ").map((word, i, all) => {
        const k = arrive(ramp(t, from - 0.02 + i * 0.07, from + 0.36 + i * 0.07), 7);
        const gone = leave(ramp(t, to - 0.2, to), 2);
        return (
          <span key={i} style={{ display: "inline-block", overflow: "hidden", padding: "0.06em 0.02em 0.16em", margin: "-0.06em -0.02em -0.16em", whiteSpace: "pre" }}>
            <span style={{ display: "inline-block", transform: `translateY(${(1 - k) * 120 - gone * 120}%)` }}>{word + (i < all.length - 1 ? " " : "")}</span>
          </span>
        );
      })}
    </div>
  );
};

const Film: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const { width: W, height: H, pick } = useFormat();
  const fit = (text: string, wide: number, largest: number) => Math.min(largest, (W * wide) / widthOf(text, TITLE, 1));

  // ───────────── where the shape is ─────────────
  const hook = { size: fit(WORDS.hook, 0.86, pick(210, 180)), y: H * pick(0.74, 0.66) };
  const wide = widthOf(WORDS.hook, TITLE, hook.size);
  const label = { size: pick(58, 60) };
  const subject = pick(SUBJECT.wide, SUBJECT.tall);
  const tag: Box = { x: subject.x * W, y: subject.y * H - pick(150, 170), w: widthOf(WORDS.label, TITLE, label.size) + label.size * 1.5, h: label.size * 1.9 };
  const ratio = SCREEN.width / SCREEN.height;
  const [ww, wh] = [Math.min(W * pick(0.8, 0.92), H * 0.76 * ratio), Math.min((W * pick(0.8, 0.92)) / ratio, H * 0.76)];
  const window: Box = { x: W / 2, y: H * pick(0.45, 0.44), w: ww, h: wh };
  const live = { size: pick(44, 48) };
  const light: Box = { x: pick(150, 156) + widthOf(WORDS.live, TITLE, live.size) / 2, y: pick(120, 320), w: widthOf(WORDS.live, TITLE, live.size) + live.size * 2.4, h: live.size * 1.9 };
  const mark = pick(230, 280);
  const logo: Box = { x: W / 2, y: H * pick(0.4, 0.4), w: 46, h: 46 };

  // Below the tails of letters such as g and p
  const under: CarrierStop = { at: 0, box: { x: W / 2, y: hook.y + hook.size * 0.34, w: wide, h: hook.size * 0.085 }, color: MAIN, radius: 999 };
  const stops: CarrierStop[] = [
    under,
    over(3, 0.7, { box: tag, color: MAIN, radius: 999 }),
    over(5, 0.45, { box: window, color: MAIN, radius: 26, frames: 20, arc: 0 }),
    over(9, 0.12, { box: light, color: MAIN, radius: 999, frames: 20, arc: 0 }),
    { at: Math.round((HIT - 0.45) * FPS), box: logo, color: MAIN, radius: 999, frames: 22, arc: -0.1 },
  ];
  // The underline draws itself in the first half second.
  const draw = arrive(ramp(t, 0.1, 0.62), 5);
  const dark = smooth(ramp(t, 11.7, 12.4));
  // One frame ahead, so that the logo is there on the hit itself and not on the frame after it
  const after = t - HIT + (t >= HIT ? 1 / FPS : 0);
  const dip = 60 * bump(t - (HIT - 0.42), 0.42);
  const pop = after < 0 ? 0 : arrive(ramp(after, 0, 0.16), 5) + settle(after - 0.06, 0.16, 19, 7);
  const name = fit(WORDS.name, 0.84, 150);
  // Without a logo the name takes its place.
  const nameTop = brand.logoPath ? logo.y + mark / 2 + pick(36, 60) : logo.y - name * 0.55;
  const pulse = 1 + 0.25 * Math.max(0, Math.sin(t * Math.PI * 2)) * (1 - ramp(t, 11.8, 12));

  return (
    <>
      {/* A quiet place for the words, whatever is behind them */}
      <AbsoluteFill style={{ background: `linear-gradient(transparent ${pick(40, 36)}%, rgba(0, 0, 0, 0.58) ${pick(66, 58)}%, rgba(0, 0, 0, 0.72))`, opacity: t < 3 || (t >= 9 && t < HIT) ? 1 : 0 }} />
      <Line text={WORDS.hook} from={-1} to={2.72} size={hook.size} color="#ffffff" style={{ top: hook.y - hook.size * 0.85 }} />
      <Line text={WORDS.end} from={9.6} to={11.8} size={fit(WORDS.end, 0.86, pick(150, 130))} color="#ffffff" style={{ top: H * pick(0.74, 0.66) }} />

      {/* The product's own page. It cuts in while the shape opens. */}
      {t >= 5 && t < 9 ? (
        <AbsoluteFill style={{ backgroundColor: PAGE }}>
          <Line text={WORDS.screen} from={5.5} to={8.8} size={fit(WORDS.screen, 0.86, pick(84, 100))} color={readable(PAGE, colors.textPrimary, "#ffffff")} style={{ top: window.y + wh / 2 + pick(34, 80) }} />
        </AbsoluteFill>
      ) : null}
      <AbsoluteFill style={{ backgroundColor: NIGHT, opacity: dark }} />

      {t < HIT ? (
        <AbsoluteFill style={{ clipPath: draw < 1 ? `inset(0 ${W - (W / 2 - wide / 2 + wide * draw)}px 0 0)` : undefined, transform: `translateY(${dip * -4}px)` }}>
          <Carrier stops={stops} stretch={0.25}>
            {(stop, progress) => {
              const [here, next] = [1 - ramp(progress, 0, 0.25), ramp(progress, 0.72, 1)];
              const alpha = (job: number) => (stop === job ? here : stop === job - 1 ? next : 0);
              return (
                <>
                  <Inside alpha={alpha(1)}>
                    <span style={{ fontSize: label.size }}>{WORDS.label}</span>
                  </Inside>
                  {/* The screen is as large as the shape from the start, so it grows and shrinks with it. */}
                  {stop === 2 || (stop === 1 && progress > 0) ? (
                    <AbsoluteFill style={{ opacity: stop === 2 ? 1 - ramp(progress, 0.5, 0.9) : ramp(progress, 0.3, 0.7) }}>
                      <ScreenView screen={SCREEN} />
                    </AbsoluteFill>
                  ) : null}
                  <Inside alpha={alpha(3)}>
                    <span style={{ width: live.size * 0.42, height: live.size * 0.42, borderRadius: 99, backgroundColor: ON_MAIN, transform: `scale(${pulse})` }} />
                    <span style={{ fontSize: live.size }}>{WORDS.live}</span>
                  </Inside>
                </>
              );
            }}
          </Carrier>
        </AbsoluteFill>
      ) : null}

      {/* On the hit the light is the logo. */}
      {after >= 0 ? (
        <>
          <div style={{ position: "absolute", left: logo.x - 420, top: logo.y - 420, width: 840, height: 840, borderRadius: 999, border: `${24 * (1 - arrive(ramp(after, 0, 0.5), 4))}px solid ${MAIN}`, transform: `scale(${arrive(ramp(after, 0, 0.5), 4)})`, opacity: after < 0.5 ? 1 : 0 }} />
          {brand.logoPath ? <Img src={staticFile(brand.logoPath)} style={{ position: "absolute", left: logo.x - mark, top: logo.y - mark / 2, width: mark * 2, height: mark, objectFit: "contain", transform: `scale(${pop})` }} /> : null}
          <Line text={WORDS.name} from={HIT + (brand.logoPath ? 0.2 : 0)} to={LENGTH + 1} size={name} color="#ffffff" style={{ top: nameTop }} />
          <Line text={WORDS.close} from={HIT + 0.9} to={LENGTH + 1} size={pick(42, 42)} color="#c9c9cf" mono style={{ top: nameTop + name * 1.45 }} />
        </>
      ) : null}
    </>
  );
};

const Inside: React.FC<{ alpha: number; children: React.ReactNode }> = ({ alpha, children }) =>
  alpha <= 0 ? null : (
    <AbsoluteFill style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: "0.7em", opacity: alpha, color: ON_MAIN, fontFamily: brand.fonts.display, fontWeight: 700, letterSpacing: `${TITLE.tight}em`, whiteSpace: "nowrap" }}>{children}</AbsoluteFill>
  );

/** `pnpm clip:match` writes these, so that clips from different cameras look like one film */
const LOOKS: Record<string, Look | undefined> = looks;

const music = fitMusic(timing, { endingSec: 37, landAt: HIT * FPS, fps: FPS });
/** Quieter than in the other modes, because here the voice and the clips are heard too */
const VOLUME = VOICE ? 0.26 : 0.32;
const at = (seconds: number) => Math.round(seconds * FPS);
const spoken = (voice: typeof VOICE) => voice?.speaks.map(([from, to]) => ({ from: at(voice.from + from), to: at(voice.from + to) }));
const SOUNDS = [
  land("swish", 0.35)(at(0.3)),
  land("whoosh-fast", 0.6)(at(3)),
  cue("pop", 0.7)(at(3.2)),
  land("whoosh-clean", 0.6)(at(5)),
  land("whoosh-clean", 0.55)(at(9)),
  cue("pop", 0.6)(at(9.5)),
  cue("switch-heavy", 0.7)(at(11.75)),
  land("reverse-whoosh", 0.5)(at(HIT)),
  cue("hit-soft", 0.9)(at(HIT)),
  cue("chime")(at(HIT) + 2),
];

export const FootageStarter: React.FC = () => {
  const ready = useFontsReady(FONTS);
  return (
    <AbsoluteFill style={{ backgroundColor: NIGHT }}>
      <Footage takes={TAKES.map((take) => ({ look: LOOKS[take.src], ...take }))} />
      {ready ? <Film /> : null}
      <AudioBed src="projects/example/starter-song.mp3" volume={VOLUME} duckVolume={VOLUME * 0.35} duckingRanges={spoken(VOICE)} fadeInFrames={4} fadeOutFrames={30} fit={music} />
      {VOICE ? <NarrationTrack src={VOICE.src} from={at(VOICE.from)} /> : null}
      <SfxTrack cues={SOUNDS} musicDb={(frame) => music.levelDb(frame) + 20 * Math.log10(VOLUME)} />
    </AbsoluteFill>
  );
};
