---
name: video-study
description: Measure how a reference video is built (shots, pace, movement, opening, sound, tempo, colors) and turn that into decisions for a new Launch Studio video in the person's own design. Use when the user gives a video file and says "make mine feel like this", or asks why a film works or how it is edited.
---

# Video Study

The result is a short list of decisions: how long the scenes are, how they change, how it opens, how it sounds. The person's product, design and words fill them. Nothing from the reference goes into the video.

**Where it fits.** This is step 1b of [launch-video](../launch-video/SKILL.md), done with numbers. Do it before the storyboard. Words are in [video-script](../video-script/SKILL.md), sound in [video-sound](../video-sound/SKILL.md).

The studio is two folders above this file. Run its commands from there:

```bash
STUDIO="$(cd "$(realpath "<folder of this skill>")/../.." && pwd)"
```

## 1. Get the file, and one sentence

- The command works on a video file. If the person sends a link, don't download it. Ask for the file, or for a screen recording of the part they mean. A recording can come without the film's sound: if the study says "silent", ask if that is right.
- Ask **what they like about it**: the speed, the opening, the movement, the sound? Their answer decides what to borrow. "All of it" usually means pace and movement.
- Leave the file where it is. Don't copy it into the studio.
- For more than one film, run step 2 on each; step 1b of launch-video says how many to study.

## 2. Run it

```bash
pnpm study:video '<path to the video>'
```

It writes `study.md`, `study.json` and pictures to `out/study/<name>/`, which Git ignores. `--out <dir>` picks another folder.

It takes films of up to 3 minutes. For a longer one, cut out the part the person means and study that. This takes 30 seconds, starting at second 60:

```bash
ffmpeg -ss 60 -t 30 -i '<path to the video>' part.mp4
```

## 3. Open every picture it lists

The numbers don't know what is in the picture. Look first, then read them again.

| Picture | What it shows | Look for |
|---|---|---|
| `shots-N.png` | One picture per shot, and one about every 2.5 s of a long shot. `s4 10.9s` is shot 4 at 10.9 s | What each scene is for: hook, product, proof, call to action. Size and place of the text. How full the screen is |
| `opening.png` | The first 3 seconds, one picture every half second | What is readable on the first frame. When the product appears |
| `changes-N.png` | One row for each change that is not a plain cut, from before to after | What really happens: a new scene, a zoom into the same one, a shape that turns into the next |

Then watch the film if you can, or ask the person to describe the sound. The command measures sound but can't tell music from a voice.

## 4. Keep facts and judgement apart

- **Measured:** length, size, frame rate, loudness, silences, how much of the time something moves, colors by screen time.
- **Estimated:** changes, shots, tempo. A clean cut is almost always found. A dissolve or a whip-pan can be missed or counted twice. A film that changes shape without stopping has few "shots", whatever happens in it. Correct the count with the pictures, and say that you did.
- **Your judgement:** what a scene is for, why it works, the mood. Write "I think", and name the picture it comes from.

If a number and a picture disagree, believe the picture. The output has its own list, "What to trust". Read it: it changes with the film.

## 5. Write it into REFERENCES.md

`pnpm new:video` creates `src/projects/<project>/<slug>/REFERENCES.md` with a table. If you also take films from the Lowkey catalog, run `pnpm ref:lowkey refs` first, because it writes the whole file. Fill in one row per film. Under the table, add three short parts for each one:

- **Measured:** the lines from `study.md` that matter for what the person likes.
- **Seen:** what the pictures show, with times.
- **We do:** the decisions, in studio terms (next step). This is the part you use later.

## 6. Turn it into studio decisions

Recipes are in [SHOT_RECIPES.md](../launch-video/SHOT_RECIPES.md).

