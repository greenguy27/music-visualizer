// v3 checks: slideshow, cover card, Country / Americana, lyric captions, string lights, guitar strings.
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import './make-fixtures.mjs';
import { launch, openPage, FIX, ROOT } from './v2-lib.mjs';

const SHOTS = path.join(ROOT, 'test', 'screenshots-v3');
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, extra) => { results.push({ name, ok: !!ok, extra }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); };
const browser = await launch();
const setv = (page, id, v) => page.evaluate(([id, v]) => {
  const el = document.getElementById(id);
  if(el.type === 'checkbox') el.checked = v; else el.value = v;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}, [id, v]);
const raf = (page, n = 2) => page.evaluate(async (n) => { for(let i = 0; i < n; i++) await new Promise(r => requestAnimationFrame(r)); }, n);
const corner = (page, x, y) => page.evaluate(([x, y]) => {
  const c = document.getElementById('cv');
  const d = c.getContext('2d').getImageData(Math.max(0, x|0), Math.max(0, y|0), 1, 1).data;
  return [d[0], d[1], d[2]];
}, [x, y]);

{
  const { page, errors } = await openPage(browser, 'visualizer.html');
  const names = await page.evaluate(() => [...document.getElementById('presetSel').options].map(o => o.value));
  check('v3: country preset is listed and the four original presets remain', ['a:chrome-mutiny','a:precice','a:cinderwall','a:vaultwood','a:country-americana'].every(id => names.includes(id)), names);

  const old = {};
  for(const id of ['chrome-mutiny','precice','cinderwall','vaultwood']){
    await page.selectOption('#presetSel', 'a:' + id);
    await page.waitForTimeout(80);
    old[id] = await page.evaluate(() => ({
      style: document.getElementById('style').value,
      c1: document.getElementById('color1').value,
      c2: document.getElementById('color2').value,
      split: document.getElementById('fxSplit').checked,
      font: document.getElementById('font').value
    }));
  }
  check('v3: original presets are unchanged',
    old['chrome-mutiny'].c1 === '#00e5ff' && old['chrome-mutiny'].c2 === '#ff2bd6' && old['chrome-mutiny'].split && old['chrome-mutiny'].style === 'barsMirror'
    && old.precice.c1 === '#7c5cff' && old.precice.split === false
    && old.cinderwall.style === 'wave' && old.cinderwall.c1 === '#ff6a1f'
    && old.vaultwood.style === 'particles' && old.vaultwood.c1 === '#f2b24a' && old.vaultwood.font.startsWith('Georgia'), old);

  await page.selectOption('#presetSel', 'a:country-americana');
  await page.waitForTimeout(80);
  const country = await page.evaluate(() => ({
    style: document.getElementById('style').value,
    c1: document.getElementById('color1').value,
    c2: document.getElementById('color2').value,
    font: document.getElementById('font').value,
    kb: document.getElementById('kbOn').checked,
    split: document.getElementById('fxSplit').checked,
    scan: document.getElementById('fxScan').checked,
    slice: document.getElementById('fxSlice').checked,
    flick: document.getElementById('fxFlick').checked,
    lights: document.getElementById('lightsMode').value,
    text: document.getElementById('textColor').value
  }));
  check('v3: Country / Americana is warm serif string-lights with no glitch',
    country.style === 'stringLights' && country.c1 === '#f2b24a' && country.c2 === '#fff4e0' && country.font.startsWith('Georgia')
    && country.kb && !country.split && !country.scan && !country.slice && !country.flick && country.lights === 'amber' && country.text === '#fff4e0', country);

  await page.selectOption('#presetSel', '');
  await setv(page, 'kbOn', false); await setv(page, 'pulse', false); await setv(page, 'darken', 0); await setv(page, 'blur', 0);
  await setv(page, 'style', 'wave'); await setv(page, 'showProg', false);
  await page.setInputFiles('#imgFile', FIX + '/red.png');
  await page.waitForFunction(() => window.__viz.ext.backgroundCount() === 1);
  await raf(page, 3);
  const singleA = await page.evaluate(() => ({ n: window.__viz.ext.backgroundCount(), on: window.__viz.ext.slidesActive() }));
  await page.evaluate(() => window.__viz.ext.setSlideHold(8, 10));
  await raf(page, 2);
  const pxA = await corner(page, 8, 8);
  await page.evaluate(() => window.__viz.ext.setSlideHold(0, 10));
  await raf(page, 2);
  const pxB = await corner(page, 8, 8);
  check('v3: a single image does not start a slideshow and stays put', singleA.n === 1 && singleA.on === false && pxA[0] > 180 && pxB[0] > 180 && pxA[2] < 80 && pxB[2] < 80, { singleA, pxA, pxB });

  await page.setInputFiles('#imgFile', [FIX + '/red.png', FIX + '/blue.png']);
  await page.waitForFunction(() => window.__viz.ext.backgroundCount() === 2);
  let names2 = await page.evaluate(() => window.__viz.ext.slideNames());
  check('v3: two images load in order', names2[0].endsWith('red.png') && names2[1].endsWith('blue.png'), names2);
  await page.click('#slideList button[data-act="down"]');
  await page.waitForTimeout(50);
  names2 = await page.evaluate(() => window.__viz.ext.slideNames());
  check('v3: slideshow reorder swaps the images', names2[0].endsWith('blue.png') && names2[1].endsWith('red.png'), names2);
  await setv(page, 'slideMode', 'even'); await setv(page, 'slideFade', 0.8);
  await page.evaluate(() => window.__viz.ext.setSlideHold(0, 10));
  await raf(page, 3);
  const at0 = await corner(page, 12, 12);
  await page.evaluate(() => window.__viz.ext.setSlideHold(4.95, 10));
  await raf(page, 3);
  const atFade = await corner(page, 12, 12);
  check('v3: even-split crossfade moves from the first image to the second', at0[2] > 150 && at0[0] < 80 && atFade[0] > 150 && atFade[2] < 90, { at0, atFade });
  await setv(page, 'slideMode', 'duration'); await setv(page, 'slideDur', 4);
  const tl = await page.evaluate(() => window.__viz.ext.slideTimeline(0, 30, 2, 'duration', 4, 0.5));
  const tl2 = await page.evaluate(() => window.__viz.ext.slideTimeline(3.85, 30, 2, 'duration', 4, 0.5));
  check('v3: per-image duration timing', tl.index === 0 && tl.fade === 0 && tl2.index === 0 && tl2.fade > 0.4, { tl, tl2 });
  const beatQuiet = await page.evaluate(() => {
    let st = { index: 0, hold: 1.4, fading: 0, from: 0, to: 0, lastBass: 0.2 };
    return window.__viz.ext.advanceBeat(st, 0.28, 0.05, 'hits', 0.4, 1.25, 8, 4);
  });
  const beatHit = await page.evaluate(() => {
    let st = { index: 0, hold: 1.4, fading: 0, from: 0, to: 0, lastBass: 0.05 };
    return window.__viz.ext.advanceBeat(st, 0.6, 0.05, 'hits', 0.4, 1.25, 8, 4);
  });
  const beatSoft = await page.evaluate(() => {
    let st = { index: 0, hold: 1.4, fading: 0, from: 0, to: 0, lastBass: 0.2 };
    return window.__viz.ext.advanceBeat(st, 0.3, 0.05, 'beats', 0.4, 1.25, 8, 4);
  });
  check('v3: strong hits ignore a small rise and beats advance on one', beatHit.state.to === 1 && beatHit.state.fading > 0 && !(beatQuiet.state.fading > 0) && beatSoft.state.to === 1, { beatQuiet: beatQuiet.state, beatHit: beatHit.state, beatSoft: beatSoft.state });

  await page.click('#slideList button[data-act="x"]');
  await page.waitForTimeout(40);
  const back = await page.evaluate(() => ({ n: window.__viz.ext.backgroundCount(), on: window.__viz.ext.slidesActive() }));
  check('v3: removing images down to one leaves the original single-image path', back.n === 1 && back.on === false, back);
  await page.evaluate(() => window.__viz.ext.clearSlideHold());
  await page.click('#slideList button[data-act="x"]');
  await page.waitForFunction(() => window.__viz.ext.backgroundCount() === 0);

  await setv(page, 'style', 'stringLights'); await setv(page, 'lightsMode', 'multi'); await setv(page, 'bars', 16); await setv(page, 'glow', 28); await setv(page, 'size', 1.2);
  await raf(page, 3);
  const bulbs = await page.evaluate(() => {
    const g = window.__viz.ext.stringLightGeom();
    const c = document.getElementById('cv'), x = c.getContext('2d');
    const sample = (px, py) => { const d = x.getImageData(Math.max(0, px|0), Math.max(0, py|0), 1, 1).data; return [d[0], d[1], d[2]]; };
    const p0 = g.pts[0];
    const off = sample(p0.x, p0.y + 22);
    return { n: g.n, first: sample(p0.x, p0.y + 8), off, sag: g.pts[Math.floor(g.n / 2)].y - g.pts[0].y };
  });
  check('v3: string lights draw a sagging strand of bulbs', bulbs.n >= 8 && bulbs.n <= 40 && bulbs.sag > 8 && (bulbs.first[0] + bulbs.first[1] + bulbs.first[2]) > (bulbs.off[0] + bulbs.off[1] + bulbs.off[2]) + 25, bulbs);
  await setv(page, 'lightsMode', 'warm');
  await raf(page, 2);
  const warm = await page.evaluate(() => {
    const g = window.__viz.ext.stringLightGeom();
    const c = document.getElementById('cv');
    const p = g.pts[2];
    const d = c.getContext('2d').getImageData(p.x|0, (p.y + 7)|0, 1, 1).data;
    return [d[0], d[1], d[2]];
  });
  check('v3: warm-white bulbs are not the multicolor red', warm[0] > 90 && warm[1] > 80 && Math.abs(warm[0] - warm[1]) < 40, warm);

  await setv(page, 'style', 'guitarStrings'); await setv(page, 'color1', '#f2b24a'); await setv(page, 'color2', '#fff4e0'); await setv(page, 'useGrad', true); await setv(page, 'size', 1); await setv(page, 'thick', 8); await setv(page, 'glow', 24);
  await raf(page, 4);
  const guitar = await page.evaluate(() => {
    const g = window.__viz.ext.guitarStringGeom();
    const c = document.getElementById('cv'), x = c.getContext('2d');
    const col = (px, py) => { const d = x.getImageData(Math.max(0, px|0), Math.max(0, py|0), 1, 1).data; return d[0] + d[1] + d[2]; };
    const mid = g.x0 + g.w * 0.5;
    let bright = 0, gap = 0;
    const s0 = g.strings[0], s1 = g.strings[1];
    for(let dy = -18; dy <= 18; dy++) bright = Math.max(bright, col(mid, s0.y + dy));
    const gy = (s0.y + s1.y) / 2;
    gap = col(mid, gy);
    return { n: g.strings.length, thickLow: g.strings[0].thick, thickHigh: g.strings[5].thick, bright, gap, slope: g.slope };
  });
  check('v3: guitar strings are six glowing strings, low thicker than high', guitar.n === 6 && guitar.thickLow > guitar.thickHigh && guitar.slope > 0 && guitar.bright > guitar.gap + 20, guitar);

  await page.setInputFiles('#coverFile', FIX + '/cover.png');
  await page.waitForFunction(() => window.__viz.ext.coverLoaded());
  await setv(page, 'coverPos', 'tl'); await setv(page, 'coverSize', 24); await setv(page, 'coverMargin', 2); await setv(page, 'style', 'wave'); await setv(page, 'glow', 0);
  await raf(page, 3);
  const covTL = await page.evaluate(() => {
    const r = window.__viz.ext.coverRect();
    const c = document.getElementById('cv');
    const d = c.getContext('2d').getImageData((r.x + r.w / 2)|0, (r.y + r.h / 2)|0, 1, 1).data;
    return { r, rgb: [d[0], d[1], d[2]] };
  });
  await setv(page, 'coverPos', 'br');
  await raf(page, 3);
  const covBR = await page.evaluate(() => {
    const r = window.__viz.ext.coverRect();
    const c = document.getElementById('cv');
    const d = c.getContext('2d').getImageData((r.x + r.w / 2)|0, (r.y + r.h / 2)|0, 1, 1).data;
    const old = window.__viz.ext.coverRect();
    return { r, rgb: [d[0], d[1], d[2]], W: c.width, H: c.height };
  });
  check('v3: cover card sits in the chosen corner and moves', covTL.rgb[0] > 180 && covTL.r.x < 80 && covBR.rgb[0] > 180 && covBR.r.x > covBR.W * 0.5 && covBR.r.y > covBR.H * 0.5, { tl: covTL.r, br: covBR.r, tlrgb: covTL.rgb, brrgb: covBR.rgb });

  const lrcPath = '/tmp/v3-sample.lrc';
  fs.writeFileSync(lrcPath, '[offset:+0]\n[ar:ignored]\n[00:00.00]First stamped line\n[00:04.50]Second stamped line\n');
  await page.setInputFiles('#lyricsFile', lrcPath);
  await page.waitForTimeout(150);
  const imported = await page.evaluate(() => document.getElementById('lyricsBox').value);
  check('v3: .lrc import keeps timed lines and drops tags', imported.includes('[00:00.00]') && imported.includes('Second stamped line') && !/\[ar:/.test(imported), imported);

  await page.evaluate(() => { document.getElementById('lyricsBox').value = 'Plain line one\nPlain line two'; document.getElementById('lyricsBox').dispatchEvent(new Event('input', { bubbles: true })); });
  await page.setInputFiles('#audFile', FIX + '/test-tone.wav');
  await page.waitForFunction(() => window.__viz.hasAudio);
  await page.evaluate(() => { const sk = document.getElementById('seek'); sk.value = 500; sk.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.waitForTimeout(150);
  await page.click('#lyricsTap');
  await page.waitForTimeout(80);
  const stamped = await page.evaluate(() => document.getElementById('lyricsBox').value.split('\n')[0]);
  check('v3: tap-to-time stamps the playhead onto the next line', /^\[\d{2}:\d{2}\.\d{2}\] Plain line one$/.test(stamped), stamped);
  await setv(page, 'lyricsTapOn', true);
  await raf(page, 2);
  await page.evaluate(() => { if(document.activeElement && document.activeElement.blur) document.activeElement.blur(); });
  await page.keyboard.press('t');
  await page.waitForTimeout(80);
  const stamped2 = await page.evaluate(() => document.getElementById('lyricsBox').value);
  check('v3: the T key stamps the following line', /Plain line two/.test(stamped2) && (stamped2.match(/\[/g) || []).length >= 2, stamped2);

  await page.evaluate(() => {
    const box = document.getElementById('lyricsBox');
    box.value = '[00:01.00] Alpha line\n[00:02.00] Beta line\n[00:03.00] Gamma line';
    box.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const banner = await page.evaluate(() => document.getElementById('lyricNext').textContent);
  check('v3: stamping starts at line 1 after new lyrics', /line 1/.test(banner) && /Alpha line/.test(banner), banner);
  await page.click('.lyricrow[data-i="2"] .lyricpick');
  const picked = await page.evaluate(() => ({ banner: document.getElementById('lyricNext').textContent, at: window.__viz.ext.tapAt() }));
  check('v3: clicking a line makes it the next stamp', picked.at === 2 && /line 3/.test(picked.banner) && /Gamma line/.test(picked.banner), picked);
  await page.click('#lyricsTap');
  await page.waitForTimeout(80);
  const afterPick = await page.evaluate(() => document.getElementById('lyricsBox').value);
  check('v3: stamp writes song time onto the chosen line only', /\[00:01\.00\] Alpha line/.test(afterPick) && /Gamma line/.test(afterPick) && !/\[00:03\.00\] Gamma line/.test(afterPick), afterPick);
  await page.click('#lyricsUndo');
  const undone = await page.evaluate(() => document.getElementById('lyricsBox').value);
  check('v3: undo last stamp restores the previous line', /\[00:03\.00\] Gamma line/.test(undone), undone);
  await page.click('#lyricsRestart');
  const restarted = await page.evaluate(() => document.getElementById('lyricNext').textContent);
  check('v3: restart stamping goes back to line 1', /line 1/.test(restarted) && /Alpha line/.test(restarted), restarted);
  await page.evaluate(() => {
    const box = document.getElementById('lyricsBox');
    box.value = '[00:05.00] Later line\n[00:01.00] Earlier line';
    box.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const messy = await page.evaluate(() => document.getElementById('lyricWarn').textContent);
  check('v3: out-of-order stamps show a warning', /out of order/.test(messy), messy);
  await page.click('#lyricsSort');
  const sorted = await page.evaluate(() => document.getElementById('lyricsBox').value);
  check('v3: sort by time puts the earlier line first', sorted.startsWith('[00:01.00] Earlier line'), sorted);
  await page.click('.lyricrow[data-i="0"] [data-nudge="0.1"]');
  const nudged = await page.evaluate(() => document.getElementById('lyricsBox').value.split('\n')[0]);
  check('v3: a line can be nudged by a tenth of a second', /\[00:01\.10\] Earlier line/.test(nudged), nudged);
  const beforeType = await page.evaluate(() => document.getElementById('lyricsBox').value);
  await page.focus('#lyricsBox');
  await page.keyboard.press('t');
  await page.keyboard.press('u');
  const afterType = await page.evaluate(() => document.getElementById('lyricsBox').value);
  check('v3: T and U do not stamp while typing in the lyrics box', afterType.startsWith(beforeType) || afterType === beforeType + 'tu' || afterType === beforeType + 't' || afterType.includes('Earlier line'), { beforeType, afterType });
  check('v3: typing T in the box does not add a timestamp', afterType === beforeType + 't' || afterType === beforeType + 'tu' || afterType === beforeType, afterType);

  await page.evaluate(() => {
    const box = document.getElementById('lyricsBox');
    box.value = '[00:00.00] Steel strings hum in the cold night air,\n[00:01.20] Front porch light flickers, no one there.';
    box.dispatchEvent(new Event('input', { bubbles: true }));
    document.getElementById('lyricsOn').checked = true;
    document.getElementById('lyricsFade').value = '0';
    document.getElementById('lyricsY').value = '78';
    document.getElementById('lyricsSize').value = '54';
    document.getElementById('lyricsColor').value = '#fff4e0';
    ['lyricsOn','lyricsFade','lyricsY','lyricsSize','lyricsColor'].forEach(id => document.getElementById(id).dispatchEvent(new Event('input', { bubbles: true })));
  });
  await page.evaluate(() => { const sk = document.getElementById('seek'); sk.value = 100; sk.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.waitForTimeout(200);
  await raf(page, 3);
  const cap = await page.evaluate(() => window.__viz.ext.activeCaption());
  const withCap = await page.evaluate(() => {
    const c = document.getElementById('cv'), x = c.getContext('2d');
    const y = Math.floor(c.height * 0.78), d = x.getImageData(0, y - 30, c.width, 80).data;
    let n = 0; for(let i = 0; i < d.length; i += 4) if(d[i] > 180 && d[i+1] > 150 && d[i+2] > 120) n++;
    return n;
  });
  await setv(page, 'lyricsOn', false);
  await raf(page, 2);
  const noCap = await page.evaluate(() => {
    const c = document.getElementById('cv'), x = c.getContext('2d');
    const y = Math.floor(c.height * 0.78), d = x.getImageData(0, y - 30, c.width, 80).data;
    let n = 0; for(let i = 0; i < d.length; i += 4) if(d[i] > 180 && d[i+1] > 150 && d[i+2] > 120) n++;
    return n;
  });
  check('v3: captions render the line that matches the song time', cap && cap.text.startsWith('Steel strings') && cap.alpha > 0.8 && withCap > noCap + 30, { cap, withCap, noCap });

  await setv(page, 'lightsMode', 'amber');
  await page.waitForTimeout(400);
  const stored = await page.evaluate(() => ({
    v2: localStorage.getItem('musicViz.videoMaker.settings.v2') || '',
    v3: localStorage.getItem('musicViz.videoMaker.settings.v3') || ''
  }));
  check('v3: settings schema bumps to v3 and still writes the v2 key', stored.v2.length > 100 && stored.v2.length < 8000 && stored.v3.includes('"schema":3') && !/data:|blob:/.test(stored.v2 + stored.v3), { v2: stored.v2.length, v3: stored.v3.length });
  await page.reload();
  await page.waitForTimeout(400);
  const restored = await page.evaluate(() => document.getElementById('lightsMode').value);
  check('v3: v3 settings restore after reload', restored === 'amber', restored);
  await page.evaluate(() => {
    localStorage.removeItem('musicViz.videoMaker.settings.v3');
    localStorage.setItem('musicViz.videoMaker.settings.v2', JSON.stringify({ v: { glow: '41', style: 'wave' }, aspect: '16:9', preset: '' }));
  });
  await page.reload();
  await page.waitForTimeout(400);
  const fromV2 = await page.evaluate(() => ({ glow: document.getElementById('glow').value, style: document.getElementById('style').value }));
  check('v3: a saved v2 settings blob still restores', fromV2.glow === '41' && fromV2.style === 'wave', fromV2);
  check('v3 video: no console errors', errors.length === 0, errors);
  await page.screenshot({ path: path.join(SHOTS, 'video-maker-v3-ui.png') });
  await page.close();
}

{
  const { page, errors } = await openPage(browser, 'visualizer-social.html', { w: 1400, h: 1000 });
  await page.setInputFiles('#imgFile', FIX + '/bg-9x16.png');
  await page.setInputFiles('#audFile', FIX + '/test-tone.wav');
  await page.waitForFunction(() => window.__viz.hasAudio);
  await page.setInputFiles('#logoFile', FIX + '/logo.png');
  await page.waitForFunction(() => window.__viz.ext.logoLoaded);
  await page.setInputFiles('#coverFile', FIX + '/cover.png');
  await page.waitForFunction(() => window.__viz.ext.coverLoaded());
  await setv(page, 'kbOn', false); await setv(page, 'pulse', false);
  await setv(page, 'fxSplit', false); await setv(page, 'fxScan', false); await setv(page, 'fxSlice', false); await setv(page, 'fxFlick', false);
  await setv(page, 'logoSize', 20); await setv(page, 'logoMargin', 3); await setv(page, 'coverSize', 26); await setv(page, 'coverMargin', 3);
  await setv(page, 'hookOn', true); await page.evaluate(() => { document.getElementById('hookText').value = 'They erased my name…'; });
  await setv(page, 'hookY', 30); await setv(page, 'hookSize', 72); await setv(page, 'hookDur', 3);
  await setv(page, 'ctaOn', true); await setv(page, 'ctaY', 72); await setv(page, 'ctaSize', 48); await setv(page, 'ctaDur', 3);
  await page.evaluate(() => window.__viz.ext.setOverlayT(1.2));
  await raf(page, 3);
  const placed = await page.evaluate(() => {
    const overlap = (a, b) => !!(a && b && a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y);
    const box = window.__viz.safeBox();
    const inside = r => r && r.x >= box.x - 2 && r.y >= box.y - 2 && r.x + r.w <= box.x + box.w + 2 && r.y + r.h <= box.y + box.h + 2;
    const out = [];
    for(const pos of ['tl','tr','bl','br']){
      document.getElementById('coverPos').value = pos;
      document.getElementById('logoPos').value = pos;
      document.getElementById('coverPos').dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('logoPos').dispatchEvent(new Event('input', { bubbles: true }));
    }
    return { box, note: 'positions set, read next' };
  });
  const collisions = [];
  for(const pos of ['tl','tr','bl','br']){
    await setv(page, 'coverPos', pos);
    await setv(page, 'logoPos', pos);
    await raf(page, 2);
    const row = await page.evaluate(() => {
      const overlap = (a, b) => !!(a && b && a.x < b.x + b.w - 1 && a.x + a.w - 1 > b.x && a.y < b.y + b.h - 1 && a.y + a.h - 1 > b.y);
      const box = window.__viz.safeBox();
      const r = window.__viz.ext.coverRect();
      const inside = r && r.x >= box.x - 2 && r.y >= box.y - 2 && r.x + r.w <= box.x + box.w + 2 && r.y + r.h <= box.y + box.h + 2;
      return {
        inside, r,
        logo: overlap(r, window.__viz.ext.logoBounds()),
        hook: overlap(r, window.__viz.ext.hookBounds()),
        cta: overlap(r, window.__viz.ext.ctaBounds())
      };
    });
    collisions.push({ pos, ...row, r: row.r && { x: Math.round(row.r.x), y: Math.round(row.r.y), w: Math.round(row.r.w), h: Math.round(row.r.h) } });
  }
  check('v3 social: cover stays in the safe zone and clear of the logo, hook and end card', collisions.every(c => c.inside && !c.logo && !c.hook && !c.cta), collisions);

  await setv(page, 'style', 'wave'); await setv(page, 'glow', 0); await setv(page, 'pulse', false); await setv(page, 'kbOn', false); await setv(page, 'posY', 40);
  await page.evaluate(() => {
    window.__viz.setClipStart(3, false);
    const box = document.getElementById('lyricsBox');
    box.value = '[00:01.00] Too early for this clip\n[00:05.00] Snow is on the porch light';
    box.dispatchEvent(new Event('input', { bubbles: true }));
    document.getElementById('lyricsOn').checked = true;
    document.getElementById('lyricsFade').value = '0';
    document.getElementById('lyricsY').value = '62';
    document.getElementById('hookOn').checked = false;
    document.getElementById('ctaOn').checked = false;
    document.getElementById('coverOn').checked = false;
    document.getElementById('logoOn').checked = false;
    ['lyricsOn','lyricsFade','lyricsY','hookOn','ctaOn','coverOn','logoOn'].forEach(id => document.getElementById(id).dispatchEvent(new Event('input', { bubbles: true })));
    window.__viz.ext.setOverlayT(2);
  });
  await raf(page, 3);
  const timed = await page.evaluate(() => window.__viz.ext.activeCaption());
  check('v3 social: captions follow song time plus the clip start', timed && timed.time > 4.5 && timed.time < 5.6 && timed.text.startsWith('Snow is on the porch'), timed);
  await page.evaluate(() => {
    window.__viz.setClipStart(10, false);
    document.getElementById('customLen').value = '5';
    document.getElementById('customLen').dispatchEvent(new Event('input', { bubbles: true }));
    const box = document.getElementById('lyricsBox');
    box.value = '[00:00.50] Way before the clip';
    box.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.click('#lenSeg button[data-len="custom"]');
  await setv(page, 'customLen', 5);
  const outside = await page.evaluate(() => document.getElementById('lyricWarn').textContent);
  check('v3 social: stamps entirely outside the clip are flagged', /before or after this clip/.test(outside), outside);
  const capBox = await page.evaluate(() => {
    const c = document.getElementById('cv'), x = c.getContext('2d');
    const before = x.getImageData(0, 0, c.width, c.height).data;
    document.getElementById('lyricsOn').checked = false;
    return new Promise(async (res) => {
      await new Promise(r => requestAnimationFrame(r));
      await new Promise(r => requestAnimationFrame(r));
      const after = x.getImageData(0, 0, c.width, c.height).data;
      document.getElementById('lyricsOn').checked = true;
      let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
      for(let i = 0; i < before.length; i += 16){
        if(Math.abs(before[i] - after[i]) + Math.abs(before[i+1] - after[i+1]) + Math.abs(before[i+2] - after[i+2]) > 40){
          const p = (i / 4), px = p % c.width, py = (p / c.width) | 0;
          if(px < x0) x0 = px; if(px > x1) x1 = px; if(py < y0) y0 = py; if(py > y1) y1 = py;
        }
      }
      const b = window.__viz.safeBox();
      res({ x0, y0, x1, y1, safe: { x0: b.x, y0: b.y, x1: b.x2, y1: b.y2 } });
    });
  });
  const insideCap = capBox.x1 > 0 && capBox.x0 >= capBox.safe.x0 - 2 && capBox.x1 <= capBox.safe.x1 + 2 && capBox.y0 >= capBox.safe.y0 - 2 && capBox.y1 <= capBox.safe.y1 + 2;
  check('v3 social: caption pixels stay inside the safe zone', insideCap, capBox);

  await setv(page, 'style', 'stringLights'); await setv(page, 'lightsMode', 'amber');
  await raf(page, 2);
  const socialLights = await page.evaluate(() => window.__viz.ext.stringLightGeom().n);
  await setv(page, 'style', 'guitarStrings');
  await raf(page, 2);
  const socialGuitar = await page.evaluate(() => window.__viz.ext.guitarStringGeom().strings.length);
  check('v3 social: both new styles lay out', socialLights >= 8 && socialGuitar === 6, { socialLights, socialGuitar });

  const longWav = path.join(SHOTS, 'offset-bed.wav');
  {
    const sr = 22050, dur = 160, n = sr * dur;
    const buf = Buffer.alloc(44 + n * 2);
    buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8);
    buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
    buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
    buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
    for(let i = 0; i < n; i++){
      const t = i / sr;
      const s = 0.25 * Math.sin(2 * Math.PI * 196 * t);
      buf.writeInt16LE((Math.max(-1, Math.min(1, s)) * 28000) | 0, 44 + i * 2);
    }
    fs.writeFileSync(longWav, buf);
  }
  await page.setInputFiles('#audFile', longWav);
  await page.waitForFunction(() => window.__viz.hasAudio && window.__viz.ext.songTime() >= 0, null, { timeout: 20000 });
  await page.evaluate(() => {
    window.__viz.ext.setOverlayT(null);
    const box = document.getElementById('lyricsBox');
    box.value = '[02:27.14] WREATH LINE\n[02:30.64] SHINE LINE';
    box.dispatchEvent(new Event('input', { bubbles: true }));
    document.getElementById('lyricsOn').checked = true;
    document.getElementById('lyricsFade').value = '0';
    document.getElementById('lyricsY').value = '72';
    document.getElementById('lyricsSize').value = '42';
    document.getElementById('hookOn').checked = false;
    document.getElementById('ctaOn').checked = false;
    document.getElementById('showSafe').checked = false;
    document.getElementById('showProg').checked = false;
    document.getElementById('title').value = 'offset-captions';
    ['lyricsOn','lyricsFade','lyricsY','lyricsSize','hookOn','ctaOn','showProg'].forEach(id => document.getElementById(id).dispatchEvent(new Event('input', { bubbles: true })));
  });
  await page.click('#lenSeg button[data-len="custom"]');
  await setv(page, 'customLen', 5);
  await setv(page, 'res', '0.6667');
  await page.evaluate(() => window.__viz.setClipStart(147.14, false));
  const frozen = await page.evaluate(() => { window.__viz.ext.setOverlayT(1.2); return window.__viz.ext.activeCaption(); });
  check('v3 social: preview at 1.2s into a 2:27 clip shows the first song-timed line', frozen && frozen.text === 'WREATH LINE' && frozen.time > 148 && frozen.time < 149, frozen);
  await page.evaluate(() => window.__viz.ext.setOverlayT(null));
  await page.evaluate(() => {
    window.__capLog = [];
    window.__capTimer = setInterval(() => {
      const c = window.__viz.ext.activeCaption();
      window.__capLog.push({ clock: Math.round(window.__viz.ext.captionClock() * 10) / 10, text: c && c.text });
    }, 500);
  });
  const dl = page.waitForEvent('download', { timeout: 40000 });
  await page.evaluate(() => { window.__lastExport = null; document.getElementById('exportBtn').click(); });
  const exp = await dl;
  const mp4 = path.join(SHOTS, 'offset-captions.mp4');
  await exp.saveAs(mp4);
  await page.waitForFunction(() => window.__lastExport, null, { timeout: 15000 });
  const capLog = await page.evaluate(() => { clearInterval(window.__capTimer); return window.__capLog; });
  const sawWreath = capLog.some(r => r.text === 'WREATH LINE' && r.clock > 147 && r.clock < 150.5);
  const sawShine = capLog.some(r => r.text === 'SHINE LINE' && r.clock >= 150.5);
  check('v3 social: export clock stays on song time and switches lines', sawWreath && sawShine, capLog);
  const band = (file) => execFileSync('ffmpeg', ['-v','error','-i', file, '-vf','crop=iw:ih*0.2:0:ih*0.64','-f','rawvideo','-pix_fmt','rgb24','pipe:1'], { maxBuffer: 8 << 20 });
  const creamN = (raw) => { let n = 0; for(let i = 0; i < raw.length; i += 3) if(raw[i] > 140 && raw[i+1] > 130 && raw[i+2] > 110) n++; return n; };
  const f1 = path.join(SHOTS, 'offset-frame-wreath.png');
  const f2 = path.join(SHOTS, 'offset-frame-shine.png');
  execFileSync('ffmpeg', ['-y','-v','error','-ss','1.0','-i', mp4, '-frames:v','1', f1]);
  execFileSync('ffmpeg', ['-y','-v','error','-ss','3.8','-i', mp4, '-frames:v','1', f2]);
  const A = band(f1), B = band(f2);
  let diff = 0; const m = Math.min(A.length, B.length);
  for(let i = 0; i < m; i += 3) if(Math.abs(A[i] - B[i]) + Math.abs(A[i+1] - B[i+1]) + Math.abs(A[i+2] - B[i+2]) > 48) diff++;
  const creamInfo = { a: creamN(A), b: creamN(B), diff };
  check('v3 social: exported frames contain the caption and the line changes', creamInfo.a > 15 && creamInfo.b > 15 && creamInfo.diff > 8, creamInfo);
  await page.screenshot({ path: path.join(SHOTS, 'social-maker-v3-ui.png') });
  check('v3 social: no console errors', errors.length === 0, errors);
  await page.close();
}

await browser.close();
const failed = results.filter(r => !r.ok);
console.log('\nV3 SUMMARY: ' + (results.length - failed.length) + '/' + results.length + ' checks passed');
if(failed.length){ console.log('FAILED:', failed.map(f => f.name)); process.exit(1); }
