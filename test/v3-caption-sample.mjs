// 9:16 sample: clip starts at 2:27, song-timed lyrics, captions in the exported file.
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { launch, openPage, ROOT } from './v2-lib.mjs';

const ART = '/opt/cursor/artifacts';
const SHOTS = path.join(ROOT, 'test', 'screenshots-v3');
fs.mkdirSync(ART, { recursive: true });
fs.mkdirSync(SHOTS, { recursive: true });

const wav = path.join(SHOTS, 'christmas-eve-long.wav');
{
  const sr = 22050, dur = 230, n = sr * dur;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for(let i = 0; i < n; i++){
    const t = i / sr;
    const env = Math.exp(-(t % 0.811) * 3.4);
    let s = env * (0.28 * Math.sin(2 * Math.PI * 98 * t) + 0.16 * Math.sin(2 * Math.PI * 146.8 * t));
    s += 0.04 * Math.sin(2 * Math.PI * 196 * t);
    buf.writeInt16LE((Math.max(-1, Math.min(1, s)) * 30000) | 0, 44 + i * 2);
  }
  fs.writeFileSync(wav, buf);
}

const LYRICS = `[02:27.14]I hung a wreath on the old front door,
[02:33.64]But it don't shine like it did before.
[02:40.14]Still, I'm thankin' God for the air I breathe,
[02:46.64]And the hope I still believe.
[02:53.14]It's Christmas Eve in Tennessee,
[02:59.64]Where the night hums soft with memory.
[03:06.14]Every light on Main feels meant for me,
[03:12.64]And though I'm lonely — I'm not empty.
[03:19.14]Yeah … it's Christmas Eve in Tennessee.`;

const porch = '/home/ubuntu/.cursor/projects/workspace/assets/ebc6f9a2a256f674ee9dc4fca4a4bdde330592888986d29927ba47fbecca2cc3.jpg';
const browser = await launch();
const { page, errors } = await openPage(browser, 'visualizer-social.html', { w: 1500, h: 1000 });
const setv = (id, v) => page.evaluate(([id, v]) => {
  const el = document.getElementById(id);
  if(el.type === 'checkbox') el.checked = !!v; else el.value = v;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}, [id, v]);

if(fs.existsSync(porch)){
  await page.setInputFiles('#imgFile', porch);
  await page.waitForTimeout(400);
}
await page.setInputFiles('#audFile', wav);
await page.waitForFunction(() => window.__viz.hasAudio, null, { timeout: 20000 });
await page.selectOption('#presetSel', 'a:country-americana');
await page.evaluate((text) => {
  const box = document.getElementById('lyricsBox');
  box.value = text;
  box.dispatchEvent(new Event('paste', { bubbles: true }));
  box.dispatchEvent(new Event('input', { bubbles: true }));
  document.getElementById('title').value = '';
  document.getElementById('artist').value = '';
}, LYRICS);
await setv('lyricsOn', true);
await setv('lyricsFade', 0.25);
await setv('lyricsY', 74);
await setv('lyricsSize', 40);
await setv('lyricsFont', 'Georgia,"Times New Roman",serif');
await setv('hookOn', false);
await setv('ctaOn', false);
await setv('showProg', false);
await setv('showSafe', false);
await setv('logoOn', false);
await setv('res', '0.6667');
await page.click('#lenSeg button[data-len="custom"]');
await setv('customLen', 16);
await page.evaluate(() => window.__viz.setClipStart(147.14, false));
await page.evaluate(() => {
  const h = [...document.querySelectorAll('aside h2')].find(x => x.textContent.includes('Lyric'));
  document.querySelector('aside').scrollTop = h.parentElement.offsetTop - 8;
});
await page.waitForTimeout(300);
const ui = path.join(ART, 'stamp-ui.png');
await page.screenshot({ path: ui });
fs.copyFileSync(ui, path.join(SHOTS, 'stamp-ui.png'));
const next = await page.evaluate(() => document.getElementById('lyricNext').textContent);
console.log('next', next);

const dl = page.waitForEvent('download', { timeout: 60000 });
await page.evaluate(() => { window.__lastExport = null; document.getElementById('exportBtn').click(); });
const d = await dl;
const mp4 = path.join(ART, 'christmas-eve-offset-captions.mp4');
await d.saveAs(mp4);
await page.waitForFunction(() => window.__lastExport, null, { timeout: 20000 });
console.log('export', JSON.stringify(await page.evaluate(() => window.__lastExport)));
fs.copyFileSync(mp4, path.join(SHOTS, 'christmas-eve-offset-captions.mp4'));
for(const [t, name] of [[1.2, 'line1-wreath'], [7.2, 'line2-shine'], [13.6, 'line3-air']]){
  const png = path.join(ART, 'offset-caption-' + name + '.png');
  execFileSync('ffmpeg', ['-y','-v','error','-ss', String(t), '-i', mp4, '-frames:v','1', png]);
  fs.copyFileSync(png, path.join(SHOTS, path.basename(png)));
}
console.log('errors', JSON.stringify(errors));
await browser.close();
