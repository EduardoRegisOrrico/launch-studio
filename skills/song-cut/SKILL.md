---
name: song-cut
description: Cut a launch video to its song so that every change feels played. Measure the real tempo and the bar lines, choose the stretch of song, put the drop on the turn of the story, land moves on the beat or just before it, and leave holes for the voice and for silence. Use when a video is built around music, when the user says cuts feel late, off the beat or random, when a drop should hit on a moment, or when text must appear on a spoken word.
---

# Song Cut

The result is a video whose length is a number of bars, with its turn on the drop, and a table that shows how far each change is from its beat.

**Where it fits.** After the plan ([film-idea](../film-idea/SKILL.md)), in step 3 of the studio's `launch-video` skill, before scene lengths are fixed. Levels, effects and mastering stay in `video-sound`.

The numbers here were measured on 13 finished films ([STUDY.md](../film-idea/STUDY.md)). Five of them put their big changes **on the beat**: typical distance 11 to 15 ms, less than half a frame. General Translation leads its song by almost a frame (27 ms). None of the six trails its beat as a habit.

## 1. Measure the song

```bash
node <folder of this skill>/scripts/song-sheet.mjs song.mp3
```

Needs `ffmpeg`, takes about a second. It prints the tempo with two decimals, the first beat, holes, the length of whole bars, and one line for each bar with its level and its low end. `DROP`, `break` and `no low end` mark the bars where the song changes.

- **Tempo.** Use both decimals: 1% off is a quarter of a second after 30 s. The studio's own `pnpm audio:beats` gave a wrong tempo on 4 of 8 finished films, and one a little off on 3 more. Those were full mixes with a voice, so a clean song is easier, but compare the two. If they disagree, give the good one to the studio: `pnpm audio:beats song.mp3 --bpm 121.3`.
- **Bar line.** The beat is measured, the start of the bar is a guess. It was right on 3 of 7 films. Find the "one" by the form: a drop, a break or a new instrument almost always starts a bar. Then run again with `--one <second>`.
- **"Not one steady grid"** means a live band, a tempo change or no drums. Then the voice leads (step 7).

## 2. Choose the stretch

1. Find the drop, or the bar where the song opens up.
2. Count back the bars that the story needs before its turn.
3. Play from there, **uncut**. One straight stretch keeps the song's own build. Cut a song only when its form can't fit, and then only on a bar line with `fitMusic`.
4. The video ends on a bar line, or on the last beat plus half a second of silence.

```ts
import { songGrid, startForDrop } from "./grid";

const { startSec, one } = startForDrop({ dropSec: 49.92, dropBar: 5, bpm: 121.3, fps: 30 });
const grid = songGrid({ bpm: 121.3, one, fps: 30 });
grid.at(5);      // frame of the drop
grid.at(3, 2.5); // the "and" after beat 2 of bar 3
grid.length(12); // frames of a 12-bar video
```

Copy [parts/grid.ts](./parts/grid.ts) and [parts/SongTrack.tsx](./parts/SongTrack.tsx) into the video's folder. `<SongTrack>` plays one stretch and can dip for a few frames. Use the studio's `<AudioBed fit>` when the song has to be cut to length.

## 3. Land on the beat, or up to one frame early

A frame lasts 33 ms, so a change can rarely sit exactly on a beat. Choose the frame before it. That is a judgement, not a law: a sound just after its picture is how the world works, and a picture after its sound looks like a mistake.

- **Round down.** `songGrid` does. The studio's `cueFrame()` and `snapToBeat()` round to the nearest frame, so about half of their frames are up to 17 ms late. Few people see that alone, but it adds to every other small delay. For a hard cut, take the frame from `songGrid`.
- **Put the end of a move on the beat, not its start.** Count the frames of the move backwards.

| Change | This frame sits on the beat |
|---|---|
| Hard cut | The first frame of the new scene |
| Fall, stamp, slam | Contact |
| Button | Its smallest size |
| Wipe | The last frame. When it is slower than 10 frames: the one where the edge is fastest |
| Growing into the next scene, dive | The first frame that is full |
| Word that flips | The last letter in place. It starts 4 to 5 frames earlier |
| Number | The last digit stops |
| Slow camera move | Nothing. It runs through |

## 4. Which beats

- **Bar lines** carry the story: new place, new fact, click, result. One film has ten bars and exactly one story event on each.
- **Beats** carry the parts of one event: press, open, land.
- **Half and quarter beats** only for things that are the same: list items, languages, themes. Nobody reads them.
- **Get faster, then stop.** A list of ten greetings: four for 2 beats each, two for 1 beat, four for half a beat, then the product stands still. A hook whose changes come after 1, ½, ½, ¼, ¼ and ¼ of a beat.
- **Slow down to arrive.** Cuts after 3, 3, 3, 4, 4, 5, 6 and 7 frames brake like a wheel, and the eye rests on the last one. Good for "many, and this one".
- **Follow the kick when it is uneven.** In hip-hop, trap and funk the kick is not on every beat. Find it by ear or in the waveform, write it down once and repeat it: `grid.pattern(1, 8, [1, 2.5, 4, 6], 2)`.
- **Leave some beats alone.** A film where every beat has a cut has no accents. Calm scenes skip whole bars.

