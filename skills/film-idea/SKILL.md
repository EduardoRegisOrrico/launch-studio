---
name: film-idea
description: Find the one idea that a product, its pictures and its song can share, choose the song for a reason, and plan the story in bars, before a launch video is storyboarded. Use when the user wants a concept or creative direction, asks which song to use, wants a video that people remember, or says a video is correct but boring, generic or "just a demo".
---

# Film Idea

The result is one page, `PLAN.md`: a sentence that says what product, picture and song have in common, the song and why it is that one, and a table with one event for each bar.

**Where it fits.** Before step 2 (storyboard) of the studio's `launch-video` skill. Words are written with `video-script`, levels are set with `video-sound`. The plan is then built with [song-cut](../song-cut/SKILL.md), [one-object](../one-object/SKILL.md) and [moving-words](../moving-words/SKILL.md).

**Where it comes from.** 13 finished films by one maker, studied frame by frame, with the sound measured. [STUDY.md](./STUDY.md) says what was measured in each. It is one person's taste, and most of the films are spec ads or parodies: take the method, and keep the limits of the studio (product by 3 s, end card 2.5 s, text that can be read).

## 1. One true sentence

Read the product's own files first. Then fill this in, with words from the product:

> People want to **___**. Today **___** gets in the way. This product **[one verb]** it, and you can see it happen when **[one thing on the screen changes]**.

- The verb is the film: translate, find, wait, split, turn over. "Helps you manage" is not a verb you can film.
- The thing that changes is the picture. If nothing on the screen changes, find what changes in the world: a table gets longer, a parcel arrives.
- Every number needs a source. No source, no number.

## 2. The idea is what three things share

Write the line below. When all three blanks are the same thing, you have a film. When only two are, keep looking for five more minutes, then go on with two.

> The product **___**. So the picture **___**. So the song **___**.

| Product | So the picture | So the song |
|---|---|---|
| translates your app | is one sentence that a text cursor rewrites in ten languages | is named after going around the world, and repeats one phrase the way the film repeats one greeting |
| waits for a price to drop | counts the days down | drops, on the same frame as the price |
| recovers when a provider fails | breaks, then plays the same scene again, whole | breaks down, then comes back |
| names the song that is playing | is a record that becomes the button, the wave, the cover and the logo | is the song it finds |

Three ways to look for it:

1. **The user's first sentence.** What does everybody in this field know by heart? A first line of code, a dial tone, a form field. Start with it and change it.
2. **The object that is there at every step.** A link, a card, a cursor, a plate. It can play every part ([one-object](../one-object/SKILL.md)).
3. **The claim done to the viewer.** A product that finds things hides something in the film and asks for it. A product that saves time gives its answer in the running time. This is the strongest kind, and it has to be literally true.

## 3. Song or voice: choose the clock

One of them decides when things happen. Two clocks at once feel late on both.

| | Song leads | Voice leads |
|---|---|---|
| Choose it when | One change is the point, things repeat, few words | The argument needs sentences, or a joke needs a pause |
| Length | A whole number of bars | The voice, plus holes of 0.6 to 6 s where the picture tells the story alone |
| Events fall on | Bar lines, then beats | The first sound of a word |
| The other one | A few short lines, between the big moments | A bed without a strong beat, or a beat you ignore |

A film can change clock once: a voice for the problem, then the song from the turn on. Don't switch back and forth.

## 4. Choose the song for a reason

"It fits the mood" is not a reason. Give one of these, in one line, in the plan:

| Reason | The question to ask | What to look for |
|---|---|---|
| **It says the promise** | Does the title or the repeated phrase name what the product does? | A title or sample with that word. Only for people who know the song, so the film must work without it |
| **It has the shape of the story** | Where does my story turn, and what does the song do there? | A break before a drop for failure and recovery. A long build for waiting. Two equal halves for before and after |
| **It is inside the story** | Can the product touch, play, name or draw this song? | Any song you own. Show its real name and tempo on the screen |
| **It repeats like my list** | Do I show the same thing 5 to 10 times? | A short loop, so that every item gets the same bar |
| **It belongs to the customer** | What plays in the room where they work? | A club track for ticket links, a kitchen radio for a restaurant |
| **It means the opposite** | Is the joke that we take this too seriously? | A solemn score under a small problem. One film in ten |

Then check three things with `song-sheet.mjs` from [song-cut](../song-cut/SKILL.md): a steady tempo, a drop or break where the turn is, and a number of whole bars that gives the length you need.

**Rights.** The films in the study use famous songs. A product's account can't: a hit needs a license from the publisher and from the label, also for a few seconds. Name the reason, then find a track you may use that has the same property: the person's own, a licensed library, the studio's starter song, or one made with `pnpm audio:music`, which spends their credits, so ask first. A brief that a library or a generator understands:

> Instrumental, 124 BPM, 4/4. Bars 1–8 build with little bass. Half a bar of silence. Bar 9: full drums and bass. Last hit on bar 17, then nothing. One short phrase that repeats every bar.

