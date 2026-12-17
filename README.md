# Music Visualizer by CRBooks.ink

Free, in-browser tools for turning a song and background art into a video. Open a page, pick your files, and export. Nothing is uploaded — audio and images stay on your device.

**Live site:** [https://greenguy27.github.io/music-visualizer/](https://greenguy27.github.io/music-visualizer/)

## The tools

- **[Video Maker](https://greenguy27.github.io/music-visualizer/visualizer.html)** (`visualizer.html`) — full music videos. 16:9 or 9:16, a visualizer, titles, and an export of the whole song.
- **[Social Clips](https://greenguy27.github.io/music-visualizer/visualizer-social.html)** (`visualizer-social.html`) — 9:16 and 1:1 clips for YouTube Shorts, TikTok, and Reels, with platform safe zones.

Both pages are a single file. They run from disk or from GitHub Pages. There is no account, no CDN, and no upload.

## What you can do

**From v1 and v2**

- Visualizer styles: waveform, mirrored bars, bottom bars, circular spectrum, oscilloscope, particles.
- One-click presets (Chrome Mutiny, pREC.ice, Cinderwall, Vaultwood) plus presets you save in this browser.
- Logo or watermark, slow Ken Burns zoom and pan, and bass-reactive glitch (RGB split, scanlines, slice, flicker).
- Settings remembered in this browser. Reset clears them and keeps your saved presets. Audio and images are never stored.
- Social Maker only: find the best part of a song, batch-export up to three clips, hook text, and an end card.

**New in v3**

- **Slideshow background.** Choose several images (or add them one batch at a time), reorder or remove them, and crossfade. Each image still gets Ken Burns. Timing is an even split of the song (or of the clip, in the Social Maker), a fixed duration per image, or a step forward on beats or on strong bass hits. One image behaves the same as before.
- **Cover card.** A framed album cover in a corner, separate from the logo, with size, margin, border, shadow, and opacity. In the Social Maker it stays inside the safe zones and moves aside for the logo, hook text, and end card.
- **Country / Americana.** Amber, cream, and warm white (`#f2b24a`, `#fff4e0`), a classic serif, gentle Ken Burns, string lights, and no glitch. The older presets are unchanged.
- **Lyric captions.** One line per row, timed with `[mm:ss.xx]` or an imported `.lrc` file. Tap timing shows **Next line to stamp**, starts again at line 1 when you play from the clip start, and lets you click any line to stamp that one. **T** stamps, **U** undoes, and neither key does anything while you are typing. Each line nudges by 0.1 seconds, and Shift all moves every time together. Times are the song clock, so a line at 2:27 appears at the start of a clip that begins at 2:27. If every time falls outside the clip, the page says so. The same line is drawn into the preview and the export.
- **String lights.** A draped strand of old-fashioned bulbs. Each bulb follows a frequency band, with a soft halo and a little flicker. Warm white, amber, or classic multicolor.
- **Guitar strings.** Six glowing strings, thicker on the low end, vibrating in a standing wave. Bass moves the low strings and treble moves the high ones.

Color, size, width, and vertical position apply to both new styles, and they are drawn into the preview and the export.

## How to use

1. Open the [live site](https://greenguy27.github.io/music-visualizer/) and choose Video Maker or Social Clips. You can also open the HTML files directly.
2. Choose one background image, or several for a slideshow, and an audio file (mp3, wav, m4a, and similar).
3. Optional: pick **Country / Americana**, add a cover image, and paste lyrics.
4. In Social Clips, drag the clip on the timeline or use **Find best part**.
5. Press export and keep the tab open and visible. Export runs in real time, so a 30-second clip takes about 30 seconds. The video downloads when it finishes (MP4 where the browser supports it, otherwise WebM).

These tools use the browser’s built-in audio and video APIs (`AudioContext` and `MediaRecorder`). They work best in an up-to-date desktop Chrome or Edge.

## Rebuilding

The pages are generated. Edit the pieces in `dev-build/`, not the generated HTML, so the next build keeps your change.

`visualizer.v1.html` and `visualizer-social.v1.html` are the original pages. `dev-build/` adds the v2 and v3 behavior on top of them.

```bash
cd dev-build && node build-v2.mjs
```

That rewrites `visualizer.html` and `visualizer-social.html`.

## Checks

Headless checks need Node, ffmpeg, Google Chrome, and `playwright-core` (`npm install` in this folder).

```bash
npm install
GLFLAGS=none node test/v2-verify.mjs
GLFLAGS=none node test/v3-verify.mjs
```

`test/make-fixtures.mjs` runs first and builds the local stills and the test song. Nothing there is uploaded.

Part of [Studio Tools](https://crbooks.ink/studio-tools/) at [CRBooks.ink](https://crbooks.ink/).
