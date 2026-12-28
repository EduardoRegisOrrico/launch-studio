---
name: one-object
description: Build a launch video around one object that never leaves and keeps changing its job, such as a dot that becomes a button, a screen, a status light and the logo. Has a table of ways to hand the object from scene to scene, with frame counts, and tested code for six of them. Use when scenes feel unrelated, when transitions look like effects, when the user wants a seamless or continuous video, or when one thing (a link, a card, a cursor) goes through the whole product.
---

# One Object

The result is a video in which each scene grows out of the one before it, because the same object is in both.

**Where it fits.** After [film-idea](../film-idea/SKILL.md). Recipe 9 in the studio's `SHOT_RECIPES.md`, "One Shape, No Cuts", is the pure form: one shape, no cut at all. This skill adds what 13 finished films do ([STUDY.md](../film-idea/STUDY.md)): the object may cross **real cuts**, swap its look, and leave the frame for a moment.

[example.tsx](./example.tsx) is a 16 s film that uses every part below. Render it first and look at it:

```bash
cd <studio folder>
pnpm exec remotion render <folder of this skill>/example.tsx OneObjectExample out/one-object.mp4
```

It plays `public/projects/example/starter-song.mp3`. If that file is missing, `node scripts/audio/starter-sounds.mjs` makes it. A studio without that script needs any song of 120 BPM under that name.

## 1. Choose the object

It must pass all four:

1. **It is in the product**: a control, a cursor, a mark, a card, a file. Not a decoration.
2. **It has a simple outline**: dot, pill, card, line, ring. A simple outline can turn into another one.
3. **It has one color that nothing else has**, at least until the end.
4. **It can be the logo**, or a part of it: the dot of the i, a stem, a corner, a square.

Then write its jobs, 4 to 7, each one a verb. If two neighbours have the same verb, drop one.

> full stop → *is pressed* as a button → *opens* as the next screen → *says yes* as a status light → *is the door* to the last scene → full stop of the promise

From the study: a record that is a letter, a button, a wave, an album and a logo. A link that is a ticket, a code, a label and a poster. A text cursor that wipes, selects, measures and becomes the stem of the logo.

## 2. Hand it over

`at` is always the frame on which the move is **complete**. That frame goes on the beat ([song-cut](../song-cut/SKILL.md)). Frame counts are for 30 fps.

| From → to | Move | Frames | Part |
|---|---|---|---|
| Two scenes with nothing in common | The object travels, and a plain cut happens while it flies, at 75 to 85% of the way | 17 | `<Carrier>`, `carryCut()` |
| Button, card or chip → the next full scene | It is pressed, then grows past the frame. It only gets faster. Width leads height by 2 frames | 3 + 9 | `press()`, `<GrowInto>` |
| Dot in the picture → a colored world | The circle grows from the object | 5–9 | `<GrowInto shape="circle">` |
| Something small and flat → the next scene | The camera dives through a full stop, a status dot, the inside of an O | 11 | `<Dive>` |
| A place → another place or theme | A clean edge crosses. It moves the way the text is read, or leans like the logo | 7 | `<EdgeWipe>` |
| Cause → result | The object turns over. What is on it changes when it is edge-on | 14 | `<TurnOver>` |
| A name in a headline → the same name in the interface | Draw the text once, move and scale it, show the real row when it lands | 17 | `<Carrier>` with the text as children |
| One screen → one of many | The full screen turns out to be a card. Pull back, the others are around it | 14–20 | `CameraRig` of the kit |
| Dark setup → bright use | The theme flips in **one frame**, while the object is moving, on a half beat | 1 | one component that reads `frame < FLIP` |
| Same object, new surroundings | The object holds still. Only the world behind it changes, once for each beat | 1 each | one layer above a `<Sequence>` for each world |

**Hide the swap where both shapes are the same:** edge-on, as a thin line, as a full frame of one color, or at top speed. If you can see the frame of the swap when you step through it, move it.

**The code.** Copy [parts/handover.tsx](./parts/handover.tsx) into the video's folder. The rule that makes it work: **draw the object once, above all scenes, never inside one.** Then a scene below can be cut without the object noticing.

```tsx
const stops: CarrierStop[] = [
  { at: 0, box: DOT, color: BRAND, radius: 999 },
  { at: grid.at(3), box: BUTTON, color: BRAND, radius: 999 },
];
const CUT = carryCut(stops[1]);

{frame < CUT ? <SceneOne /> : <SceneTwo />}
<Carrier stops={stops} scale={press(frame, grid.at(4))}>
  {(stop, p) => (stop === 1 || p > 0.8 ? <Label /> : null)}
</Carrier>
```

- The background color of a scene that grows out of the object is the object's color. That is why nobody sees a border.
- `<Dive to>` is about 1.3 × frame width ÷ width of the shape. Draw the shape with `borderRadius` or SVG. A dive into a screenshot or a video turns soft.
- What is behind `<GrowInto>` stays mounted until `at`.

## 3. How things move

Measured in the 13 films, and the same in almost all of them:

| The object | Curve | Frames |
|---|---|---|
| **Leaves, or takes over the frame** | Faster and faster, never slows down | 4–9 |
| **Arrives and stays** | Full speed on the first frame, then the step halves each time | 4–7, a character or a parcel up to 12 |
| **Goes from place to place in view** | Slow, very fast, long soft landing. `TRAVEL` in the parts is fitted to one of the films | 11–17, at most 24 |
| **Falls** | Faster and faster, then a dead stop on the beat | 7–14 |
| **Holds** | Grows 2 to 4% a second, so that it is never frozen | the whole hold |

- **Only things with weight bounce**: a character, a bag, a parcel. Type, cards and logos never do.
- **Fast cause, slow echo.** The state changes in one frame. Three or four details follow over the next 15.
- **A hang before the last hit.** The object goes up in 8 frames, hangs for 6, and falls in 2. The hit of the song is the landing.
- **Drawn by hand** means a new drawing every 2 or 3 frames, about 12 a second, while the camera runs smoothly at full rate.

## 4. The last job is the logo

- The last scene shrinks to its shape, and the shape takes its place in the mark.
- The object lands as the missing piece: the dot, the bar, the last square.
- The picture closes to a line, and the line is the stem of the first letter. The other letters come out from behind it, 2 to 4 frames apart.

Then stop. The finished logo and the address stay still for 2.5 s. Several films in the study give it half of that, and it is their weakest moment.

## 5. When it goes wrong

| You see | Do this |
|---|---|
| The eye jumps at a cut | The object is not where it was one frame earlier. Compare the two frames. Or the cut is too early: move it towards 80% of the way |
| Half letters inside a growing button | Show the next scene only in the second half. `<GrowInto>` does |
| A border flashes on the last frame of a dive | `to` is too small, or the colors differ by one step |
| It looks like an effect | The object has no reason to go there. Give it a job, or use a cut |
| It is the same trick again | Three times at most, and each time with another result. Take another row of the table |
| The product gets lost | Every second scene shows the real interface, large, for 2 s or more |
| It takes days | Use the parts for 2 or 3 handovers and plain cuts on the bar for the others |

**Not for** a product that needs four detailed screens explained one after another. Use a real recording there, and let the object only open and close the film.

## Before you hand it over

- [ ] The jobs of the object are a list of verbs, and all of them come from the product.
- [ ] You stepped through every handover frame by frame, for example in the `motion-f*.png` strips of `pnpm audit:video`.
- [ ] Each handover ends on its beat. No kind of handover is used more than three times.
- [ ] The real interface is on screen by 3 s, and large at least twice.
- [ ] It still works in 9:16, with its own boxes, not a crop.
