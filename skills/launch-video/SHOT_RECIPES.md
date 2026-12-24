# Launch Studio — Shot Recipe Cards

Curated SaaS launch & changelog camera grammar mapped directly to `src/kit/` primitives.
Pick 4–6 recipes per 20–35s video so every scene has distinct visual energy instead of repeating the same static frame.

---

## 1. Kinetic Hook Opener (`0.0–2.4s`, `55–75f`)
**Use when:** Opening a changelog or feature launch before the product slams in.
- **Stage:** `<Stage brand={brand} grid glow grain vignette pulse={beatPulse}>`
- **Elements:** `<FeatureBadge delay={-20} />` + `<KineticHeadline reveal="mask" delay={-24} fontSize={pick(132, 116)} />` (or `@remocn/soft-blur-in` / `@remocn/marker-highlight` for hero emphasis).
- **Rules:** <= 7 words. Product **must** appear by frame 90 (3.0s). The headline is readable on frame 0, because feeds use that frame as the thumbnail; that is what the negative delays are for.
- **Camera:** slow `1.00 -> 1.05` push with `easing: Easing.linear`, so the card never freezes.
- **Exit transition:** `zoomBlur({ direction: "in", maxBlur: 18 })` synced to `bar:2` or `drop:1`, paired with `cue("whoosh")` 4 frames before it.

---

## 2. Hero 2.5D Tilt Reveal (`2.5–4.5s`, `75–135f`)
**Use when:** Introducing the main screen / dashboard for the first time with cinema depth.
- **Primitive:** `<DeviceFrame brand={brand} url={...} tilt sheen>`
  - `tilt` starts at `rotateX: 7deg, rotateY: -5deg` and settles flat on a smooth spring while a specular sheen sweeps the top bezel.
- **Camera:** Gentle `1.00 -> 1.04` drift via `<CameraRig stops={[...]} drift={4}>` so the UI feels alive, never frozen.
- **Caption:** `<CaptionTrack beats={[{ text: "...", from: 8 }]} />` above the window (<= 14 words, muted-first).

---

## 3. Click-Zoom Action Shot (`4.0–8.0s`, `120–240f`)
**Use when:** Showing a user clicking a real button, toggling a workflow, or triggering an AI action (Screen Studio grammar).
- **Capture:** Record via `pnpm capture:demo` so you get both a 2x-DPI MP4 and `.capture.json` (cursor, clicks, zoom cues and activity, in source seconds).
- **Primitive:**
  ```tsx
  const edit = tightenCapture(capture); // actions in real time, waits at 5x
  <DeviceFrame brand={brand} url="app.example.com" tilt>
    <CapturedDemo brand={brand} capture={capture} edit={edit} />
  </DeviceFrame>
  ```
- **Audio:** `<CapturedDemo>` plays the studio click on each recorded click. Hand-built UI uses `<SfxTrack cues={[cue("click")(frame)]} />`.
- **Timing:** Show the whole screen for ~0.9s -> push in over ~28f so the camera is still when the click lands -> hold 45f while the result renders -> pull back to `1.0` or whip-pan straight into the next proof shot. `<CapturedDemo>` does this by itself; pass `cameraStops` (in `edit.at(sec)` frames) to direct it by hand.
- **Framing:** choose a zoom whose edges fall between words and cards. A label cut to "gelog" reads as a mistake.
- **Someone else's recording:** same shot with `createEdit([{ in: 9.6, out: 12.8 }, { in: 12.8, out: 17, speed: 6 }, ...])` + `<EditedVideo>` inside a `<CameraRig>`.

---

## 4. Callout Spotlight (`3.0–5.0s`, `90–150f`)
**Use when:** Drawing immediate eye-focus to one metric, badge, or UI region without a mouse click.
- **Primitives:** `<Spotlight brand={brand} stops={[{ at, x, y, width, height }]} to={...} />` as the last child of the `<CameraRig>` to dim everything else, or `<CalloutPath brand={brand} d="M ... Q ... ..." delay={22} />` to draw a line. Give `Spotlight` several stops to walk through a list.
- **Rule:** Keep the zoom at `1.22–1.38` so surrounding UI context stays recognizable, and trace only **one** SVG path at a time.

---

## 5. Whip-Pan Feature Switch (`10–14f` transition)
**Use when:** Moving briskly between two related screens (e.g. Teacher view -> Coordinator view, or Input -> Result).
- **Transition:**
  ```tsx
  <TransitionSeries.Transition
    presentation={whipPan({ direction: "left", blur: 24 })}
    timing={linearTiming({ durationInFrames: 12 })}
  />
  ```
- **Rhythm:** Place the midpoint on a `timing.json` `bar:<n>` or `hit:<n>` cue. Pair with a subtle whoosh SFX at `-4f` from transition start.

---

## 6. Beat-Locked Proof Montage (`3.0–6.0s`, `1–2 bars per cut`)
**Use when:** Showing 3–4 quick benefits, templates, or views in rapid succession during the track's high-energy section.
- **Rhythm:** Run `pnpm audio:beats <bg.mp3>` and start each `TransitionSeries.Sequence` on a bar from `fitMusic(timing, { endingSec, landAt }).bars` (video frames, already corrected for the music cut).
- **Transitions:** Hard cuts on strong `hit:<n>` cues or short `8–10f` `blurDissolve({ maxBlur: 12 })` transitions. Never use sluggish 20-frame crossfades in a montage.

---

## 7. Focused Blur Resolve (`2.0–3.5s`, `60–105f`)
**Use when:** Landing a single high-impact headline, stat, or quote between UI shots.
- **Primitive:** Use `@remocn/focus-blur-resolve` or `@remocn/soft-blur-in` on a clean `<Stage>` with `pulse={beatPulse}`.
- **Contrast:** Give the viewer visual breathing room — one bold sentence (4–6 words) centered with generous whitespace.

---

## 8. Clean Brand Outro (`2.5–3.5s`, `75–105f`)
**Use when:** Closing with URL, CTA, and brand mark.
- **Transition in:** `blurDissolve({ maxBlur: 14 })` from the final product shot.
- **Primitive:** `<OutroCard brand={brand} badge="..." headline="..." subline="..." />`.
- **Audio:** Land the song's real ending on the outro with `fitMusic({ endingSec, landAt: OUTRO_AT })` + `<AudioBed fit>` and let it ring out. Without a usable ending, fade over the final 30–36 frames. Add `cue("chime")` around outro frame 8.
- **Hold:** at least 2.5s, so the URL can be read. `OutroCard` keeps a slow push running for its whole length.

---

## Anti-Slop Motion Rules

1. **No raw opacity crossfades by default.** Prefer `blurDissolve`, `zoomBlur`, `whipPan`, or crisp hard cuts locked to musical beats.
2. **Never leave the screen dead for > 1.2s.** Either the UI updates, the camera gently breathes/pushes (`drift={3}` or slow 1.0 -> 1.06 creep), or a caption/callout advances the story. `pnpm audit:video` measures this.
3. **No bouncy cartoon springs on UI windows.** Use `SPRINGS.crisp` or `SPRINGS.smooth` for frames and typography; reserve `SPRINGS.gentlePop` strictly for small badges/pills.
4. **Always clamp camera zoom bounds.** `<CameraRig clampBounds>` guarantees zoomed-in recordings never reveal awkward blank margins.
5. **Motion blur with intent.** Enable `motionBlur` on `<CameraRig>` / `<CapturedDemo>` during fast zooms and pans; keep it off on static text cards to keep renders fast.
6. **Zero CSS animations.** Never use CSS `transition`, `@keyframes`, or Tailwind `animate-*`.
