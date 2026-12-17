/* ======================================================================
   v2 additions shared by the Video Maker and the Social Maker:
   style presets, remembered settings, Ken Burns motion, glitch effects, logo layer
   ====================================================================== */
const IS_SOCIAL = (typeof safeBox === 'function');
const EXTRA_NUM = ['kbSpeed','kbInt','fxSplitI','fxScanI','fxSliceI','fxFlickI','logoSize','logoOpacity','logoMargin']
  .concat(IS_SOCIAL ? ['hookDur','hookY','hookSize','ctaDur','ctaY','ctaSize'] : []);
const EXTRA_FMT = { kbSpeed:v=>(+v).toFixed(1)+'×', kbInt:v=>v+'%', fxSplitI:v=>v+'%', fxScanI:v=>v+'%', fxSliceI:v=>v+'%', fxFlickI:v=>v+'%',
  logoSize:v=>v+'%', logoOpacity:v=>v+'%', logoMargin:v=>v+'%', hookDur:v=>(+v).toFixed(1)+'s', hookY:v=>v+'%', hookSize:v=>v,
  ctaDur:v=>(+v).toFixed(1)+'s', ctaY:v=>v+'%', ctaSize:v=>v };
function readState(){
  readStateBase();
  EXTRA_NUM.forEach(id => { const el = $(id); S[id] = parseFloat(el.value); const o = $(id+'V'); if(o) o.textContent = EXTRA_FMT[id](el.value); });
  ['kbOn','fxSplit','fxScan','fxSlice','fxFlick','logoOn'].forEach(id => { S[id] = $(id).checked; });
  S.logoPos = $('logoPos').value; S.logoBlend = $('logoBlend').value;
  if(IS_SOCIAL){
    S.hookOn = $('hookOn').checked; S.hookText = $('hookText').value; S.hookColor = $('hookColor').value;
    S.ctaOn = $('ctaOn').checked; S.ctaText = $('ctaText').value;
  }
  if(typeof readStateV3 === 'function') readStateV3();
}

/* ---------------- Ken Burns background motion ---------------- */
let kbT = 0, bgQLast = 1;
function bgQ(){ return (S.kbOn && S.kbInt > 0) ? 1.3 : 1; }   // background is built a little oversize so the zoom stays sharp
function drawBackground(sc, dt){
  if(typeof slidesActive === 'function' && slidesActive()){ drawSlideshow(sc, dt); return; }
  const q = bgQ();
  if(q === 1){ ctx.drawImage(bgCv, W*(1-sc)/2, H*(1-sc)/2, W*sc, H*sc); return; }
  kbT += dt * S.kbSpeed;
  const I = S.kbInt/100;
  const z = 1 + 0.12*I + 0.18*I*(0.5 - 0.5*Math.cos(kbT*2*Math.PI/48));
  const maxX = (1 - 1/z)/2*W*0.9, maxY = (1 - 1/z)/2*H*0.9;
  const px = Math.sin(kbT*2*Math.PI/67)*maxX, py = Math.sin(kbT*2*Math.PI/41 + 1.3)*maxY;
  const sw = bgCv.width/z, sh = bgCv.height/z;
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bgCv, (bgCv.width - sw)/2 + px*q, (bgCv.height - sh)/2 + py*q, sw, sh, W*(1-sc)/2, H*(1-sc)/2, W*sc, H*sc);
}