## 5. Let song and voice take turns

One film for a translation product shows the whole method, in 30 seconds:

| Part | Voice | Song |
|---|---|---|
| Problem, 0 to 7 s | Talks | Thin: little bass, narrow, low |
| The old word is deleted | Stops | 70 ms of nothing |
| Just before the turn | – | A rising sound, 0.8 s |
| **Turn, on the drop** | – | Full, wide. The scene opens up at the same frame |
| The list | One greeting in each language, on its picture, like part of the song | Full |
| Demo | Three lines of 1.5 to 3 s, each followed by a gap | A little lower |
| Logo | Name and promise | Comes down, ends |

- **Nobody talks on the drop.** Stop the voice at least half a second before it and start again after it. The same for the most important click.
- **Under the voice, take the bass away, not only the volume.** Choose a stretch where the song is thin, or lower it with `dips`. Distances in LU are in `video-sound`.
- **Words can be an instrument.** Short spoken words, one for each bar or beat, sit in the song like a sample. Record each as its own file and place its first sound on the beat.

## 6. Silence

The cheapest strong effect in all 13 films. Something stops, the listener leans in, the next thing lands.

| Where | How long | |
|---|---|---|
| The moment something is deleted or switched off | 2–3 frames | |
| Before the drop | 4–11 frames | Up to one beat. The hit that follows was 25 to 50 dB louder |
| Before an answer or a punchline | 9–19 frames | Only the voice stays |
| After the last beat | 15–30 frames | The logo stands in silence |

```tsx
<SongTrack src="..." startSec={startSec} dips={[{ from: DROP - 7, to: DROP }]} />
```

The song is back at full level **on** the frame `to`. Keep holes under 1.2 s, and move something small through the longer ones, or it looks like the video stopped.

Wide and narrow work too: mono and dull for trouble, full stereo and bright for relief. Prepare two files with `ffmpeg` and change over on a bar line.

## 7. When the voice leads

The words are the grid, and the song is a bed.

```ts
import { wordFrame } from "./grid";
const at = wordFrame(captions.words, "Mondays", { fps: 30, from: LINE_3 });
```

- **Text comes 0 to 1 frame before its word.** A number is complete on the word itself. An object may come up to 5 frames early. Nothing comes after.
- **Leave the voice out where the picture can tell it alone.** Films led by a voice had gaps of 0.6 to 6 s, and the best jokes and the best product shots were in them.
- **A series without a beat needs a rule of its own.** To build tension, make each shot about 0.7 of the one before: 18, 13, 9, then 6 frames. Keep one shape in the same place across the cuts, so the eye never has to search. If the shots jump between light and dark, stay under 3 jumps a second.
- **Footage that repeats is a clock too.** A needle, a wheel or a printer: cut to the next angle a whole number of cycles later, at the same point of the cycle, and the machine never misses a beat.
- `captions.words` comes from `pnpm audio:tts`. For the person's own recording, transcribe it with word times first.

## 8. Endings

- **Stop on the last beat**, then 15 to 30 frames of silence under the logo. The safest one.
- **Ring out:** one low note under the last picture. For calm films.
- **Leave out the last "one".** The song stops on beat 4 and the ear finishes it.
- **Not** a slow fade in the middle of a phrase. It says "we ran out of time". Fade over 10 to 20 frames after a bar line if there is no other way.

## 9. Check it

List the frames that should be on a beat, then measure them in the finished file:

```bash
node <folder>/scripts/song-sheet.mjs out/video.mp4 --bpm 121.3 --one 0.5 --events 14,29,44,237,356,370,385,415
```

- `ok` is from one frame early to half a frame late. `LATE` has to move. "More than a frame early" is right for a move that ends later, and wrong for a cut.
- The last line compares the typical distance with random times. If they are close, the video is not cut to this song.
- Don't argue about less than 15 ms. With clear kicks the beat is known to about 5 ms, in a dense song to about 15.
- List **every** big change, not only the ones that you think are on the beat. A hand-picked list always looks good.
- A test at one tempo proves little: a quarter beat is so short that any frame is near one. Measure against half beats, as the script does.
- You can't hear it. Say so, give the table, and ask the person to listen once with headphones and once on a phone.

## Before you hand it over

- [ ] The tempo has two decimals and was checked on the last beat of the video, not only on the first.
- [ ] The turn of the story and the drop are the same frame.
- [ ] The length is a number of bars, or the voice led and you said so.
- [ ] No change is late. The voice is silent on the drop.
- [ ] There is one hole, and it is before the thing that matters most.
- [ ] The song may be used by this account.
