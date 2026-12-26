import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { launchStudioBrand as brand } from "../../../brands/launch-studio";
import { CAMERA_EASE, KineticHeadline, springProgress } from "../../../kit";

/**
 * The small video that gets audited inside `LaudoVideo`. It exists twice:
 *
 *  - `corrigido={false}`: three faults planted on purpose, one per check of `pnpm audit:video`
 *    (empty first frame, empty screen, nothing moves).
 *  - `corrigido`: the same film with only those three things repaired.
 *
 * Both are registered, so `laudo.json` can be regenerated from the real command.
 * It is drawn in fixed 1920x1080 pixels because the film also shows it as thumbnails.
 */
export const RASCUNHO_DURATION = 180;
export const RASCUNHO_SIZE = { width: 1920, height: 1080 };

const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

const TIMES = {
  // Title arrives late, leaves early, and the card holds its breath for two seconds.
  rascunho: { title: 14, titleOut: 50, card: 74, turn: 148 },
  corrigido: { title: -24, titleOut: 56, card: 54, turn: 118 },
};

export const Rascunho: React.FC<{ corrigido?: boolean }> = ({ corrigido = false }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const at = corrigido ? TIMES.corrigido : TIMES.rascunho;

  const leave = interpolate(frame, [at.titleOut, at.titleOut + 8], [0, 1], {
    ...CLAMP,
    easing: CAMERA_EASE,
  });
  const enter = springProgress(frame, fps, at.card, "crisp");
  const turn = springProgress(frame, fps, at.turn, "smooth");
  const mix = (from: number, to: number) => from + (to - from) * turn;
  // The repair for "nothing moves": the whole picture keeps closing in.
  const push = corrigido ? interpolate(frame, [0, RASCUNHO_DURATION], [1, 1.12]) : 1;

  const width = mix(1180, 470);
  const height = mix(664, 836);

  return (
    <AbsoluteFill
      style={{
        ...RASCUNHO_SIZE,
        backgroundColor: brand.colors.surfaceSubtle,
        overflow: "hidden",
      }}
    >
      <AbsoluteFill style={{ transform: `scale(${push})` }}>
        {leave < 1 && (
          <AbsoluteFill
            style={{
              alignItems: "center",
              justifyContent: "center",
              opacity: 1 - leave,
              transform: `translateY(${-90 * leave}px)`,
            }}
          >
            <KineticHeadline
              brand={brand}
              text="Um vídeo, dois formatos"
              highlight="dois formatos"
              reveal="mask"
              delay={at.title}
              fontSize={168}
              maxWidth={1500}
            />
          </AbsoluteFill>
        )}
        {frame >= at.card && (
          <div
            style={{
              position: "absolute",
              left: 960 - width / 2,
              top: 540 - height / 2 + (1 - enter) * 520,
              width,
              height,
              borderRadius: 40,
              opacity: Math.min(1, enter * 3),
              backgroundColor: brand.colors.primary,
              color: "#ffffff",
              display: "grid",
              placeItems: "center",
              fontFamily: brand.fonts.display,
              fontWeight: 700,
              fontSize: mix(210, 170),
              letterSpacing: "-0.04em",
            }}
          >
            {turn < 0.5 ? "16:9" : "9:16"}
          </div>
        )}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
