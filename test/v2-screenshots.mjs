import fs from 'fs';
import { execFileSync } from 'child_process';
import { launch, openPage, FIX, SHOTS } from './v2-lib.mjs';
const LOGO = FIX + '/logo.png';
fs.mkdirSync(SHOTS, { recursive: true });
const browser = await launch();
const setv = (page, id, v) => page.evaluate(([id, v]) => { const el = document.getElementById(id); if(el.type === 'checkbox') el.checked = v; else el.value = v; el.dispatchEvent(new Event('input', {bubbles:true})); el.dispatchEvent(new Event('change', {bubbles:true})); }, [id, v]);
const scrollTo = (page, headingText) => page.evaluate((t) => { const h = [...document.querySelectorAll('aside h2')].find(x => x.textContent.includes(t)); const a = document.querySelector('aside'); a.scrollTop = h.parentElement.offsetTop - 4; }, headingText);
const cvShot = async (page, file) => { const data = await page.evaluate(() => document.getElementById('cv').toDataURL('image/png')); fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64')); };
const play = (page, seekPct) => page.evaluate(async (p) => { const sk = document.getElementById('seek'); if(sk && p != null){ sk.value = p; sk.dispatchEvent(new Event('input', {bubbles:true})); } if(document.getElementById('playBtn').textContent === '▶') document.getElementById('playBtn').click(); await new Promise(r => setTimeout(r, 700)); }, seekPct);

/* ---- Video Maker ---- */
{
  const { page, errors } = await openPage(browser, 'visualizer.html', { w: 1500, h: 1000 });
  await page.setInputFiles('#imgFile', FIX + '/bg-16x9.png');
  await page.setInputFiles('#audFile', FIX + '/blood-and-borders-original.wav');
  await page.waitForFunction(() => window.__viz.hasAudio, null, { timeout: 20000 });
  await page.setInputFiles('#logoFile', LOGO); await page.waitForFunction(() => window.__viz.ext.logoLoaded);
  await page.selectOption('#presetSel', 'a:chrome-mutiny'); await page.evaluate(() => { document.getElementById('title').value = 'ERROR: STILL ALIVE'; document.getElementById('artist').value = 'Chrome Mutiny'; });
  await play(page, 240); await page.waitForTimeout(500);
  await page.screenshot({ path: SHOTS + '/video-maker-ui-1-presets-and-preview.png' });
  await scrollTo(page, 'Background motion'); await page.waitForTimeout(300);
  await page.screenshot({ path: SHOTS + '/video-maker-ui-2-motion-glitch-logo.png' });
  await cvShot(page, SHOTS + '/video-maker-preview-chrome-mutiny.png');
  for(const id of ['precice','cinderwall','vaultwood']){ await page.selectOption('#presetSel', 'a:' + id); await page.waitForTimeout(900); await cvShot(page, SHOTS + '/video-maker-preview-' + id + '.png'); }
  console.log('video errors', JSON.stringify(errors)); await page.close();
}
/* ---- Social Maker ---- */
{
  const { page, errors } = await openPage(browser, 'visualizer-social.html', { w: 1500, h: 1000 });
  await page.setInputFiles('#imgFile', FIX + '/bg-9x16.png');
  await page.setInputFiles('#audFile', FIX + '/blood-and-borders-original.wav');
  await page.waitForFunction(() => window.__viz.hasAudio, null, { timeout: 20000 });
  await page.setInputFiles('#logoFile', LOGO); await page.waitForFunction(() => window.__viz.ext.logoLoaded);
  await page.selectOption('#presetSel', 'a:chrome-mutiny');
  await page.evaluate(() => { document.getElementById('title').value = 'ERROR: STILL ALIVE'; document.getElementById('artist').value = 'Chrome Mutiny'; });
  await page.fill('#hookText', 'They erased my name…'); await setv(page, 'ctaOn', true);
  await page.click('#findBest'); await page.waitForFunction(() => window.__viz.ext.analysis, null, { timeout: 60000 });
  const picks = await page.evaluate(() => window.__viz.ext.bestPicks);
  const idx = picks.findIndex(p => Math.abs(p.onset - 35) < 2.5) + 1;
  await page.click('#bestChips .chip:nth-child(' + idx + ') button:first-child'); await page.click('#batchFill');
  await page.evaluate(() => { document.getElementById('showSafe').checked = true; });
  await page.evaluate(() => { document.getElementById('playBtn').click(); }); await page.waitForTimeout(1200);
  await scrollTo(page, '2 · Clip'); await page.waitForTimeout(300);
  await page.screenshot({ path: SHOTS + '/social-maker-ui-1-clip-and-best-part.png' });
  await scrollTo(page, 'Hook text'); await page.waitForTimeout(300);
  await page.screenshot({ path: SHOTS + '/social-maker-ui-2-hook-endcard-batch.png' });
  await scrollTo(page, '★ Style preset'); await page.waitForTimeout(300);
  await page.screenshot({ path: SHOTS + '/social-maker-ui-0-presets.png' });
  await page.evaluate(() => { document.getElementById('playBtn').click(); document.getElementById('showSafe').checked = false; });
  for(const [t, name] of [[0.15,'hook-entrance'],[1.2,'hook-settled'],[27.7,'end-card']]){ await page.evaluate(v => window.__viz.ext.setOverlayT(v), t); await page.waitForTimeout(500); await cvShot(page, SHOTS + '/social-maker-preview-' + name + '.png'); }
  await page.evaluate(() => window.__viz.ext.setOverlayT(null));
  // real export, 4 s clip from the chorus, hook + end card burned in
  await setv(page, 'res', '0.6667'); await page.click('#lenSeg button[data-len="custom"]'); await setv(page, 'customLen', 4); await setv(page, 'hookDur', 1.5); await setv(page, 'ctaDur', 1.5);
  await page.evaluate((s) => window.__viz.setClipStart(s, false), picks[idx-1].start);
  const dl = page.waitForEvent('download', { timeout: 60000 });
  await page.evaluate(() => { window.__lastExport = null; document.getElementById('exportBtn').click(); });
  const d = await dl; const mp4 = '/tmp/v2-out/shot-export.mp4'; await d.saveAs(mp4);
  await page.waitForFunction(() => !!window.__lastExport, null, { timeout: 30000 });
  for(const [t, n] of [[0.12,'hook-entrance'],[0.9,'hook-settled'],[3.5,'end-card']]) execFileSync('ffmpeg', ['-y','-v','error','-ss',String(t),'-i',mp4,'-frames:v','1', SHOTS + '/export-frame-social-' + n + '.png']);
  console.log('social errors', JSON.stringify(errors)); await page.close();
}
await browser.close();