/* ---------------- Glitch effects (bass-reactive) ---------------- */
const fx = { hit:0, flick:0, slow:0, lastHit:-1, clock:0, slices:[], sliceAge:99, copy:null, tR:null, tC:null, scanOff:0, ms:0 };
function resetFxClocks(){ kbT = 0; fx.hit = 0; fx.flick = 0; fx.clock = 0; fx.lastHit = -1; fx.slices = []; if(typeof resetSlideClock === 'function') resetSlideClock(); }
function fxCanvas(key){
  let c = fx[key];
  if(!c){ c = fx[key] = document.createElement('canvas'); }
  if(c.width !== W || c.height !== H){ c.width = W; c.height = H; }
  return c;
}
function triggerHit(strength){ fx.hit = Math.max(fx.hit, strength); fx.lastHit = fx.clock; fx.sliceAge = 99; if(S.fxFlick) fx.flick = 0.07 + Math.random()*0.07; }
function applyGlitch(dt){
  fx.clock += dt;
  fx.slow += (bass - fx.slow) * Math.min(1, dt*4);
  const rise = bass - fx.slow;
  if(rise > 0.08 && bass > 0.22 && fx.clock - fx.lastHit > 0.10){
    triggerHit(Math.min(1, 0.45 + rise*3));
    if(S.fxFlick && Math.random() > 0.25 + 0.6*(S.fxFlickI/100)) fx.flick = 0;
  }
  fx.hit *= Math.exp(-dt*9);
  if(fx.flick > 0) fx.flick -= dt;
  if(!(S.fxSplit || S.fxScan || S.fxSlice || S.fxFlick)) return;
  const t0 = performance.now(), hit = fx.hit;
  // slice displacement: horizontal strips of the picture jump sideways (wraps around)
  if(S.fxSlice && hit > 0.12){
    const I = S.fxSliceI/100, cp = fxCanvas('copy');
    cp.getContext('2d').drawImage(cv, 0, 0);
    fx.sliceAge += dt;
    if(fx.sliceAge > 0.045 || !fx.slices.length){
      const n = Math.round(2 + I*8*hit + Math.random()*2); fx.slices = [];
      for(let i=0;i<n;i++){
        const h = Math.max(4, Math.round(H*(0.012 + Math.random()*0.07*(0.4 + I)))), y = Math.floor(Math.random()*(H-h));
        const dx = (Math.random() < 0.5 ? -1 : 1) * W*(0.015 + Math.random()*0.10)*I*(0.4 + 0.6*hit);
        fx.slices.push({ y, h, dx });
      }
      fx.sliceAge = 0;
    }
    for(const s of fx.slices){
      ctx.drawImage(cp, 0, s.y, W, s.h, s.dx, s.y, W, s.h);
      ctx.drawImage(cp, 0, s.y, W, s.h, s.dx > 0 ? s.dx - W : s.dx + W, s.y, W, s.h);
    }
  }
  // chromatic (RGB) split: red and cyan ghosts pushed apart, stronger on hits (1:1 pixel copies, no scaling, so it stays cheap)
  if(S.fxSplit){
    const I = S.fxSplitI/100, a = Math.round(W*0.022*I*(0.12 + 0.88*hit));
    if(a >= 1){
      const tR = fxCanvas('tR'), tC = fxCanvas('tC'), gr = tR.getContext('2d'), gc = tC.getContext('2d');
      gr.globalCompositeOperation = 'copy'; gr.drawImage(cv, 0, 0); gr.globalCompositeOperation = 'multiply'; gr.fillStyle = '#ff0000'; gr.fillRect(0, 0, W, H); gr.globalCompositeOperation = 'source-over';
      gc.globalCompositeOperation = 'copy'; gc.drawImage(cv, 0, 0); gc.globalCompositeOperation = 'multiply'; gc.fillStyle = '#00ffff'; gc.fillRect(0, 0, W, H); gc.globalCompositeOperation = 'source-over';
      ctx.save();
      ctx.globalCompositeOperation = 'copy'; ctx.drawImage(tR, a, 0);
      ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(tC, -a, 0);
      ctx.restore();
    }
  }
  // scanlines (+ a faint rolling bar), a bit stronger on hits
  if(S.fxScan){
    const I = S.fxScanI/100, lh = Math.max(3, Math.round(4*U));
    fx.scanOff = (fx.scanOff + dt*30*U) % lh;
    ctx.save(); ctx.globalAlpha = Math.min(0.85, I*(0.32 + 0.35*hit)); ctx.fillStyle = '#000'; ctx.beginPath();
    const th = Math.ceil(lh/2); for(let y = fx.scanOff - lh; y < H; y += lh) ctx.rect(0, y, W, th);
    ctx.fill(); ctx.restore();
    const ry = ((fx.clock*0.11) % 1.25 - 0.12)*H, g = ctx.createLinearGradient(0, ry - 70*U, 0, ry + 70*U);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,' + (0.05*I + 0.07*I*hit).toFixed(3) + ')'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.save(); ctx.fillStyle = g; ctx.fillRect(0, ry - 70*U, W, 140*U); ctx.restore();
  }
  // brief flicker: a quick bright or dark flash
  if(S.fxFlick && fx.flick > 0){
    const I = S.fxFlickI/100; ctx.save();
    ctx.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,' + (0.06 + 0.22*I*Math.random()).toFixed(3) + ')' : 'rgba(0,0,0,' + (0.12 + 0.4*I*Math.random()).toFixed(3) + ')';
    ctx.fillRect(0, 0, W, H); ctx.restore();
  }
  fx.ms = fx.ms*0.9 + (performance.now() - t0)*0.1;
}

