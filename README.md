# Music Visualizer by CRBooks.ink

Free, in-browser tools for turning a song and a background image into a video. Open a page, pick your files, and export. Nothing is uploaded — audio and images stay on your device.

**Live site:** [https://greenguy27.github.io/music-visualizer/](https://greenguy27.github.io/music-visualizer/)

## The tools

- **[Video Maker](https://greenguy27.github.io/music-visualizer/visualizer.html)** — make full music videos. Choose a 16:9 YouTube or 9:16 Shorts frame, pick a visualizer style (waveform, spectrum bars, radial spectrum, oscilloscope, or particles), add titles, and export a video of the whole song. New in v2: one-click style presets (plus your own saved presets), a logo/watermark layer, slow background zoom and pan, bass-reactive glitch effects (RGB split, scanlines, slice, flicker), and remembered settings.
- **[Social Clips](https://greenguy27.github.io/music-visualizer/visualizer-social.html)** — make vertical or short clips for YouTube Shorts, TikTok, and Reels. Set a clip range on the timeline, then export just that section. New in v2: everything in the Video Maker, plus **Find best part** (suggests the 3 strongest start points), batch export of up to 3 clips in one run, animated hook text for the first few seconds, and an end card.

## How to use

1. Open the [live site](https://greenguy27.github.io/music-visualizer/) and choose Video Maker or Social Clips. You can also open the HTML files directly in a browser — no install or server is required.
2. Choose a background image and an audio file (mp3, wav, m4a, and similar formats).
3. Adjust the visualizer style, colors, and titles. In Social Clips, drag the clip range on the timeline.
4. Press export and keep the tab open and visible. Export runs in real time, so a 30-second clip takes about 30 seconds. The video downloads when it finishes.

These tools use your browser’s built-in audio and video APIs (`AudioContext` and `MediaRecorder`). They work best in an up-to-date desktop Chrome or Edge.

Part of [Studio Tools](https://crbooks.ink/studio-tools/) at [CRBooks.ink](https://crbooks.ink/).
