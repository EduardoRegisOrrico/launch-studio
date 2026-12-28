---
name: moving-words
description: Make on-screen text act instead of fade in. Edit a sentence in place, let typed words operate the screen, land words on a voice or a beat, lock a number digit by digit, and show several languages correctly. With tested code. Use when a launch video has headlines, a search or prompt field, a key number, a narrator whose words appear, kinetic typography, or a translation feature, or when the user says the text looks like slides.
---

# Moving Words

The result is text that does something: it changes its own meaning, runs the interface, or falls on a spoken word. And it can still be read.

**Where it fits.** The words come from the studio's `video-script` skill. This one decides how they move. For captions under a demo use the studio's `SyncedCaptions` or `CaptionTrack`, not this. Beats come from [song-cut](../song-cut/SKILL.md).

Copy [parts/words.tsx](./parts/words.tsx) into the video's folder. All five parts are used in [example.tsx](../one-object/example.tsx). The study behind it: [STUDY.md](../film-idea/STUDY.md).

## 1. What is this text doing?

| The text | Use | Part |
|---|---|---|
| **Changes its meaning**: promise and catch, old and new, general and exact | Edit it in place | `<EditLine>` |
| **Is typed by the user**: search, prompt, command | Typing that operates the screen | `<EditLine>`, `typedWord()` |
| **Is spoken** | Words on the voice | `<TimedLine enter="rise">` |
| **Is counted in beats**: short, 3 to 7 words | Bar, then word | `<TimedLine enter="block">` |
| **Is the proof**: one true number | Digits that lock | `<LockingNumber>` |
| **Is one or two words that repeat** | Flips on the beat | `<FlipWords>` |
| None of these | It stands still. A plain headline that is readable at once is often the best choice | `KineticHeadline` of the kit |

One kind for each scene, two or three for the whole film. In 7 of the 13 films in the study, one effect was put on almost every line until it meant nothing.

## 2. Edit a sentence in place

Write both versions first. Find what they share, and keep that on the screen the whole time. The viewer reads only the part that changes.

```tsx
const runs: Run[] = [
  { text: "Cut " },
  { text: "on", selectAt: grid.at(1, 2), deleteAt: grid.at(1, 3) },
  { text: "just before", typeAt: grid.at(1, 3) + 5, perLetter: 1.8 },
  { text: " the beat." },
];
```

1. Hold the first version until it has been read.
2. Selection: 9 frames, from the end to the start. Hold it 3 frames or more.
3. Delete on a beat. The kept words close the gap in 5 frames.
4. Type the new part, 1 to 3 frames a letter.
5. Hold the result twice as long as the new part took to type.

- Spaces belong to the kept words, not to the part that changes. Otherwise the new word sticks to its neighbour while it is being typed.
- Fix the side that must not move: align right when something waits at the end of the line, left when the change is at the end.
- The caret is solid while it works and blinks when it waits. It can go on to do the next job: it can cross the frame as a wipe, or become a letter with a straight stem, or the logo ([one-object](../one-object/SKILL.md)).
- If the two versions share nothing, don't edit. Cut.

## 3. Typed words that operate the screen

The request is the headline, the caption and the control at once. **Each word acts when its last letter is typed**, not when the sentence is done:

```tsx
const query: Run = { text: "move my 9:00 to Monday", typeAt: 40 };
const mark = typedWord(query, "9:00") + 1;   // the event gets its frame
const column = typedWord(query, "Monday") + 1; // the day lights up
```

- The answer comes 1 to 2 frames after the letter. Later, and nobody connects them.
- Start the camera move to the target while the last word is still being typed.
- Leave 8 to 10 frames between the last letter and the press.
- Put the field outside the camera, so that it does not zoom with the page.
- **Only behaviour the product has.** If the real screen reacts after Enter, it reacts after Enter here too.
- Sound: one soft key for every second or third letter. `typedFrames(run)` gives the frames. No keys under a voice that speaks the same words.

## 4. Words on a voice

```tsx
const at = (w: string) => wordFrame(captions.words, w, { fps: 30, from: LINE_1 }); // from song-cut
<TimedLine words={[{ text: "Eight", at: at("eight") }, { text: "bars.", at: at("bars"), hot: true }]} color={INK} hotColor={ACCENT} />
```

- A word starts 0 to 1 frame before it is heard. It may be up to 10 frames early, and never more than 2 late.
- Letters arrive in the accent color and cool down to the text color in 7 frames. One word for each sentence stays hot: the one you would underline.
- Up to 8 words on one screen. More is a caption.
- **Don't write everything that is said.** For each spoken line choose one: write its strongest word, show the thing it names, or show what it causes. But the muted version must still make sense: 4 of the 13 films lose part of their argument there. Add the studio's captions when it doesn't.
- First screen: give the first words a frame below 0, so that frame 0 can be read.

## 5. One number

- One number for each film, from a source you can name. If it is rounded, say so.
- A third of the frame height. The unit is smaller and does not move.
- The digits roll in a muted color and lock from left to right, 6 to 9 frames apart. The last one locks on the beat or on the spoken word.
- **Hold it for 30 frames or more.** One film in the study gives its best number 12.
- A stronger form, when it is true: the scale itself is too small. The counter runs out of the last step, the frame pulls back, and a new step appears.

## 6. Flips

`<FlipWords>` is for one or two words of 3 to 6 letters, very large, in two colors. The flip **ends** on the beat and starts 4 to 5 frames earlier. Put the changes on syllables of the song or on half beats. Two to four flips, not more. The background keeps its brightness: more than three big light changes in a second can cause seizures.

## 7. Many languages

For a product that translates, or a film that lists languages:

- **The new language comes from the side where it starts to be read.** English and Spanish cross from left to right, Arabic and Hebrew from right to left, Japanese set vertically from top to bottom.
- **Mirror the whole screen for right-to-left**, not only the text: the order of buttons, the arrows, the progress bar.
- Each script needs its own font. Load it with `@remotion/google-fonts` (`NotoSansArabic`, `NotoSansJP`, `NotoSansDevanagari`), and look at a still. A box or a letter that does not join its neighbour means the font is missing.
- **Arabic letters join, and Hindi vowels sit on their neighbour.** Moved one by one, they fall apart. `<TimedLine>` moves such a word as one piece, and typing in `<EditLine>` is safe. Don't use `<FlipWords>` or your own letter animation on them. Set `direction: "rtl"` in `style` for Arabic and Hebrew.
- Give the first three or four languages 2 beats each, and rush the rest. The long ones teach the pattern, the short ones say "and all the others".
- Say the greeting in each language on its picture. It becomes part of the song.
- Show one real problem that only good translation solves: a button that grows by half, a word with two meanings. It proves more than ten languages in a list.
- Someone who reads the language checks it. Never publish a machine's guess in a script you can't read.

## 8. Time to read

Plan with the rule of `video-script`: seconds on screen = characters ÷ 15. The films in the study go far below it, 0.2 to 0.6 s for a finished line, and get away with it for three reasons only:

1. the voice says the same words, or
2. only one word has changed, or
3. nobody has to read it: a wall of text, a list that means "many".

If none of the three is true, use the rule. Most of these films show about 50 words or fewer from start to end.

## Before you hand it over

- [ ] Every text has a job from the table. The ones without a job stand still.
- [ ] Frame 0 can be read.
- [ ] At 1280 × 720 every word you need is clear, and so is the smallest label the story depends on.
- [ ] Muted, the film still says what the product does.
- [ ] Numbers have a source, and stay for a second.
- [ ] Interface text is the product's real text.