/* ---------------- Logo / watermark layer ---------------- */
let logoImg = null, logoUrl = null;
$('logoFile').addEventListener('change', e => {
  const f = e.target.files[0]; if(!f) return;
  if(logoUrl) URL.revokeObjectURL(logoUrl);
  logoUrl = URL.createObjectURL(f);
  const im = new Image();
  im.onload = () => { logoImg = im; $('logoName').textContent = f.name; $('logoOn').checked = true; };
  im.onerror = () => setStatus('Could not read that logo image.');
  im.src = logoUrl;
});
$('logoClear').addEventListener('click', () => { logoImg = null; $('logoFile').value = ''; $('logoName').textContent = 'Choose logo image…'; });
function logoRect(){
  if(!logoImg || !S.logoOn) return null;
  const area = IS_SOCIAL ? safeBox() : { x:0, y:0, w:W, h:H };
  const m = S.logoMargin/100*Math.min(W, H);
  const iw = logoImg.naturalWidth || logoImg.width, ih = logoImg.naturalHeight || logoImg.height; if(!iw || !ih) return null;
  let lw = W*S.logoSize/100, lh = lw*ih/iw;
  const k = Math.min(1, Math.max(8, area.w - 2*m)/lw, Math.max(8, area.h - 2*m)/lh); lw *= k; lh *= k;   // never leave the safe area
  const p = S.logoPos;
  const x = p.indexOf('l') >= 0 ? area.x + m : p.indexOf('r') >= 0 ? area.x + area.w - m - lw : area.x + (area.w - lw)/2;
  const y = p.indexOf('t') >= 0 ? area.y + m : p.indexOf('b') >= 0 ? area.y + area.h - m - lh : area.y + (area.h - lh)/2;
  return { x, y, w: lw, h: lh };
}
function drawLogo(){
  const r = logoRect(); if(!r) return;
  ctx.save(); ctx.globalAlpha = S.logoOpacity/100; if(S.logoBlend === 'screen') ctx.globalCompositeOperation = 'screen';
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(logoImg, r.x, r.y, r.w, r.h); ctx.restore();
}
// nudge a centred text block up or down so it does not sit on top of the logo
function avoidLogo(cx, cy, bw, bh, box){
  const lr = logoRect(); if(!lr) return cy;
  const ov = cx - bw/2 < lr.x + lr.w && cx + bw/2 > lr.x && cy - bh/2 < lr.y + lr.h && cy + bh/2 > lr.y;
  if(!ov) return cy;
  const gap = 14*U, lcy = lr.y + lr.h/2;
  const ny = lcy > cy ? lr.y - gap - bh/2 : lr.y + lr.h + gap + bh/2;
  return Math.max(box.y + bh/2 + 8*U, Math.min(box.y2 - bh/2 - 8*U, ny));
}