## 5. Choose a shape for the story

| Shape | What happens | Good for |
|---|---|---|
| **The drop** | 8 bars build, bar 9 is the result, the rest is proof | Launches with one big moment |
| **Same picture, changed** | The last scene repeats the first one, and now it is solved. No words needed | Anything with a before and an after |
| **Plant and ask** | Something passes in 3 frames. "Did you see it?" People search by hand. The product finds it | Search, monitoring, review |
| **Your own film is the proof** | Ask a question about this video, answer it with footage the viewer has just seen | Captions, translation, detection, editing |
| **The running time is the claim** | "How long does it take?" The real process runs without a cut. The answer is the clock | Setup time, speed. Never with a sped-up recording |
| **Twins** | The same scene twice, same framing and same length: first it fails, then it works | Reliability, security, support |
| **One thing's journey** | One object goes through every step and changes its job | Links, orders, tickets, files |
| **Chapters from one shape** | A shape in the interface has three parts. Go into each one, then close it again | Three features of equal weight |
| **The last line builds the end** | The final sentence asks for something, and the picture makes it, and it is the logo | Brand films |

Two scenes that pay off in almost any shape:

- **The objection**, 2 to 3 bars, after the demo: the one doubt an expert has, shown with a real example. Give it the only odd color of the film.
- **The callback**: the first picture returns, changed, just before the logo.

## 6. Plan in bars

Length in seconds = bars × 240 ÷ BPM.

| | 86 BPM | 100 | 120 | 130 | 140 |
|---|---|---|---|---|---|
| 8 bars | 22.3 s | 19.2 | 16.0 | 14.8 | 13.7 |
| 10 bars | 27.9 s | 24.0 | 20.0 | 18.5 | 17.1 |
| 12 bars | 33.5 s | 28.8 | 24.0 | 22.2 | 20.6 |
| 16 bars | 44.7 s | 38.4 | 32.0 | 29.5 | 27.4 |

Give every bar line **one** event a viewer could name. A bar without one is a pause, and that is fine twice. The sixteen-bar plan, for 120 to 130 BPM:

| Bars | Job | Event on the bar line |
|---|---|---|
| 1–2 | Hook. Readable on frame 0. The product, or its object, is on screen by 3 s | the known thing · it changes |
| 3–4 | What gets in the way | the problem · how big it is, with a source |
| 5–8 | The product works. Each step a little shorter than the one before | press · step · step · step, then half a bar of nothing |
| **9** | **The turn. The result, full size, on the drop** | the result |
| 10–13 | Proof with real screens, 2 or 3, one of them slow | proof · proof · detail · detail |
| 14 | Objection or callback | the first picture, changed |
| 15–16 | Logo, one promise, the address. Still for 2.5 s or more | logo · address |

## 7. Test the idea before anyone builds it

- **Swap.** Put a competitor's logo at the end. If the film still fits, the idea is not about this product.
- **Mute.** Read the plan without the sound column. The studio exports a version with no sound at all. In 4 of the 13 films part of the argument is only spoken, and a muted viewer loses it.
- **Frame 0.** Look at the first picture alone. It is the thumbnail.
- **Phone.** Labels that are too small are the most common fault: 10 of the 13 films. What must be read is 26 px or more at 1920 px width, and a headline 64.
- **True.** Real screens, real copy, numbers with a source. No invented rivals, users or results. Spec ads and parodies do that, a company can't.
- **One trick once.** The best move of the film is used once, or it is the subject. In 7 of the 13, one effect comes back so often that it stops meaning anything.
- **An ending.** Say what the viewer should do, and leave the address up. 7 of the 13 films show no address, and 4 show it for less than 1.6 s. This is where a product's film has to do better than its models.

## 8. PLAN.md

Save it next to `REFERENCES.md`, show it, and wait for a yes before the storyboard. Offer two ideas when both are real, never a list of ten.

```markdown
# <Video>: plan
**In one line:** The product ___. So the picture ___. So the song ___.
**Clock:** song | voice
**Song:** <file>, <BPM>, <bars> bars = <seconds>. Reason: <one of the six>. Rights: <own | licensed | starter song | generated>
**Shape:** <from the table>
**The object:** <what it is> → <its jobs, in order>

| Bar | Second | Event on the bar line | Words on screen | Sound besides the song |
|---|---|---|---|---|

**Turn:** bar <n>, <second>. **Silence before it:** <frames>
**First frame:** <what can be read>. **Last 2.5 s:** <what can be read>
**Numbers and their sources:** <list>
**Left out:** <what you decided not to show>
```

## Before you hand it over

- [ ] Product, picture and song are in one sentence, and it can't be said about a competitor.
- [ ] The song has a reason from the table, and rights you can name.
- [ ] The turn sits on a bar where the song really changes. You measured it.
- [ ] Every bar has one event, and the last two are calm.
- [ ] Nothing in it comes from a film in STUDY.md: no words, footage, song, character or logo.
