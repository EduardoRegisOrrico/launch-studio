# Third-party work

Launch Studio's own code is under the [MIT license](./LICENSE). It includes the work below, and installs other packages under their own licenses.

## remocn

The motion blocks in `src/components/remocn/` and `src/lib/remocn/` come from [Remocn/remocn](https://github.com/Remocn/remocn):

```
MIT License

Copyright (c) 2026 Remocn

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Remotion

Installed as a package, not copied into this repository. The extension for chat apps, `launch-studio.mcpb`, has the unchanged packages inside, with the build of [FFmpeg](https://ffmpeg.org/legal.html) that comes with them. Remotion has its own license: free for individuals, non-profits and companies of up to 3 people; larger companies need a [company license](https://www.remotion.dev/license).

## Sounds

The starter sounds in `public/sfx/` and the example's song are built from math by `scripts/audio/starter-sounds.mjs`. No recording or sample is in them. They are part of this project and under its license.

The sound library in `public/sfx/library/` is made from sounds that others gave to the public domain under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). You may use them for anything, and credit is not required. Thank you to the people who made them. `scripts/audio/sounds.mjs` names the file behind every take, and `scripts/audio/library.mjs` cut and leveled them.

| Made by | Taken from | Commit |
|---|---|---|
| Ben Burnes, rubberduck, Kenney | [Robj1925/free-sfx-library](https://github.com/Robj1925/free-sfx-library), folder `lavender-cc0-sounds` | `813cc8a0956de622a273504a2d173e1462894e3b` |
| SoundKit by Soundza | The same, folder `soundkit` | The same |
| garsipal | The same, folder `redeclipse-ambience` | The same |
| Freesound recordists, chosen by Barty-Bart: Breviceps, Sadiquecat, Alivvie, j1987, leonelmail, cMilan | The same, folder `barty-motion-graphics` | The same |
| Freesound recordists, cut by Patter | [SupernovaIa/patter](https://github.com/SupernovaIa/patter) | `62dc1457a4d37d6020ef7e6cca45b1ff15f586ca` |
| SFX Kit by Wyzowl | [wyzowl/sfx-kit](https://github.com/wyzowl/sfx-kit) | `92780e7ab0cdfb557497a988089c47f46e8c7412` |