/* ---------------- Alias style presets ---------------- */
const FONTS = { sans:'-apple-system,"Helvetica Neue",Arial,sans-serif', heavy:'"Arial Black","Helvetica Neue",Impact,sans-serif', serif:'Georgia,"Times New Roman",serif', mono:'"Courier New",Menlo,monospace', impact:'Impact,"Arial Narrow",sans-serif' };
const FX_OFF = { fxSplit:false, fxSplitI:50, fxScan:false, fxScanI:40, fxSlice:false, fxSliceI:50, fxFlick:false, fxFlickI:40 };
const PRESETS = [
  { id:'chrome-mutiny', name:'Chrome Mutiny', note:'Cyberpunk industrial metal — neon cyan to magenta, Impact type, mirrored spectrum, slow Ken Burns, and RGB split / scanlines / slice shift / flicker on every bass hit.',
    v: Object.assign({}, FX_OFF, { style:'barsMirror', color1:'#00e5ff', color2:'#ff2bd6', useGrad:true, glow:34, sens:1.35, smooth:0.7, bars:72, thick:5, mirror:true, darken:42, blur:0, pulse:true,
      font:FONTS.impact, textColor:'#e6f4ff', kbOn:true, kbSpeed:1.2, kbInt:45, fxSplit:true, fxSplitI:55, fxScan:true, fxScanI:35, fxSlice:true, fxSliceI:45, fxFlick:true, fxFlickI:30 }) },
  { id:'precice', name:'pREC.ice', note:'The original look: violet to cyan, clean sans type, mirrored spectrum, gentle Ken Burns, no glitch. (One name, many voices — the neutral house style.)',
    v: Object.assign({}, FX_OFF, { style:'barsMirror', color1:'#7c5cff', color2:'#22d3ee', useGrad:true, glow:22, sens:1.2, smooth:0.78, bars:64, thick:4, mirror:true, darken:35, blur:0, pulse:true,
      font:FONTS.sans, textColor:'#ffffff', kbOn:true, kbSpeed:0.7, kbInt:25 }) },
  { id:'cinderwall', name:'Cinderwall', note:'Dark alt-rock / post-grunge — ember orange to crimson, heavy type, a raw waveform line, dark background, slow Ken Burns and a low fire-flicker.',
    v: Object.assign({}, FX_OFF, { style:'wave', color1:'#ff6a1f', color2:'#b0121b', useGrad:true, glow:20, sens:1.2, smooth:0.8, bars:64, thick:5, mirror:true, darken:52, blur:0, pulse:true,
      font:FONTS.heavy, textColor:'#efe6dc', kbOn:true, kbSpeed:0.6, kbInt:35, fxFlick:true, fxFlickI:25 }) },
  { id:'vaultwood', name:'Vaultwood', note:'Cinematic Celtic folk-punk / gothic — lantern gold to deep plum, serif type, drifting particles like smoke and sparks, slow Ken Burns, a faint lantern flicker.',
    v: Object.assign({}, FX_OFF, { style:'particles', color1:'#f2b24a', color2:'#7b3fa0', useGrad:true, glow:30, sens:1.2, smooth:0.8, bars:64, thick:4, mirror:true, darken:48, blur:0, pulse:true,
      font:FONTS.serif, textColor:'#f4e7c8', kbOn:true, kbSpeed:0.5, kbInt:40, fxFlick:true, fxFlickI:22 }) },
  { id:'country-americana', name:'Country / Americana', note:'Warm acoustic country — amber, cream and warm white, a classic serif, gentle Ken Burns and a string of old-fashioned lights. No glitch.',
    v: Object.assign({}, FX_OFF, { style:'stringLights', color1:'#f2b24a', color2:'#fff4e0', useGrad:true, glow:16, sens:1.05, smooth:0.84, bars:24, thick:3, mirror:true, darken:30, blur:0, pulse:false,
      font:FONTS.serif, textColor:'#fff4e0', kbOn:true, kbSpeed:0.45, kbInt:22, lightsMode:'amber', slideMode:'even', slideFade:1.1 }) }
];
const PRESET_KEYS = ['style','color1','color2','useGrad','glow','sens','smooth','bars','thick','mirror','darken','blur','pulse','font','textColor','kbOn','kbSpeed','kbInt',
  'fxSplit','fxSplitI','fxScan','fxScanI','fxSlice','fxSliceI','fxFlick','fxFlickI','lightsMode','slideMode','slideFade'];