| The study says | Decide |
|---|---|
| Shot lengths, with a tempo | Count them in **beats** (the Beats column in `study.md`), not in seconds. Give your scenes the same number of beats of your own song, with `fitMusic(...).bars` |
| Shot lengths, no steady beat | Keep the proportions: which scenes are short, which one is long, where it speeds up |
| Mostly cuts | Recipes 3, 5 and 6 |
| Distance from a change to the nearest beat | Compare it with the length of a beat, printed next to it. If the changes sit close to the beats, start each scene on a bar or a `hit:<n>`. A slow change is timed at its middle, so it can land on the music and still measure far from it: ask the person to check those by ear |
| A burst of very short shots | Recipe 6 for one short stretch, with the product's own screens. Avoid big jumps between light and dark: more than 3 flashes a second can cause a seizure in some people |
| Dissolves | `blurDissolve({ maxBlur: 12 })`, 8–14 frames at 30 fps. Not a plain fade |
| A fast move, new scene from the side | `whipPan()` (recipe 5) |
| A fast move, straight through the picture | `zoomBlur()` |
| A fast move, same scene but closer | Camera stops on `<CameraRig>`, or recipe 3 for a click |
| One shape changes into another without a cut | Recipe 9 |
| Changes through an empty screen | Let one scene leave before the next enters. Recipe 7 for the line between them |
| Something moves 90% of the time or more | A slow push under every hold: `drift` on `<CameraRig>` |
| Still for 1 s or more | It wants you to read. Keep the pause, but add a slow push: the studio's limit for a dead screen is 1.2 s |
| First change, and `opening.png` | Length of the hook, and what is on frame 0. Your product is on screen by 3 s, even if theirs is not |
| Last shot | Length of the outro. Never under 2.5 s |
| Tempo | Choose a song near it, then run `pnpm audio:beats` on that song. A tempo can be borrowed, the song can't |
| Loudness | Nothing. The studio exports every video at -17 LUFS |
| Colors | Only the balance: light or dark, and how rare the accent is. The colors come from the project's own files |
| Text in the pictures | Words per screen, lines, place and size. Then the studio's limits: 7 words in a headline, 14 in a caption |

Then go on with the storyboard, step 2 of launch-video. It names the references in one line above the shot list.

## 7. What stays with them

- Footage, screenshots, characters, logos, icons, fonts made for the brand.
- Words, music, sound effects, the voice.
- The one shot people would recognise. If someone could name the other company from yours, change it.
- The same scenes in the same order with the same framing. Take one or two ideas, not the whole film.

The pictures in `out/study/` are frames of somebody else's film. They are for looking. Don't publish them, commit them or use them as a first frame for an AI clip.

## Worked example

The reference is the studio's own example, `Example-StarterLaunch`, exported to an MP4. The person makes an app with shared shopping lists and says: "I like how it never stops."

**Measured:** 16.0 s at 60 fps. No cuts, 4 fast moves, at 1.42, 7.30, 9.85 and 11.98 s. Shots of 2.8, 11.8, 5.1, 4.3 and 8 beats. Something moves 100% of the time. 119.9 BPM, so a beat is 500 ms and a bar 2 s. From a change to the nearest beat: 187 ms. Heard from the first frame to the last. One background color fills 87% of the screen time, the accent 6%.

**Seen:** `changes-1.png` has no new scene in any row. A window slides up and pushes the headline out, the camera goes into one of the window's pictures, that picture turns from wide to upright, then it shrinks to a small bar. In `shots-1.png` the bar is part of the logo. So it is one shape and no cuts, and "5 shots" is only the machine's count. `opening.png`: 6 words, readable on the first frame, and the window is on screen in the picture at 1.5 s. The 187 ms look loose, but all 4 changes are slow ones, timed at their middle. The example's code times them from the bars of its song.

**We do:**

1. Recipe 9, with the round checkbox of the app as the shape, in the app's green.
2. Rounded to whole beats, the plan is 3, 12, 5, 4 and 8: 32 beats, or 8 bars. The person's song is at 104 BPM, so a bar is 2.3 s and the film is 18.5 s. The outro gets the last 2 bars, 4.6 s.
3. Headline of 6 words or less, complete on frame 0. The list is on screen after 3 beats, at 1.7 s.
4. Something always moves: a slow push under every hold.
5. Left out: the orange, the export window, the idea of a video inside a video, the song.
