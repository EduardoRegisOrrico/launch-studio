import type { ReactNode } from "react";
import { AbsoluteFill, interpolate, Sequence, useCurrentFrame, useVideoConfig } from "remotion";

/**
 * Makes a film that can play in a circle: its last frame leads into its first. What is inside plays on for `overlap`
 * frames after the end, and that tail fades out over the start. So let it move all the time, and without a sound: a
 * loop on a page is silent. `pnpm audit:video <Id> --loop` checks the seam.
 */
export const SeamlessLoop: React.FC<{ children: ReactNode; /** Frames of the fade (default half a second) */ overlap?: number }> = ({ children, overlap }) => {
  const frame = useCurrentFrame();
  const { durationInFrames, fps } = useVideoConfig();
  const fade = Math.min(overlap ?? Math.round(fps / 2), Math.floor(durationInFrames / 2));
  const tail = interpolate(frame, [0, fade], [1, 0], { extrapolateRight: "clamp" });
  // The two are added up and not laid over each other, so that a see-through film doesn't get thinner in the middle.
  const layer = (opacity: number) => ({ opacity, mixBlendMode: "plus-lighter" as const });
  return (
    <AbsoluteFill style={{ isolation: "isolate" }}>
      <Sequence name="Loop" durationInFrames={durationInFrames + fade} style={layer(1 - tail)}>
        {children}
      </Sequence>
      {tail > 0 ? (
        <Sequence name="Its tail" from={-durationInFrames} durationInFrames={durationInFrames + fade} style={layer(tail)}>
          {children}
        </Sequence>
      ) : null}
    </AbsoluteFill>
  );
};
