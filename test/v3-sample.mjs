// 9:16 sample exports for "Christmas Eve in Tennessee": string lights, then guitar strings.
// Uses the four night stills as a slideshow and the cover art as the corner card.
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { launch, openPage, ROOT } from './v2-lib.mjs';

const ART = '/opt/cursor/artifacts';
const SHOTS = path.join(ROOT, 'test', 'screenshots-v3');
fs.mkdirSync(ART, { recursive: true });
fs.mkdirSync(SHOTS, { recursive: true });

const PROMO = '/home/ubuntu/.cursor/projects/workspace/assets';
const porch = path.join(PROMO, 'ebc6f9a2a256f674ee9dc4fca4a4bdde330592888986d29927ba47fbecca2cc3.jpg');
const street = path.join(PROMO, '5a66dc873f84926ff0be732be7aab9a574732c819aaaa1bb4e6d2a2ce55f4cdd.jpg');
const truck = path.join(PROMO, '374bdaa9c97889d06e32893f600e758ed9de37bfb633413399b2ca1801bd3e60.jpg');
const wreath = path.join(PROMO, '93c7dfe130f93fafba25ed5f5f812deda449dcfc89f95ea23fefb5c7c7723a89.jpg');
const cover = path.join(PROMO, '709d426b3e2621f595d5a3360a6d11f3939b9cd3d94681be655495881dcafe11.png');

const bed = path.join(SHOTS, 'christmas-eve-bed.wav');
{
  const sr = 44100, dur = 20, n = sr * dur;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for(let i = 0; i < n; i++){
    const t = i / sr;
    const env = Math.exp(-(t % 0.62) * 4.2);
    let s = env * (0.34 * Math.sin(2 * Math.PI * 110 * t) + 0.22 * Math.sin(2 * Math.PI * 164.8 * t) + 0.16 * Math.sin(2 * Math.PI * 220 * t));
    s += env * 0.1 * Math.sin(2 * Math.PI * 329.6 * t);
    s += 0.05 * Math.sin(2 * Math.PI * 196 * t);
    s = Math.max(-1, Math.min(1, s));
    buf.writeInt16LE((s * 32000) | 0, 44 + i * 2);
  }
  fs.writeFileSync(bed, buf);
}

const LYRICS = [
  '[00:00.00] Steel strings hum in the cold night air,',
  '[00:04.50] Front porch light flickers, no one there.',
  '[00:09.00] Snow\'s a stranger down in Tennessee,',
  '[00:13.50] But the frost still bites like memory.'
].join('\n');

const browser = await launch();
const { page, errors } = await openPage(browser, 'visualizer-social.html', { w: 1500, h: 1000 });
const setv = (id, v) => page.evaluate(([id, v]) => {
  const el = document.getElementById(id);
  if(el.type === 'checkbox') el.checked = !!v; else el.value = v;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}, [id, v]);

await page.setInputFiles('#imgFile', [porch, street, truck, wreath]);
await page.waitForFunction(() => window.__viz.ext.backgroundCount() === 4, null, { timeout: 20000 });
await page.setInputFiles('#audFile', bed);
await page.waitForFunction(() => window.__viz.hasAudio, null, { timeout: 15000 });
await page.setInputFiles('#coverFile', cover);
await page.waitForFunction(() => window.__viz.ext.coverLoaded(), null, { timeout: 15000 });
await page.selectOption('#presetSel', 'a:country-americana');
await page.waitForTimeout(200);
await page.evaluate((text) => {
  document.getElementById('title').value = '';
  document.getElementById('artist').value = '';
  const box = document.getElementById('lyricsBox');
  box.value = text;
  box.dispatchEvent(new Event('input', { bubbles: true }));
}, LYRICS);
await setv('lyricsOn', true);
await setv('lyricsFade', 0.3);
await setv('lyricsY', 70);
await setv('lyricsSize', 46);
await setv('lyricsFont', 'Georgia,"Times New Roman",serif');
await setv('lyricsColor', '#fff4e0');
await setv('lyricsBackdrop', 'bar');
await setv('coverPos', 'tr');
await setv('coverSize', 22);
await setv('coverMargin', 4);
await setv('coverOpacity', 100);
await setv('logoOn', false);
await setv('hookOn', false);
await setv('ctaOn', false);
await setv('showProg', false);
await setv('posY', 46);
await setv('slideMode', 'even');
await setv('slideFade', 1);
await setv('res', '0.6667');
await page.click('#lenSeg button[data-len="custom"]');
await setv('customLen', 16);
await page.evaluate(() => window.__viz.setClipStart(0, false));
await setv('showSafe', true);
await page.waitForTimeout(400);
await page.screenshot({ path: path.join(SHOTS, 'sample-ui-slideshow.png') });
await page.screenshot({ path: path.join(ART, 'sample-ui-slideshow.png') });
await setv('showSafe', false);

async function frameAt(t, file){
  await page.evaluate(async (t) => {
    await window.__viz.seekAudio(t);
    const btn = document.getElementById('playBtn');
    if(btn.textContent === '▶') btn.click();
    await new Promise(r => setTimeout(r, 500));
    if(document.getElementById('playBtn').textContent !== '▶') document.getElementById('playBtn').click();
  }, t);
  await page.waitForTimeout(200);
  const data = await page.evaluate(() => document.getElementById('cv').toDataURL('image/png'));
  const buf = Buffer.from(data.split(',')[1], 'base64');
  fs.writeFileSync(path.join(SHOTS, file), buf);
  fs.writeFileSync(path.join(ART, file), buf);
}

await frameAt(1.2, 'sample-string-lights-lyric1.png');
await frameAt(5.2, 'sample-string-lights-lyric2.png');
await frameAt(10.0, 'sample-string-lights-lyric3.png');
await frameAt(14.2, 'sample-string-lights-lyric4.png');

async function exportClip(dest){
  const dl = page.waitForEvent('download', { timeout: 90000 });
  await page.evaluate(() => { window.__lastExport = null; document.getElementById('exportBtn').click(); });
  const d = await dl;
  await d.saveAs(dest);
  await page.waitForFunction(() => !!window.__lastExport, null, { timeout: 20000 });
  console.log('export', dest, JSON.stringify(await page.evaluate(() => window.__lastExport)));
}

const lights = path.join(ART, 'christmas-eve-string-lights.mp4');
await exportClip(lights);
fs.copyFileSync(lights, path.join(SHOTS, 'christmas-eve-string-lights.mp4'));

await setv('style', 'guitarStrings');
await setv('posY', 52);
await setv('size', 1.15);
await setv('thick', 6);
await page.waitForTimeout(300);
await frameAt(5.2, 'sample-guitar-strings-lyric2.png');
const guitar = path.join(ART, 'christmas-eve-guitar-strings.mp4');
await exportClip(guitar);
fs.copyFileSync(guitar, path.join(SHOTS, 'christmas-eve-guitar-strings.mp4'));

for(const [src, tag] of [[lights, 'lights'], [guitar, 'guitar']]){
  for(const t of [1.2, 5.2, 10.0, 14.0]){
    const out = path.join(ART, `export-frame-${tag}-${t}.png`);
    execFileSync('ffmpeg', ['-y','-v','error','-ss', String(t), '-i', src, '-frames:v','1', out]);
    fs.copyFileSync(out, path.join(SHOTS, path.basename(out)));
  }
}
console.log('errors', JSON.stringify(errors));
await browser.close();
