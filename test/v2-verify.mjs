import fs from 'fs';
import './make-fixtures.mjs';
import { launch, openPage, FIX, SHOTS } from './v2-lib.mjs';
const OUT = '/tmp/v2-out'; fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(SHOTS, { recursive: true });
const LOGO = FIX + '/logo.png';
const results = []; const check = (name, ok, extra) => { results.push({ name, ok: !!ok, extra }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); };
const browser = await launch();
const ev = (page, fn, arg) => page.evaluate(fn, arg);
const frameHash = (page) => page.evaluate(() => { const c = document.getElementById('cv'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for(let i=0;i<d.length;i+=97) h = (h*31 + d[i]) | 0; return h; });
const setv = (page, id, v) => page.evaluate(([id, v]) => { const el = document.getElementById(id); if(el.type === 'checkbox') el.checked = v; else el.value = v; el.dispatchEvent(new Event('input', {bubbles:true})); el.dispatchEvent(new Event('change', {bubbles:true})); }, [id, v]);
const pick = (page, sel, v) => page.selectOption(sel, v);

/* ===================== VIDEO MAKER ===================== */
{
  const { page, errors } = await openPage(browser, 'visualizer.html');
  await page.setInputFiles('#imgFile', FIX + '/bg-16x9.png');
  await page.setInputFiles('#audFile', FIX + '/test-tone.wav');
  await page.waitForFunction(() => window.__viz.hasAudio, null, { timeout: 15000 });
  await page.evaluate(() => { document.getElementById('artist').value = 'Chrome Mutiny'; });
  await page.waitForTimeout(500);
  // presets
  const applied = {};
  for(const id of ['chrome-mutiny','precice','cinderwall','vaultwood']){
    await pick(page, '#presetSel', 'a:' + id);
    await page.waitForTimeout(200);
    applied[id] = await page.evaluate(() => ({ style: document.getElementById('style').value, c1: document.getElementById('color1').value, c2: document.getElementById('color2').value, font: document.getElementById('font').value.split(',')[0], kb: document.getElementById('kbOn').checked, split: document.getElementById('fxSplit').checked, flick: document.getElementById('fxFlick').checked, S: window.__viz.S.color1 }));
  }
  check('video: presets apply', applied['chrome-mutiny'].c1 === '#00e5ff' && applied['chrome-mutiny'].c2 === '#ff2bd6' && applied['chrome-mutiny'].split && applied['cinderwall'].style === 'wave' && applied['vaultwood'].style === 'particles' && applied['precice'].c1 === '#7c5cff' && applied['vaultwood'].S === '#f2b24a', applied);
  // logo
  await pick(page, '#presetSel', ''); await setv(page, 'fxSplit', false); await setv(page, 'fxScan', false); await setv(page, 'fxSlice', false); await setv(page, 'fxFlick', false); await setv(page, 'kbOn', false); await setv(page, 'pulse', false);
  await page.waitForTimeout(300);
  const probe = () => page.evaluate(() => { const c = document.getElementById('cv'); const x = c.getContext('2d'); const w = c.width, h = c.height; const d = x.getImageData(w*0.76, h*0.70, w*0.22, h*0.26).data; return Array.from(d.slice(0, 40000)); });
  const before = await probe();
  await page.setInputFiles('#logoFile', LOGO); await page.waitForFunction(() => window.__viz.ext.logoLoaded); await page.waitForTimeout(400);
  const after = await probe(); let diff = 0; for(let i=0;i<before.length;i++) if(Math.abs(before[i]-after[i]) > 12) diff++;
  check('video: logo is drawn into the canvas (bottom right)', diff > 400, { changedSamples: diff });
  await pick(page, '#logoPos', 'tl'); await page.waitForTimeout(300);
  const tl = await page.evaluate(() => { const c = document.getElementById('cv'); const d = c.getContext('2d').getImageData(0, 0, c.width*0.3, c.height*0.4).data; let n = 0; for(let i=0;i<d.length;i+=4) if(d[i]>200 && d[i+1]>200 && d[i+2]>200) n++; return n; });
  check('video: logo moves to top left', tl > 300, { brightPixels: tl });
  await pick(page, '#logoPos', 'br');
  // effects render
  const base = await frameHash(page);
  await setv(page, 'kbOn', true); await setv(page, 'kbSpeed', 4); await setv(page, 'kbInt', 100); await page.waitForTimeout(1500);
  const k1 = await frameHash(page); await page.waitForTimeout(1500); const k2 = await frameHash(page);
  check('video: Ken Burns moves the background over time', k1 !== k2 && k1 !== base, { base, k1, k2 });
  await setv(page, 'kbOn', false);
  await page.evaluate(async () => { const sk = document.getElementById('seek'); sk.value = 10; sk.dispatchEvent(new Event('input', {bubbles:true})); if(document.getElementById('playBtn').textContent === '▶') document.getElementById('playBtn').click(); await new Promise(r => setTimeout(r, 400)); });
  const fxCheck = (id, extra) => page.evaluate(async ([id, extra]) => {
    const set = (i, v) => { const el = document.getElementById(i); if(el.type === 'checkbox') el.checked = v; else el.value = v; el.dispatchEvent(new Event('input', {bubbles:true})); };
    const raf = () => new Promise(r => requestAnimationFrame(() => r()));
    const c = document.getElementById('cv'), x = c.getContext('2d'), y0 = Math.floor(c.height*0.3), h = Math.floor(c.height*0.4);
    if(extra) extra.forEach(([a, b]) => set(a, b));
    let best = 0;
    for(let k=0;k<4;k++){
      set(id, false); await raf(); await raf(); const off = x.getImageData(0, y0, c.width, h).data.slice();
      set(id, true); window.__viz.ext.triggerHit(1); await raf(); const on = x.getImageData(0, y0, c.width, h).data;
      let n = 0; for(let i=0;i<on.length;i+=16) if(Math.abs(on[i]-off[i]) + Math.abs(on[i+1]-off[i+1]) + Math.abs(on[i+2]-off[i+2]) > 30) n++;
      best = Math.max(best, n);
      await new Promise(r => setTimeout(r, 300));
    }
    set(id, false); return best;
  }, [id, extra || null]);
  // scanlines: compare the same pixels with scanlines off / on (background is static here)
  const colRows = () => page.evaluate(() => { const c = document.getElementById('cv'); const d = c.getContext('2d').getImageData(40, 100, 1, 120).data; const a = []; for(let i=0;i<120;i++) a.push(d[i*4]+d[i*4+1]+d[i*4+2]); return a; });
  const noScan = await colRows(); await setv(page, 'fxScan', true); await setv(page, 'fxScanI', 100); await page.waitForTimeout(400); const withScan = await colRows();
  let sw = 0, dim = 0; for(let i=1;i<120;i++){ if(Math.abs(withScan[i]-withScan[i-1]) > 6) sw++; if(withScan[i] < noScan[i]-6) dim++; }
  check('video: scanlines render (dark rows every few pixels)', dim > 20 && sw > 20, { dimmedRows: dim, rowSwitches: sw }); await setv(page, 'fxScan', false);
  const split = await fxCheck('fxSplit'); check('video: RGB split changes the image on a hit', split > 300, { px: split });
  const slice = await fxCheck('fxSlice', [['fxSliceI', 100]]); check('video: slice shift changes the image on a hit', slice > 300, { px: slice });
  const flick = await fxCheck('fxFlick', [['fxFlickI', 100]]); check('video: flicker flashes the frame on a hit', flick > 300, { px: flick });
  await page.screenshot({ path: SHOTS + '/video-maker-ui.png' });
  // full chrome mutiny preview with logo + effects
  await pick(page, '#presetSel', 'a:chrome-mutiny'); await setv(page, 'fxSliceI', 70);
  await page.evaluate(() => { document.getElementById('title').value = 'ERROR: STILL ALIVE'; });
  await page.waitForTimeout(500); await page.evaluate(() => window.__viz.ext.triggerHit(1)); await page.waitForTimeout(40);
  const cvShot = async (file) => { const data = await page.evaluate(() => document.getElementById('cv').toDataURL('image/png')); fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64')); };
  await cvShot(SHOTS + '/video-maker-preview-chrome-mutiny-glitch.png');
  await page.screenshot({ path: SHOTS + '/video-maker-ui-chrome-mutiny.png' });
  for(const id of ['precice','cinderwall','vaultwood']){ await pick(page, '#presetSel', 'a:' + id); await page.waitForTimeout(700); await cvShot(SHOTS + '/video-maker-preview-' + id + '.png'); }
  // persistence + reset
  await pick(page, '#presetSel', 'a:cinderwall'); await setv(page, 'glow', 41); await page.waitForTimeout(600);
  await page.reload(); await page.waitForTimeout(800);
  await page.setInputFiles('#imgFile', FIX + '/bg-16x9.png'); await page.setInputFiles('#audFile', FIX + '/test-tone.wav'); await page.waitForFunction(() => window.__viz.hasAudio, null, { timeout: 15000 });
  const rest = await page.evaluate(() => ({ glow: document.getElementById('glow').value, style: document.getElementById('style').value, preset: document.getElementById('presetSel').value, c1: document.getElementById('color1').value }));
  check('video: settings restored after reload', rest.glow === '41' && rest.style === 'wave' && rest.preset === 'a:cinderwall' && rest.c1 === '#ff6a1f', rest);
  const stored = await page.evaluate(() => localStorage.getItem('musicViz.videoMaker.settings.v2') || ''); check('video: nothing but settings stored (no audio/image data)', stored.length > 100 && stored.length < 6000 && !/data:|blob:/.test(stored), { bytes: stored.length });
  await page.click('#resetBtn'); await page.waitForTimeout(500);
  const rst = await page.evaluate(() => ({ glow: document.getElementById('glow').value, style: document.getElementById('style').value, preset: document.getElementById('presetSel').value, kb: document.getElementById('kbOn').checked }));
  check('video: reset to defaults', rst.glow === '22' && rst.style === 'barsMirror' && rst.preset === '' && !rst.kb, rst);
  // user preset
  await setv(page, 'glow', 33); await page.fill('#presetName', 'My Test Look'); await page.click('#presetSave'); await page.waitForTimeout(200);
  const up = await page.evaluate(() => [...document.getElementById('presetSel').options].map(o => o.value));
  await page.click('#resetBtn'); await pick(page, '#presetSel', 'u:My Test Look'); await page.waitForTimeout(300);
  const up2 = await page.evaluate(() => document.getElementById('glow').value);
  check('video: user preset save + apply', up.includes('u:My Test Look') && up2 === '33', { up2 });
  await page.click('#presetDel'); await page.click('#resetBtn');
  // performance: 1080p, all effects, bass hits
  await pick(page, '#res', '1'); await pick(page, '#presetSel', 'a:chrome-mutiny'); await page.setInputFiles('#logoFile', LOGO); await page.waitForTimeout(800);
  const perf = async (label) => page.evaluate(async () => {
    window.__viz.ext.fx.ms = 0; let n = 0; const t0 = performance.now(); let worst = 0, prev = t0;
    await new Promise(res => { const f = (t) => { n++; worst = Math.max(worst, t - prev); prev = t; if(t - t0 < 3000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    return { fps: +(n/((performance.now()-t0)/1000)).toFixed(1), worstFrameMs: Math.round(worst), glitchMsPerFrame: +window.__viz.ext.fx.ms.toFixed(2), size: document.getElementById('cv').width + 'x' + document.getElementById('cv').height };
  });
  const pOn = await perf('on');
  await pick(page, '#presetSel', 'a:precice'); await page.waitForTimeout(500); const pOff = await perf('off');
  console.log('PERF 1080p (headless software canvas) chrome-mutiny+logo:', JSON.stringify(pOn), ' pREC.ice (no glitch):', JSON.stringify(pOff));
  results.push({ name: 'video perf', ok: true, extra: { pOn, pOff } });
  // short export (15 s tone) with logo + chrome mutiny + effects, 720p
  await pick(page, '#presetSel', 'a:chrome-mutiny'); await pick(page, '#res', '0.6667');
  const dl = page.waitForEvent('download', { timeout: 60000 });
  await page.evaluate(() => { window.__lastExport = null; document.getElementById('exportBtn').click(); });
  const d1 = await dl; const vp = OUT + '/' + d1.suggestedFilename(); await d1.saveAs(vp);
  await page.waitForFunction(() => !!window.__lastExport, null, { timeout: 30000 });
  console.log('video export:', JSON.stringify(await page.evaluate(() => window.__lastExport)));
  check('video: no console errors', errors.length === 0, errors);
  await page.close();
  fs.writeFileSync(OUT + '/video-export-path.txt', vp);
}

/* ===================== SOCIAL MAKER ===================== */
{
  const { page, errors } = await openPage(browser, 'visualizer-social.html');
  await page.setInputFiles('#imgFile', FIX + '/bg-9x16.png');
  await page.setInputFiles('#audFile', FIX + '/blood-and-borders-original.wav');
  await page.waitForFunction(() => window.__viz.hasAudio, null, { timeout: 20000 });
  await page.setInputFiles('#logoFile', LOGO); await page.waitForFunction(() => window.__viz.ext.logoLoaded);
  await pick(page, '#presetSel', 'a:chrome-mutiny'); await page.waitForTimeout(400);
  // best part
  await page.click('#findBest');
  await page.waitForFunction(() => window.__viz.ext.analysis, null, { timeout: 60000 });
  const best = await page.evaluate(() => ({ picks: window.__viz.ext.bestPicks, bpm: window.__viz.ext.analysis.bpm, beat: window.__viz.ext.analysis.beat, dur: window.__viz.ext.analysis.dur, chips: [...document.querySelectorAll('#bestChips .chip button:first-child')].map(b => b.textContent) }));
  console.log('BEST PART', JSON.stringify(best));
  const near35 = best.picks.some(p => Math.abs(p.onset - 35) <= 2.5 && Math.abs(p.start - 35) <= 3);
  check('social: best-part finds the ~35s chorus', near35, best.picks.map(p => p.start));
  check('social: 3 chips shown', best.chips.length === 3, best.chips);
  // click chip -> clip start set
  await page.click('#bestChips .chip:nth-child(1) button:first-child'); await page.waitForTimeout(300);
  const cs1 = await page.evaluate(() => +document.getElementById('clipStartNum').value); check('social: chip sets clip start', Math.abs(cs1 - best.picks[0].start) < 0.11, { cs1 });
  // choose chorus chip (nearest 35)
  const chorusIdx = best.picks.findIndex(p => Math.abs(p.onset - 35) <= 2.5) + 1;
  await page.click('#bestChips .chip:nth-child(' + chorusIdx + ') button:first-child'); await page.waitForTimeout(300);
  await page.screenshot({ path: SHOTS + '/social-maker-best-part-strip.png' });
  // hook + cta
  await page.fill('#hookText', 'They erased my name…'); await page.evaluate(() => { document.getElementById('hookText').dispatchEvent(new Event('input', {bubbles:true})); });
  await setv(page, 'ctaOn', true); await page.waitForTimeout(300);
  await page.evaluate(() => { document.getElementById('title').value = 'ERROR: STILL ALIVE'; document.getElementById('artist').value = 'Chrome Mutiny'; document.getElementById('showSafe').checked = false; });
  const cvShot = async (file) => { const data = await page.evaluate(() => document.getElementById('cv').toDataURL('image/png')); fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64')); };
  for(const [t, name] of [[0.12,'hook-entrance'],[1.2,'hook-settled'],[27.6,'end-card']]){ await page.evaluate(v => window.__viz.ext.setOverlayT(v), t); await page.waitForTimeout(250); await cvShot(SHOTS + '/social-maker-preview-' + name + '.png'); }
  await page.evaluate(() => window.__viz.ext.setOverlayT(null));
  // safe-zone containment: diff of hook / cta / logo against baseline at extreme settings
  const bounds = await page.evaluate(async () => {
    const V = window.__viz, c = document.getElementById('cv'), x = c.getContext('2d');
    const set = (id, v) => { const el = document.getElementById(id); if(el.type === 'checkbox') el.checked = v; else el.value = v; };
    ['kbOn','fxSplit','fxScan','fxSlice','fxFlick','pulse'].forEach(i => set(i, false));
    document.getElementById('title').value = ''; document.getElementById('artist').value = ''; document.getElementById('showSafe').checked = false; set('showProg', false); set('logoOn', false); set('hookOn', false); set('ctaOn', false);
    const wait = ms => new Promise(r => setTimeout(r, ms));
    await wait(900);
    const grab = async () => { await wait(260); return x.getImageData(0, 0, c.width, c.height).data.slice(); };
    const bbox = (a, b) => { let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; for(let i=0;i<a.length;i+=4){ if(Math.abs(a[i]-b[i]) + Math.abs(a[i+1]-b[i+1]) + Math.abs(a[i+2]-b[i+2]) > 40){ const p = i/4, px = p % c.width, py = (p/c.width)|0; if(px<x0)x0=px; if(px>x1)x1=px; if(py<y0)y0=py; if(py>y1)y1=py; } } return x1 < 0 ? null : { x0, y0, x1, y1 }; };
    const out = {}; const box = V.safeBox(); out.safe = { x0: Math.round(box.x), y0: Math.round(box.y), x1: Math.round(box.x2), y1: Math.round(box.y2), W: c.width, H: c.height };
    const diff = async (toggleId, t) => { set(toggleId, false); V.ext.setOverlayT(t); const a = await grab(); set(toggleId, true); const b = await grab(); set(toggleId, false); return bbox(a, b); };
    out.hook = [];
    for(const [y, size, text] of [[15,200,'THEY ERASED MY NAME. THEY FORGOT TO CHECK IF I DIED.'],[75,200,'They erased my name…'],[30,40,'Hi'],[45,120,'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWW'],[30,96,'They erased my name…']]){
      set('hookY', y); set('hookSize', size); set('hookText', text);
      for(const t of [0.05, 0.2, 1.0]) out.hook.push({ y, size, t, bb: await diff('hookOn', t) });
    }
    out.cta = []; set('ctaText', 'Full song on Midnight Waveform');
    for(const [y, size, text] of [[30,120,'Full song on Midnight Waveform — stream it everywhere now'],[80,120,'Full song on Midnight Waveform'],[72,54,'Full song on Midnight Waveform']]){
      set('ctaY', y); set('ctaSize', size); set('ctaText', text);
      for(const t of [27.55, 29.5]) out.cta.push({ y, size, t, bb: await diff('ctaOn', t) });
    }
    V.ext.setOverlayT(null);
    out.logo = [];
    for(const [pos, size, margin] of [['tl',60,0],['tr',60,0],['bl',60,0],['br',60,0],['c',60,15],['br',18,4]]){ set('logoPos', pos); set('logoSize', size); set('logoMargin', margin); out.logo.push({ pos, size, margin, bb: await diff('logoOn', null) }); }
    return out;
  });
  const S_ = bounds.safe; const inside = bb => bb && bb.x0 >= S_.x0 - 2 && bb.x1 <= S_.x1 + 2 && bb.y0 >= S_.y0 - 2 && bb.y1 <= S_.y1 + 2;
  console.log('SAFE BOX', JSON.stringify(S_));
  check('social: hook text stays inside safe zone (all sizes/positions/animation frames)', bounds.hook.every(h => h.bb && inside(h.bb)), bounds.hook.filter(h => !h.bb || !inside(h.bb)));
  console.log('hook bboxes', JSON.stringify(bounds.hook.slice(0,6).map(h => h.bb)));
  check('social: end card stays inside safe zone', bounds.cta.every(h => h.bb && inside(h.bb)), bounds.cta.filter(h => !h.bb || !inside(h.bb)));
  check('social: logo stays inside safe zone (even at 60% size)', bounds.logo.every(h => inside(h.bb)), bounds.logo);
  await page.evaluate(() => { const set = (id, v) => { const el = document.getElementById(id); if(el.type === 'checkbox') el.checked = v; else el.value = v; }; set('hookText', 'They erased my name…'); set('hookY', 30); set('hookSize', 96); set('ctaOn', true); set('ctaY', 72); set('ctaSize', 54); set('logoPos', 'br'); set('logoSize', 18); set('logoMargin', 4); set('showSafe', true); });
  await pick(page, '#presetSel', 'a:chrome-mutiny'); await page.waitForTimeout(500);
  await page.evaluate(() => { document.getElementById('showSafe').checked = true; });
  await page.screenshot({ path: SHOTS + '/social-maker-ui.png' });
  await page.evaluate(() => document.getElementById('showSafe').checked = false);
  // 1:1 safe check quickly
  await page.click('#aspectSeg button[data-a="1:1"]'); await page.waitForTimeout(500);
  const sq = await page.evaluate(async () => { const V = window.__viz, c = document.getElementById('cv'), x = c.getContext('2d'); const set = (id, v) => { const el = document.getElementById(id); if(el.type === 'checkbox') el.checked = v; else el.value = v; }; const w = ms => new Promise(r => setTimeout(r, ms)); ['kbOn','fxSplit','fxScan','fxSlice','fxFlick','pulse'].forEach(i => set(i, false)); set('title',''); set('artist',''); set('logoOn', false); set('ctaOn', false); set('hookText',''); await w(900); const a = Array.from(x.getImageData(0,0,c.width,c.height).data); set('hookText','They erased my name…'); set('logoOn', true); set('ctaOn', true); V.ext.setOverlayT(1.0); await w(400); const b = x.getImageData(0,0,c.width,c.height).data; let x0=1e9,y0=1e9,x1=-1,y1=-1; for(let i=0;i<a.length;i+=4){ if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>40){ const p=i/4, px=p%c.width, py=(p/c.width)|0; x0=Math.min(x0,px);x1=Math.max(x1,px);y0=Math.min(y0,py);y1=Math.max(y1,py);} } V.ext.setOverlayT(null); const bx = V.safeBox(); return { bb:{x0,y0,x1,y1}, safe:{x0:bx.x,y0:bx.y,x1:bx.x2,y1:bx.y2}, size:[c.width,c.height] }; });
  check('social: 1:1 overlays inside safe zone', sq.bb.x0 >= sq.safe.x0-2 && sq.bb.x1 <= sq.safe.x1+2 && sq.bb.y0 >= sq.safe.y0-2 && sq.bb.y1 <= sq.safe.y1+2, sq);
  await page.click('#aspectSeg button[data-a="9:16"]'); await page.waitForTimeout(300);
  // persistence: hook text saved, audio not
  await page.waitForTimeout(500);
  const stored = await page.evaluate(() => localStorage.getItem('musicViz.socialMaker.settings.v2') || '');
  check('social: settings saved without media data', stored.includes('They erased my name') && stored.length < 6000 && !/data:|blob:/.test(stored), { bytes: stored.length });
  // short export (3 s clip) starting at chorus; hook + end card burned in
  await setv(page, 'hookDur', 1.2); await setv(page, 'ctaDur', 1.2); await setv(page, 'res', '0.6667');
  await page.evaluate(() => { document.getElementById('showSafe').checked = true; });
  await page.click('#lenSeg button[data-len="custom"]'); await setv(page, 'customLen', 4);
  await page.evaluate((s) => window.__viz.setClipStart(s, false), best.picks[chorusIdx-1].start);
  const dl = page.waitForEvent('download', { timeout: 60000 });
  await page.evaluate(() => { window.__lastExport = null; document.getElementById('exportBtn').click(); });
  const d = await dl; const sp = OUT + '/' + d.suggestedFilename(); await d.saveAs(sp);
  await page.waitForFunction(() => !!window.__lastExport, null, { timeout: 30000 });
  console.log('social export:', JSON.stringify(await page.evaluate(() => window.__lastExport)));
  fs.writeFileSync(OUT + '/social-export-path.txt', sp);
  // batch: 3 clips of 3 s
  await page.click('#lenSeg button[data-len="custom"]'); await setv(page, 'customLen', 3);
  await page.evaluate(() => { const s = window.__viz.ext.bestPicks; document.getElementById('batchFill').click(); });
  const files = []; page.on('download', async dd => { const p = OUT + '/' + dd.suggestedFilename(); await dd.saveAs(p); files.push(dd.suggestedFilename()); });
  await page.evaluate(() => window.__viz.ext.runBatch());
  await page.waitForFunction(() => !window.__viz.ext.batch.active, null, { timeout: 90000 });
  await page.waitForTimeout(1500);
  const bf = await page.evaluate(() => window.__viz.ext.batch.files.map(f => f.name));
  console.log('batch files:', JSON.stringify(bf), 'downloads:', JSON.stringify(files));
  check('social: batch exported 3 separate files with song + start time in the name', bf.length === 3 && new Set(bf).size === 3 && bf.every(n => /start-\d+m\d+(\.\d)?s/.test(n) && /blood-and-borders/.test(n)), bf);
  await page.screenshot({ path: SHOTS + '/social-maker-batch-done.png' });
  check('social: no console errors', errors.length === 0, errors);
  await page.close();
}
await browser.close();
const failed = results.filter(r => !r.ok); console.log('\nSUMMARY: ' + (results.length - failed.length) + '/' + results.length + ' checks passed'); if(failed.length) console.log('FAILED:', failed.map(f => f.name));
