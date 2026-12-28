# Launch Studio — Shot Recipe Cards

Curated SaaS launch & changelog camera grammar mapped directly to `src/kit/` primitives.
Pick 4–6 recipes per 20–35s video so every scene has distinct visual energy instead of repeating the same static frame.
Recipe 9 is the exception: it is the structure of a whole video, without cuts. Recipe 10 is its main move, and works in any film.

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

## 9. One Shape, No Cuts (a whole video, `15–30s` at 60 fps)
**Use when:** Each step of the story comes out of the one before it. In `src/projects/_example/StarterLaunch.tsx` (960 frames, 16s) a text cursor becomes the Export button, the button splits into three files, one file opens into a scene, and the scene becomes the bar of the logo.
**Skip it when:** The features don't lead to one another (use recipes 1–8), or the product is shown in recordings. The shape needs the exact position of everything it turns into, so the example draws its whole window in React.

**Take the structure and the helpers, not the look.** The orange, the export window, the board scene, the copy and the triangle are Launch Studio's. Your shape is a part of your product's interface, in its color.

**How the file is organised, top to bottom:**
- **Clock:** `fitMusic(...).bars` gives `LAND, CLICK, RESULTS, OPEN, TURN, FLATTEN` (frames 99, 219, 339, 459, 579, 699), and `OUTRO_AT` is 760. Every other time is an offset from one of these names, such as `OPEN - 50`.
- **Tempo:** the offsets assume bars of 120 frames. `BEAT = FPS / 2` is one beat only at 120 BPM; for another song use `FPS * 60 / timing.bpm`. A faster song also makes offsets collide: the Master file is done at `CLICK + 86` (305), and its row already starts to lift at `RESULTS - 36` (303).
- **Motion helpers:** `mix`, `ramp` (clamped 0 to 1), `ease` (a ramp through `CAMERA_EASE`), `spring` (kit presets at `FPS`), `bump` (0 to 1 to 0). Copy them as they are.
- **`useLayout()`:** every position the window and the shape share, mostly as `Box`es (centre, width, height) in world pixels: `caret`, `button`, `thumb(i)`, `scene`, `wide`, `tall`, `mark`. `pick()` holds the 16:9 and 9:16 values, so one component serves both entries in `src/registry.ts`.
- **`useCamera(l)`:** nine stops. `deep = l.wide.w / thumb.w` is the zoom that makes the small picture as wide as the full scene (6.35 in 16:9, 3.46 in 9:16), and `file` aims it at `l.scene`. `clampBounds: false` is an exception to rule 4 below: the push to the button looks past the canvas edge, where there is only `Stage`.
- **`useProject(camera)`:** turns a world box into a screen box. In `Film`, the window and the pointer are inside the camera's transform. The shape is drawn between them, outside it, at the projected box, so it stays sharp at 6x.
- **`Orange`:** decides who draws the shape at each moment:

| Frames | The shape is | Drawn by | What changes it |
|---|---|---|---|
| 0 to `CLICK` | Text cursor, then button | `Button` | `mix` from `l.caret` to `l.button`, plus `windowRise` so it lands with the window |
| `CLICK + 6` to `CLICK + 42` | Three drops | `Button` | `clipPath` drains the button; each drop leaves at `dropAt(i)` and falls for `FALL` (20) frames |
| `CLICK + 28` to `OPEN - 50` | Progress rings and pictures | `Status`, `Thumb` | `rendered(frame, i)`, inside the window |
| `OPEN - 50` to `FLATTEN` | Picture, 16:9 scene, 9:16 scene | `Card` | The camera, then `turnAt`: height starts 10 frames before width |
| `FLATTEN + 6` to the end | Bar of the logo | `Card` | `flat` and `slim`. `Outro` draws the triangle; both use `outroPush`, so they stay together |