const USER_PRESET_EXTRA = ['logoPos','logoSize','logoOpacity','logoMargin','logoBlend','coverOn','coverPos','coverSize','coverOpacity','coverMargin','lyricsOn','lyricsY','lyricsSize','lyricsColor','lyricsFont','lyricsBackdrop','lyricsFade','slideDur'];
const SKEY = IS_SOCIAL ? 'musicViz.socialMaker.settings.v2' : 'musicViz.videoMaker.settings.v2';
const SKEY3 = IS_SOCIAL ? 'musicViz.socialMaker.settings.v3' : 'musicViz.videoMaker.settings.v3';
const UKEY = 'musicViz.userPresets.v2';
function setCtl(id, v){
  const el = $(id); if(!el) return;
  if(el.type === 'checkbox') el.checked = !!v;
  else {
    if(el.tagName === 'SELECT' && ![...el.options].some(o => o.value === String(v))) return;
    el.value = v;
  }
  el.dispatchEvent(new Event('input', {bubbles:true})); el.dispatchEvent(new Event('change', {bubbles:true}));
}
function applyValues(vals){
  Object.keys(vals).forEach(k => setCtl(k, vals[k]));
  readState(); buildSprites(); bgDirty = true;
}
function snapshot(ids){ const o = {}; ids.forEach(id => { const el = $(id); if(el) o[id] = el.type === 'checkbox' ? el.checked : el.value; }); return o; }
function loadUserPresets(){ try{ const a = JSON.parse(localStorage.getItem(UKEY) || '[]'); return Array.isArray(a) ? a : []; }catch(e){ return []; } }
function storeUserPresets(a){ try{ localStorage.setItem(UKEY, JSON.stringify(a)); return true; }catch(e){ setStatus('Could not save: this browser is blocking local storage.'); return false; } }
function buildPresetSelect(selected){
  const sel = $('presetSel'); sel.innerHTML = '';
  sel.add(new Option('— Custom (no preset) —', ''));
  const g1 = document.createElement('optgroup'); g1.label = 'Alias presets';
  PRESETS.forEach(p => g1.appendChild(new Option(p.name, 'a:' + p.id))); sel.appendChild(g1);
  const ups = loadUserPresets();
  if(ups.length){ const g2 = document.createElement('optgroup'); g2.label = 'My presets'; ups.forEach(p => g2.appendChild(new Option(p.name, 'u:' + p.name))); sel.appendChild(g2); }
  sel.value = selected || ''; if(sel.value !== (selected || '')) sel.value = '';
  presetUi();
}
function presetUi(){
  const v = $('presetSel').value; let note = 'One click loads an alias look: colors, font, visualizer style, background motion and glitch effects. You can still tweak anything afterwards.';
  if(v.startsWith('a:')){ const p = PRESETS.find(x => 'a:' + x.id === v); if(p) note = p.note; }
  else if(v.startsWith('u:')) note = 'Your saved preset. Applying it restores the look, motion, effects and logo placement you saved.';
  $('presetNote').textContent = note; $('presetDel').disabled = !v.startsWith('u:');
}
function applyPresetByValue(v){
  if(v.startsWith('a:')){ const p = PRESETS.find(x => 'a:' + x.id === v); if(p) applyValues(p.v); }
  else if(v.startsWith('u:')){ const p = loadUserPresets().find(x => 'u:' + x.name === v); if(p) applyValues(p.v); }
  presetUi();
}

