# Launch Studio — Multi-Critic QA Rubric

Run this 5-lens audit before declaring any video ready for export (adapted from parallel multi-agent launch-video review loops). Start with the audit:

```bash
pnpm audit:video <CompositionId>            # and <CompositionId>Vertical when it exists
```

It prints measured problems and writes labelled contact sheets of the whole video plus frame-by-frame strips of the busiest moments. The measurements can't judge design: open every picture it lists (or delegate the 5 lenses in parallel to subagents on complex launches). Fix any **Blocker** before exporting.

---

## Lens 1 — Design, Depth & Visual Hierarchy
- [ ] **Clear single focal point** in every frame — never compete a giant headline, busy UI, and floating badges at the same visual weight.
- [ ] **No overlap or clipping** — captions never collide with device chrome, bottom toolbars, cursor ripples, or a face (`avoid` on `<SyncedCaptions>`); text stays within safe margins (`>= 64px` horizontal padding on 1920px canvas).
- [ ] **Studio lighting & depth** — `<Stage>` has subtle lighting/vignette/grain (no flat plastic background, no harsh gradient banding). `<DeviceFrame>` sits cleanly with crisp borders and elevation shadow.
- [ ] **Zoom framing** — no blank gutters or half-cut words at viewport edges while a zoom holds.
- [ ] **Sharp zooms** — no zoom beyond recording width ÷ on-screen frame width; no smeared compression around text.
- [ ] **Frame 0** — readable headline, no half-finished reveal. Feeds use it as the thumbnail.

## Lens 2 — Motion, Transitions & Pacing
- [ ] **Product on screen <= 3.0s** (`<= 90f` at 30fps) unless the user requested a longer cinematic teaser.
- [ ] **Transition craft** — scenes use intentional transitions (`zoomBlur`, `whipPan`, `blurDissolve`, or beat-locked hard cuts) rather than repetitive plain opacity fades. A one-shape video (recipe 9) has none: the shape carries every change.
- [ ] **Zero dead air** — no static unchanged frame longer than ~1.2s (subtle camera push/drift, cursor action, or UI update keeps momentum). Loading states in recordings are sped up or cut.
- [ ] **Even movement** — the audit reports nothing that stutters or shakes. A clip of 24 pictures a second in a film of 30 needs `speed: 1.25`, and slow motion needs a clip that was filmed faster.
- [ ] **Strips** — in every `motion-fN.png`, the move eases in and out and the blur follows its direction; no single frame jumps.
- [ ] **Zero CSS animations** — grep the video folder to confirm no `transition:`, `@keyframes`, or Tailwind `animate-*` leaked in.

## Lens 3 — 720p Legibility & Muted-First
- [ ] **Mentally downscale stills to 720p mobile width** — can you read every headline and caption effortlessly?
- [ ] **Type sizing** — headlines `>= 64px`, body/captions `>= 26px`, strong foreground/background contrast.
- [ ] **Copy brevity** — headlines `<= 7 words`, captions `<= 14 words`, balanced line breaks (no single orphaned word on line 2).
- [ ] **Muted-first comprehension** — turning off audio completely still tells the full feature story via on-screen headlines, callouts, and `<CaptionTrack>` / `<SyncedCaptions>`.
- [ ] **Vertical cut** — text and UI stay inside `useFormat().safe`; UI is laid out again for 9:16, not a shrunken 16:9 window.

## Lens 4 — Brand & Product Truth
- [ ] **Looks like the project** — put a frame next to the project's own screen or source. Colors, fonts, corners, borders, shadows and icons match. Nothing is left over from the brand template or the example video.
- [ ] **Brand tokens only** — colors and fonts come from `src/brands/<project>.ts`, never random hardcoded hexes.
- [ ] **Real UI copy & exact language** — every label, route, and CTA matches the real target codebase and language (a Portuguese product gets Portuguese labels).
- [ ] **No third-party footage** — only this product's real captures, recreations, and logos. AI-generated clips never show the product's interface, logo or text.

## Lens 5 — Audio Mix & Beat-Sync
- [ ] **Beat-locked rhythm** — if a background track exists, `pnpm audio:beats` was run and major scene transitions / camera pushes land on `bar:<n>`, `hit:<n>`, or `drop:<n>` cues. The song ends on the outro (`fitMusic`) instead of being faded mid-phrase.
- [ ] **Narration clarity** — `<AudioBed>` ducks during narration (it has the `words`, or `duckingRanges`), the audit measures the voice at least 10 LU above everything else, and SFX come from `<SfxTrack>`, whose levels are already calibrated.
- [ ] **On a phone** — the audit reports no sound that is only bass, and none that disappears in mono.
- [ ] **Mastering** — `pnpm export` brings every video with sound to -17 LUFS and prints the result; check it is within 0.5 LU and the true peak is below -1 dBTP. Clipping in the mix itself has to be fixed in the composition.

---

## Severity & Sign-off
- **Blocker (must fix now):** clipped/overlapping text, unreadable UI at 720p, product appearing after 3s, CSS animations, invented copy, a design that is not the project's, misaligned cursor/zoom target, missing ducking.
- **Polish (fix if quick):** tighten transition timing onto nearest beat, add subtle 2.5D tilt or `CalloutPath`, refine caption line break.