- **Handovers:** `Thumb` and `Card` both draw `LaunchScene`, which takes any `box`. They swap at `OPEN - 50`, after the file's badge has scaled away. For a new step, write one component like this and use it on both sides of the swap.
- **`LaunchScene`:** two layouts, written at widths 1320 and 462. `across()` mixes them by `turn.narrow`, `down()` by `turn.rise`. The title has fixed `<br />`s, because automatic wrapping would jump during the turn.
- **`Line`:** captions outside the camera. Each part has its own `at`; `ARRIVALS` holds the four ways letters come in.
- **Measure again for your video:** `l.caret` (it sits after this headline's last letter), `pick(770, 1190)` in `Hook` (where the window starts pushing the headline), the `#ffffff` text on the shape, and the logo numbers in `Card` and `Outro` (a 176×26 bar in a 240 box, from `logo-mark.svg`).

**60 fps:**
- `pnpm new:video` writes 30: `const FPS` in the component and `fps` in each `src/registry.ts` entry. Export one constant, like `STARTER_LAUNCH_FPS`, and use it in all of them.
- Pass `fps: FPS` to `fitMusic`. The default is the timing file's 30, and forgetting it gives no error: these bars would start at 9, 70, 130.
- Springs keep their length in seconds (`smooth` is 99% there after 37 frames). Values counted in frames don't: `delay`, `wordStagger`, `AudioBed` fades, and the frame counts in recipes 1–8. Double those.
- Slow moves tick. Moving down 0.1 px per frame, plain text and a box placed with `left`/`top` stand still for nine frames, then jump a whole pixel. `SMOOTH_TEXT` cuts the text's jumps to about a quarter pixel. `floating(box)` moves a box on every frame; multiply lengths inside it by `FINE` (8). `placed(box)` is the plain version, used for the fast drops.

**Cues in `SOUNDS`:**
- **Time:** a cue uses the same constant as its picture: `dropAt(i) + FALL` is a drop landing, `file.done` a check appearing. `click` and `pop` peak within 2 ms, so they go on the event's own frame.
- **Whoosh:** the file lasts 320 ms and peaks at 139 ms, 8 frames in at 60 fps (4 at 30). So `cue frame = frame that should be loudest - 8`. `cue("whoosh")(OPEN - 34)` starts at 425 and peaks at 433, in the dive; the others peak at 81, 581 and 721.
- **Volume:** palette level × cue volume × `10 ** ((musicDb(at) + 22) / 20)`, at most 1. `musicDb` is `music.levelDb(frame) + 20 * Math.log10(MUSIC_VOLUME)`. At `CLICK` that is -29.4 dB, so the click plays at 1.33 × 0.43 = 0.57. `musicDb` ignores `duckingRanges`.
- **Music:** `fitMusic` starts the song 20 frames in and skips 24s at `TURN`, the phrase start closest to `jumpNear`, so the hit at 37s lands on `OUTRO_AT`.

**Verify:** `pnpm typecheck`, then `pnpm audit:video <Id>` and `<Id>Vertical`.
- **Moves:** a strip covers only a quarter of a second at 60 fps. Give each change its own range: `--frames 400-470` prints the dive as `motion-f429.png`.
- **Handovers:** the sheets show two frames per second and step over them. Compare stills from both sides: `pnpm still src/index.ts <Id> out/f408.png --frame=408`, then 409.
- **Cursor:** a still of frame 0 in both formats shows whether `l.caret` still follows the headline.
- **Sound:** the audit measures loudness, clipping, gaps, the voice over the music and what a phone plays, not sync. Check sync with the whoosh formula above.

---

## 10. One Shape Turns Into Another (`0.3–0.7s`, `10–20f`)
**Use when:** One thing becomes the next: a line opens into a window, a button into a checkmark, the window into the logo. It is also the way over a cut, because the eye follows the shape.
- **Primitive:** `<Morph stops={[...]} />`, once, above all scenes. Each stop is a whole outline in pixels, and the frame on which it is there:
  ```tsx
  const LOGO = "M12 2L22 20H2Z M4 22H20V24H4Z"; // the `d` of the logo's SVG
  <Morph
    stops={[
      { at: 0, d: boxPath({ x: W / 2, y: 700, w: 620, h: 14 }, 99), color: brand.colors.primary },
      { at: 150, d: boxPath({ x: W / 2, y: H / 2, w: 1400, h: 790 }, 26), frames: 20 },
      { at: 390, d: fitPath(LOGO, { x: W / 2, y: H * 0.4, w: 240, h: 240 }), frames: 22 },
    ]}
  >
    {(stop, progress) => (stop === 1 ? <ScreenView screen={SCREEN} /> : null)}
  </Morph>
  ```
- **Parts:** when the next shape has more parts, they split off, and holes open from a point. A split reads best when it is short (5 frames) and lands on a hit.
- **`melt`** (default 0.3) lets the side in front leave first, like something soft. Use 0 for a hard, technical look.
- **What is inside** is cut out by the outline. Fade it in during the last third of the way, and out during the first.
- **Rules:** one color, or two that are close. Not more than one such change every two seconds. Simple outlines: a logo with fine lines turns to noise on the way, so take its largest part first and let the rest appear on the hit.
- **Over a cut:** put `at` so that the shape has done a third of its way when the picture changes.

---

## 11. A Loop Without a Seam (`3–8s`)
**Use when:** The film plays in a circle: a hero on a web page, a screen at an event, a GIF in a README.
- **Best:** make everything come back by itself. Whatever turns or drifts does a whole number of rounds in the length of the film: `Math.sin((frame / durationInFrames) * Math.PI * 2)`.
- **Otherwise:** `<SeamlessLoop>` around the scene. It plays on for half a second after the end, and that tail fades out over the start. It works for drifting shapes, clouds, water and footage. A headline would be there twice for a moment: keep text still over the seam, or outside of it.
- **Sound:** none. A page plays it silent.
- **Check:** `pnpm audit:video <Id> --loop` compares the last frame with the first.
- **Export:** `pnpm export <Id>`, and use the `-changelog.mp4` with `<video autoPlay muted loop playsInline>`.

---

## Anti-Slop Motion Rules

1. **No raw opacity crossfades by default.** Prefer `blurDissolve`, `zoomBlur`, `whipPan`, or crisp hard cuts locked to musical beats.
2. **Never leave the screen dead for > 1.2s.** Either the UI updates, the camera gently breathes/pushes (`drift={3}` or slow 1.0 -> 1.06 creep), or a caption/callout advances the story. `pnpm audit:video` measures this.
3. **No bouncy cartoon springs on UI windows.** Use `SPRINGS.crisp` or `SPRINGS.smooth` for frames and typography; reserve `SPRINGS.gentlePop` strictly for small badges/pills.
4. **Always clamp camera zoom bounds.** `<CameraRig clampBounds>` guarantees zoomed-in recordings never reveal awkward blank margins.
5. **Motion blur with intent.** Enable `motionBlur` on `<CameraRig>` / `<CapturedDemo>` during fast zooms and pans; keep it off on static text cards to keep renders fast.
6. **Zero CSS animations.** Never use CSS `transition`, `@keyframes`, or Tailwind `animate-*`.