/* ---------------- Remembered settings + reset ---------------- */
const SKIP_PERSIST = new Set(['title','clipStart','clipStartNum','presetName','presetSel']);
function persistIds(){
  return [...document.querySelectorAll('aside input, aside select, aside textarea')]
    .filter(el => el.id && el.type !== 'file' && el.type !== 'button' && !SKIP_PERSIST.has(el.id) && el.id.indexOf('batch') !== 0).map(el => el.id);
}
let DEFAULTS = null, saveTimer = null, restoring = false;
function saveSettings(){
  if(restoring || !DEFAULTS) return;
  const body = { v: snapshot(persistIds()), aspect, lenPref: IS_SOCIAL ? clipLenPref : null, preset: $('presetSel').value };
  try{ localStorage.setItem(SKEY, JSON.stringify(body)); }catch(e){}
  try{ localStorage.setItem(SKEY3, JSON.stringify(Object.assign({ schema: 3 }, body))); }catch(e){}
}
function scheduleSave(){ clearTimeout(saveTimer); saveTimer = setTimeout(saveSettings, 250); }
function applySettingsObject(o){
  restoring = true;
  try{
    if(o.aspect && o.aspect !== aspect){ const b = document.querySelector('#aspectSeg button[data-a="' + o.aspect + '"]'); if(b) b.click(); }
    Object.keys(o.v || {}).forEach(k => setCtl(k, o.v[k]));
    if(IS_SOCIAL && o.lenPref != null) setLenPref(o.lenPref === 'custom' ? 'custom' : parseInt(o.lenPref, 10));
    readState(); setSize(); buildSprites(); bgDirty = true;
  } finally { restoring = false; }
}
function restoreSettings(){
  // v3 is preferred. A browser that only has a v2 blob (this app, or the previous version) still restores.
  let o3 = null, o2 = null;
  try{ o3 = JSON.parse(localStorage.getItem(SKEY3) || 'null'); }catch(e){}
  try{ o2 = JSON.parse(localStorage.getItem(SKEY) || 'null'); }catch(e){}
  const o = o3 || o2;
  if(!o) return;
  applySettingsObject(o);
  buildPresetSelect(o.preset || '');
}
function resetToDefaults(){
  if(typeof exporting !== 'undefined' && exporting) return;
  try{ localStorage.removeItem(SKEY); localStorage.removeItem(SKEY3); }catch(e){}
  applySettingsObject(DEFAULTS);
  buildPresetSelect('');
  setStatus('Settings reset to defaults. Your saved presets were kept.');
}
function initExtras(){
  buildPresetSelect('');
  DEFAULTS = { v: snapshot(persistIds()), aspect: aspect, lenPref: IS_SOCIAL ? clipLenPref : null };
  restoreSettings();
  $('presetSel').addEventListener('change', () => { applyPresetByValue($('presetSel').value); scheduleSave(); });
  $('presetSave').addEventListener('click', () => {
    const name = $('presetName').value.trim().replace(/[<>&"]/g, '').slice(0, 40); if(!name){ $('presetName').focus(); return; }
    const ups = loadUserPresets().filter(p => p.name !== name);
    ups.push({ name, v: snapshot(PRESET_KEYS.concat(USER_PRESET_EXTRA)) });
    if(storeUserPresets(ups)){ buildPresetSelect('u:' + name); $('presetName').value = ''; setStatus('Saved preset "' + name + '".'); scheduleSave(); }
  });
  $('presetDel').addEventListener('click', () => {
    const v = $('presetSel').value; if(!v.startsWith('u:')) return;
    storeUserPresets(loadUserPresets().filter(p => 'u:' + p.name !== v)); buildPresetSelect(''); scheduleSave();
  });
  $('resetBtn').addEventListener('click', resetToDefaults);
  $('fxTest').addEventListener('click', () => { triggerHit(1); if(S.fxFlick) fx.flick = 0.12; });
  if(typeof initV3 === 'function') initV3();
  document.addEventListener('input', scheduleSave); document.addEventListener('change', scheduleSave);
  document.querySelectorAll('#aspectSeg button, #lenSeg button').forEach(b => b.addEventListener('click', scheduleSave));
}
const EXT = { fx, PRESETS, applyValues, applyPresetByValue, triggerHit, resetToDefaults, saveSettings, snapshot, persistIds, loadUserPresets, get logoLoaded(){ return !!logoImg; } };
