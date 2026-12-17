/* ======================================================================
   v3 — slideshow background, cover card, lyric captions,
   string lights and guitar strings. Shared by both tools.
   ====================================================================== */
let slides = [];
let slideKey = '';
let slideDemo = 0;
let slideHold = null;
let slideHoldDur = 0;
let loadToken = 0;
let lightsT = 0;
let beatState = { index:0, hold:0, fading:0, from:0, to:0, lastBass:0 };
let coverImg = null, coverUrl = null;
let lyricSrc = '', lyricLines = [], tapIndex = 0;
let captureTrack = null;
let writingLyrics = false;
let lyricLineCount = 0;
let lyricFirst = '';
let stampResetOnInput = false;
const stampUndo = [];
let capLayer = null;
const bulbSprites = Object.create(null);

function readStateV3(){
  const num = ['slideDur','slideFade','coverSize','coverOpacity','coverMargin','lyricsSize','lyricsY','lyricsFade'];
  const fmt = {
    slideDur: v => (+v).toFixed(1) + 's', slideFade: v => (+v).toFixed(1) + 's',
    coverSize: v => v + '%', coverOpacity: v => v + '%', coverMargin: v => v + '%',
    lyricsSize: v => v, lyricsY: v => v + '%', lyricsFade: v => (+v).toFixed(2) + 's'
  };
  num.forEach(id => {
    const el = $(id); if(!el) return;
    S[id] = parseFloat(el.value);
    const o = $(id + 'V'); if(o) o.textContent = fmt[id](el.value);
  });
  ['coverOn','lyricsOn','lyricsTapOn'].forEach(id => { const el = $(id); if(el) S[id] = el.checked; });
  ['slideMode','lightsMode','coverPos','lyricsColor','lyricsFont','lyricsBackdrop'].forEach(id => { const el = $(id); if(el) S[id] = el.value; });
  const box = $('lyricsBox'); if(box) S.lyricsText = box.value;
}

function slidesActive(){ return slides.length >= 2; }
function resetSlideClock(){
  slideDemo = 0;
  slideHold = null;
  beatState = { index:0, hold:0, fading:0, from:0, to:0, lastBass:0 };
}

/* ---------------- slideshow timing (pure; tested directly) ---------------- */
function slideTimeline(t, dur, n, mode, per, fadeDur){
  n = Math.max(1, n|0);
  const span = mode === 'duration' ? Math.max(0.4, +per || 5) : Math.max(0.4, (+dur || n) / n);
  const fd = Math.min(Math.max(0, +fadeDur || 0), span * 0.49);
  const u = (+t || 0) / span;
  const base = Math.floor(u);
  const idx = ((base % n) + n) % n;
  const frac = u - base;
  const start = 1 - (fd > 0.02 ? fd / span : 0);
  const fade = fd > 0.02 && frac >= start ? (frac - start) / (fd / span) : 0;
  return { index: idx, fade: Math.max(0, Math.min(1, fade)), next: (idx + 1) % n, span };
}
function advanceBeat(st, bassNow, dt, mode, fadeDur, minHold, maxHold, n){
  const s = Object.assign({ index:0, hold:0, fading:0, from:0, to:0, lastBass:0 }, st || {});
  n = Math.max(1, n|0);
  fadeDur = Math.max(0.05, +fadeDur || 0.4);
  if(s.fading > 0){
    s.fading = Math.max(0, s.fading - dt);
    const fade = 1 - s.fading / fadeDur;
    if(s.fading <= 0){
      const idx = s.to;
      return { state: { index: idx, hold: 0, fading: 0, from: idx, to: idx, lastBass: bassNow }, index: idx, fade: 0, next: (idx + 1) % n };
    }
    return { state: s, index: s.from, fade, next: s.to };
  }
  s.hold += dt;
  const rise = bassNow - s.lastBass;
  s.lastBass = bassNow;
  const hit = mode === 'hits' ? (rise > 0.10 && bassNow > 0.32) : (rise > 0.05 && bassNow > 0.16);
  if(s.hold >= minHold && (hit || s.hold >= maxHold)){
    const from = s.index, to = (s.index + 1) % n;
    s.from = from; s.to = to; s.fading = fadeDur; s.hold = 0;
    return { state: s, index: from, fade: 0, next: to };
  }
  return { state: s, index: s.index, fade: 0, next: (s.index + 1) % n };
}
function slideClock(dt){
  const durFallback = Math.max(1, slides.length * Math.max(0.4, +S.slideDur || 5));
  if(slideHold != null) return { t: Math.max(0, slideHold), dur: slideHoldDur || durFallback };
  if(hasAudio && isFinite(audio.duration) && audio.duration > 0){
    if(typeof clipBounds === 'function'){
      const b = clipBounds();
      let rel;
      if(typeof forceClipT !== 'undefined' && forceClipT != null) rel = forceClipT;
      else rel = (audio.currentTime || 0) - b.start;
      return { t: Math.max(0, rel), dur: Math.max(0.5, b.len || durFallback) };
    }
    return { t: Math.max(0, audio.currentTime || 0), dur: audio.duration };
  }
  slideDemo += dt;
  return { t: slideDemo, dur: durFallback };
}
function beatPosition(dt){
  const fadeDur = Math.max(0.05, +S.slideFade || 0.8);
  const minHold = 1.25;
  const maxHold = Math.max(minHold + 0.4, +S.slideDur || 6);
  const r = advanceBeat(beatState, bass, dt, S.slideMode, fadeDur, minHold, maxHold, slides.length);
  beatState = r.state;
  return r;
}

function paintPlate(plate, sc, t){
  if(!plate || !plate.width) return;
  const q = bgQ();
  if(q === 1){ ctx.drawImage(plate, W*(1-sc)/2, H*(1-sc)/2, W*sc, H*sc); return; }
  const I = S.kbInt/100;
  const z = 1 + 0.12*I + 0.18*I*(0.5 - 0.5*Math.cos(t*2*Math.PI/48));
  const maxX = (1 - 1/z)/2*W*0.9, maxY = (1 - 1/z)/2*H*0.9;
  const px = Math.sin(t*2*Math.PI/67)*maxX, py = Math.sin(t*2*Math.PI/41 + 1.3)*maxY;
  const sw = plate.width/z, sh = plate.height/z;
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(plate, (plate.width - sw)/2 + px*q, (plate.height - sh)/2 + py*q, sw, sh, W*(1-sc)/2, H*(1-sc)/2, W*sc, H*sc);
}
function ensureBaked(){
  const key = [W, H, bgQ(), S.blur, S.darken, Math.round((U||1)*1000)].join('|');
  if(key === slideKey && slides.every(s => s.bakedKey === key && s.cv && s.cv.width)) return;
  const prev = img;
  for(let i=0;i<slides.length;i++){
    const s = slides[i];
    img = s.im;
    buildBackground();
    const c = s.cv || (s.cv = document.createElement('canvas'));
    if(c.width !== bgCv.width || c.height !== bgCv.height){ c.width = bgCv.width; c.height = bgCv.height; }
    const g = c.getContext('2d');
    g.setTransform(1,0,0,1,0,0);
    g.clearRect(0, 0, c.width, c.height);
    g.drawImage(bgCv, 0, 0);
    s.bakedKey = key;
  }
  img = prev;
  if(prev) buildBackground();
  slideKey = key;
}
function drawSlideshow(sc, dt){
  ensureBaked();
  const pos = (S.slideMode === 'beats' || S.slideMode === 'hits') ? beatPosition(dt) : (() => { const c = slideClock(dt); return slideTimeline(c.t, c.dur, slides.length, S.slideMode, S.slideDur, S.slideFade); })();
  if(bgQ() !== 1) kbT += dt * (S.kbSpeed || 1);
  const n = slides.length;
  const i0 = ((pos.index % n) + n) % n;
  paintPlate(slides[i0].cv, sc, kbT + i0 * 17.2);
  if(pos.fade > 0.004){
    const i1 = ((pos.next != null ? pos.next : i0 + 1) % n + n) % n;
    ctx.save();
    ctx.globalAlpha *= Math.max(0, Math.min(1, pos.fade));
    paintPlate(slides[i1].cv, sc, kbT + i1 * 17.2);
    ctx.restore();
  }
}

/* ---------------- loading, order, removal ---------------- */
function loadImageFile(f){
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(f);
    const im = new Image();
    im.onload = () => res({ im, url, name: f.name || 'Image', cv: document.createElement('canvas'), bakedKey: '' });
    im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('bad image')); };
    im.src = url;
  });
}
function releaseBackgrounds(){
  const urls = new Set();
  if(imgUrl) urls.add(imgUrl);
  slides.forEach(s => { if(s && s.url) urls.add(s.url); });
  urls.forEach(u => { try{ URL.revokeObjectURL(u); }catch(e){} });
  slides = [];
  img = null;
  imgUrl = null;
  slideKey = '';
  bgDirty = true;
}
function applyLoaded(loaded, replace){
  if(replace) releaseBackgrounds();
  if(replace && loaded.length <= 1){
    const one = loaded[0];
    img = one.im; imgUrl = one.url; bgDirty = true;
    $('imgName').textContent = one.name;
    slides = [];
  } else {
    let base = (!replace && slides.length >= 2) ? slides.slice() : [];
    if(!replace && !base.length && img){
      base = [{ im: img, url: imgUrl, name: $('imgName').textContent || 'Image', cv: document.createElement('canvas'), bakedKey: '' }];
    }
    slides = replace ? loaded.slice() : base.concat(loaded);
    if(slides.length >= 2){
      img = slides[0].im; imgUrl = slides[0].url; bgDirty = true; slideKey = '';
      $('imgName').textContent = slides.length + ' images';
    } else if(slides.length === 1){
      const one = slides[0];
      img = one.im; imgUrl = one.url; bgDirty = true;
      $('imgName').textContent = one.name;
      slides = [];
    }
  }
  renderSlideList();
}
function loadBackgroundFiles(fileList, replace){
  const files = [...fileList];
  if(!files.length) return;
  const token = ++loadToken;
  Promise.all(files.map(loadImageFile)).then(loaded => {
    if(token !== loadToken){ loaded.forEach(x => URL.revokeObjectURL(x.url)); return; }
    applyLoaded(loaded, !!replace);
  }).catch(() => setStatus('Could not read that image.'));
}
function renderSlideList(){
  const box = $('slideList'); if(!box) return;
  box.innerHTML = '';
  const multi = slides.length >= 2;
  const names = multi ? slides.map(s => s.name) : (img ? [$('imgName').textContent || 'Image'] : []);
  names.forEach((name, i) => {
    const row = document.createElement('div');
    row.className = 'slideitem';
    const lab = document.createElement('span');
    lab.className = 'nm';
    lab.textContent = (names.length > 1 ? (i + 1) + '. ' : '') + name;
    row.appendChild(lab);
    if(multi){
      row.appendChild(slideBtn('↑', 'up', i, 'Move earlier'));
      row.appendChild(slideBtn('↓', 'down', i, 'Move later'));
    }
    row.appendChild(slideBtn('✕', 'x', i, 'Remove'));
    box.appendChild(row);
  });
  const note = $('slideNote');
  if(note){
    note.textContent = multi
      ? names.length + ' images, crossfading. Even split shares the song (or the clip, in the Social Maker). Per image uses the duration above. Beats and strong hits step forward with the music. Ken Burns still moves each picture.'
      : 'One image behaves exactly as before. Choose several at once, or use Add images, to crossfade a slideshow.';
  }
}
function slideBtn(text, act, i, title){
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'mini'; b.textContent = text;
  b.dataset.act = act; b.dataset.i = String(i); b.title = title;
  b.style.flex = 'none'; b.style.padding = '4px 8px';
  return b;
}
function removeSlide(i){
  if(slides.length >= 2){
    const s = slides[i]; if(!s) return;
    slides.splice(i, 1);
    if(s.url && !slides.some(x => x.url === s.url)){ try{ URL.revokeObjectURL(s.url); }catch(e){} }
    if(slides.length < 2){
      const one = slides[0];
      slides = [];
      if(one){ img = one.im; imgUrl = one.url; $('imgName').textContent = one.name; }
      else { img = null; imgUrl = null; $('imgName').textContent = 'Choose background image…'; }
      bgDirty = true; slideKey = '';
    } else {
      img = slides[0].im; imgUrl = slides[0].url;
      $('imgName').textContent = slides.length + ' images';
      slideKey = '';
    }
  } else {
    releaseBackgrounds();
    $('imgName').textContent = 'Choose background image…';
  }
  renderSlideList();
}
function moveSlide(i, dir){
  if(slides.length < 2) return;
  const j = i + dir;
  if(j < 0 || j >= slides.length) return;
  const tmp = slides[i]; slides[i] = slides[j]; slides[j] = tmp;
  img = slides[0].im; imgUrl = slides[0].url;
  renderSlideList();
}

/* ---------------- string lights + guitar strings ---------------- */
function stageGeom(){
  if(typeof vizLayout === 'function'){
    const L = vizLayout();
    return { x0: L.x0, w: L.w, cy: L.cy };
  }
  const w = W * S.width / 100;
  return { x0: (W - w) / 2, w, cy: H * S.posY / 100 };
}
function mixHex6(a, b, t){
  const A = hexRGB(a), B = hexRGB(b);
  const h = A.map((v, i) => Math.round(v + (B[i] - v) * t));
  return '#' + h.map(v => v.toString(16).padStart(2, '0')).join('');
}
function lightColor(i, n){
  if(S.lightsMode === 'multi'){
    const pal = ['#d32f2f', '#f2b24a', '#2e7d32', '#1565c0', '#fff4e0', '#ef6c00'];
    return pal[i % pal.length];
  }
  if(S.lightsMode === 'warm') return (i % 3 === 1) ? mixHex6('#fff4e0', S.color1 || '#f2b24a', 0.28) : '#fff4e0';
  if(S.useGrad) return mixHex6(S.color1 || '#f2b24a', S.color2 || '#fff4e0', n <= 1 ? 0 : i / (n - 1));
  return S.color1 || '#f2b24a';
}
function bulbSprite(hex){
  const key = String(hex || '#f2b24a').toLowerCase();
  if(bulbSprites[key]) return bulbSprites[key];
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const rgb = hexRGB(key.length === 7 ? key : '#f2b24a');
  const r = rgb[0], g = rgb[1], b = rgb[2];
  const gr = x.createRadialGradient(32, 34, 0, 32, 34, 32);
  gr.addColorStop(0, 'rgba(255,255,255,0.96)');
  gr.addColorStop(0.1, 'rgba(' + r + ',' + g + ',' + b + ',0.95)');
  gr.addColorStop(0.28, 'rgba(' + r + ',' + g + ',' + b + ',0.5)');
  gr.addColorStop(0.62, 'rgba(' + r + ',' + g + ',' + b + ',0.1)');
  gr.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)');
  x.fillStyle = gr;
  x.beginPath(); x.arc(32, 34, 30, 0, Math.PI * 2); x.fill();
  x.fillStyle = 'rgba(28,20,14,0.92)';
  x.fillRect(28, 5, 8, 7);
  bulbSprites[key] = c;
  return c;
}
function stringLightGeom(){
  const g = stageGeom();
  const n = Math.max(8, Math.min(40, Math.round(S.bars || 24)));
  const sagWant = (34 + 46 * (S.size || 1)) * U;
  const sag = Math.max(10 * U, Math.min(sagWant, Math.max(12 * U, H - g.cy - 12 * U)));
  const pts = [];
  for(let i = 0; i < n; i++){
    const u = n === 1 ? 0.5 : i / (n - 1);
    pts.push({ x: g.x0 + g.w * u, y: g.cy + sag * 4 * u * (1 - u), u, i });
  }
  return { pts, n, x0: g.x0, w: g.w };
}
function drawStringLights(d, dt){
  lightsT += dt;
  const G = stringLightGeom();
  const bands = computeBands(d, G.n);
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath();
  G.pts.forEach((p, i) => { if(i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); });
  ctx.strokeStyle = 'rgba(48,36,26,0.9)';
  ctx.lineWidth = Math.max(1, 1.5 * U);
  ctx.stroke();
  const glowK = 0.85 + Math.min(1.4, (S.glow || 0) / 36) * 0.35;
  G.pts.forEach((p, i) => {
    const amp = Math.min(1, bands[i] || 0);
    const fl = 0.9 + 0.1 * Math.pow(0.5 + 0.5 * Math.sin(lightsT * 4.2 + i * 1.63), 2);
    const level = (0.3 + 0.7 * amp) * fl;
    const rad = (8 + 11 * (S.size || 1)) * U * (0.7 + 0.55 * level) * glowK;
    ctx.globalAlpha = 0.5 + 0.5 * level;
    const sp = bulbSprite(lightColor(i, G.n));
    ctx.drawImage(sp, p.x - rad, p.y - rad, rad * 2, rad * 2);
  });
  ctx.restore();
}
function guitarStringGeom(){
  const g = stageGeom();
  const spread = (20 + 32 * (S.size || 1)) * U;
  const yTop = g.cy - spread * 2.5;
  const strings = [];
  for(let i = 0; i < 6; i++){
    strings.push({
      y: yTop + i * spread,
      thick: (6.2 - i * 0.82) * (0.42 + 0.58 * Math.max(0.25, (S.thick || 4) / 8)) * U,
      i
    });
  }
  return { strings, x0: g.x0, w: g.w, slope: g.w * 0.018 };
}
function drawGuitarStrings(d, dt){
  lightsT += dt;
  const G = guitarStringGeom();
  const bands = computeBands(d, 6);
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  G.strings.forEach((s, i) => {
    const energy = Math.min(1.1, bands[i] || 0);
    const amp = (4 + 24 * (S.size || 1)) * U * energy * (1.08 - i * 0.07);
    const phase = lightsT * (1.45 + i * 0.22) * Math.PI * 2;
    const col = S.useGrad ? mixHex(S.color1, S.color2, i / 5) : S.color1;
    const steps = 52;
    ctx.beginPath();
    for(let k = 0; k <= steps; k++){
      const u = k / steps;
      const x = G.x0 + G.w * u;
      const pin = Math.sin(Math.PI * u);
      const wave = Math.sin(Math.PI * u) * Math.sin(phase) + 0.32 * Math.sin(2 * Math.PI * u) * Math.sin(phase * 1.97 + i * 0.5);
      const y = s.y + (u - 0.5) * G.slope + pin * amp * wave;
      if(k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    const halo = s.thick * (1.5 + (S.glow || 0) / 30);
    ctx.globalAlpha = 0.26;
    ctx.strokeStyle = col;
    ctx.lineWidth = halo;
    ctx.stroke();
    ctx.globalAlpha = 0.92;
    ctx.lineWidth = Math.max(1, s.thick);
    ctx.stroke();
    ctx.globalAlpha = 0.72;
    ctx.strokeStyle = 'rgba(255,244,224,0.88)';
    ctx.lineWidth = Math.max(0.6, s.thick * 0.22);
    ctx.stroke();
  });
  ctx.restore();
}

/* ---------------- cover card ---------------- */
function rectsOverlap(a, b, gap){
  gap = gap || 0;
  return a && b && a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y;
}
function frameArea(){
  if(IS_SOCIAL){ const b = safeBox(); return { x: b.x, y: b.y, w: b.w, h: b.h }; }
  return { x: 0, y: 0, w: W, h: H };
}
function cornerRect(area, w, h, m, pos){
  const x = (pos === 'tl' || pos === 'bl') ? area.x + m : area.x + area.w - m - w;
  const y = (pos === 'tl' || pos === 'tr') ? area.y + m : area.y + area.h - m - h;
  return {
    x: Math.max(area.x, Math.min(area.x + area.w - w, x)),
    y: Math.max(area.y, Math.min(area.y + area.h - h, y)),
    w, h
  };
}
function pushFree(r, blocks, area){
  const cur = { x: r.x, y: r.y, w: r.w, h: r.h };
  for(let n = 0; n < 16; n++){
    const hit = blocks.find(b => rectsOverlap(cur, b, 6 * U));
    if(!hit) return cur;
    const ox = Math.min(cur.x + cur.w, hit.x + hit.w) - Math.max(cur.x, hit.x);
    const oy = Math.min(cur.y + cur.h, hit.y + hit.h) - Math.max(cur.y, hit.y);
    if(ox <= oy){
      const dir = (cur.x + cur.w / 2) >= (hit.x + hit.w / 2) ? 1 : -1;
      cur.x += dir * (ox + 8 * U);
    } else {
      const dir = (cur.y + cur.h / 2) >= (hit.y + hit.h / 2) ? 1 : -1;
      cur.y += dir * (oy + 8 * U);
    }
    cur.x = Math.max(area.x, Math.min(area.x + area.w - cur.w, cur.x));
    cur.y = Math.max(area.y, Math.min(area.y + area.h - cur.h, cur.y));
  }
  return null;
}
function overlayOn(kind){
  const rt = (typeof clipRelT === 'function') ? clipRelT() : null;
  if(!rt) return true;
  if(kind === 'hook') return rt.t >= -0.02 && rt.t <= (S.hookDur || 0) + 0.05;
  return rt.t >= rt.len - (S.ctaDur || 0) - 0.05;
}
function hookBlock(){
  if(!IS_SOCIAL || !S.hookOn || !S.hookText || !String(S.hookText).trim()) return null;
  if(!overlayOn('hook')) return null;
  const box = safeBox();
  ctx.save();
  let fs = S.hookSize * U;
  const maxW = box.w * 0.86;
  let lines, lh, w = 0;
  for(let i = 0; i < 24; i++){
    ctx.font = '800 ' + fs + 'px ' + S.font;
    lines = wrapText(String(S.hookText).trim(), maxW);
    lh = fs * 1.12;
    w = Math.max.apply(null, lines.map(l => ctx.measureText(l).width));
    if((w <= maxW && lines.length * lh <= box.h * 0.45) || fs < 8 * U) break;
    fs *= 0.94;
  }
  ctx.restore();
  w = Math.min(maxW, w);
  const h = Math.max(lh || fs, lines.length * (lh || fs));
  let cy = H * S.hookY / 100;
  cy = Math.max(box.y + h / 2 + 8 * U, Math.min(box.y2 - h / 2 - 8 * U, cy));
  return { x: box.cx - w / 2, y: cy - h / 2, w, h };
}
function ctaBlock(){
  if(!IS_SOCIAL || !S.ctaOn || !S.ctaText || !String(S.ctaText).trim()) return null;
  if(!overlayOn('cta')) return null;
  const box = safeBox();
  const text = String(S.ctaText).trim();
  ctx.save();
  let fs = S.ctaSize * U;
  const maxW = box.w * 0.84;
  ctx.font = '800 ' + fs + 'px ' + S.font;
  for(let i = 0; i < 40 && fs > 8 * U && ctx.measureText(text).width + fs * 1.6 > maxW; i++){
    fs *= 0.94;
    ctx.font = '800 ' + fs + 'px ' + S.font;
  }
  const tw = ctx.measureText(text).width;
  ctx.restore();
  const w = tw + fs * 1.6, h = fs * 1.75;
  let cy = H * S.ctaY / 100;
  cy = Math.max(box.y + h / 2 + 8 * U, Math.min(box.y2 - h / 2 - 14 * U, cy));
  return { x: box.cx - w / 2, y: cy - h / 2, w, h };
}
function coverBlocks(){
  const blocks = [];
  if(typeof logoRect === 'function'){ const lr = logoRect(); if(lr) blocks.push(lr); }
  const hk = hookBlock(); if(hk) blocks.push(hk);
  const ct = ctaBlock(); if(ct) blocks.push(ct);
  return blocks;
}
function coverDims(){
  const side = Math.min(W, H) * ((S.coverSize || 22) / 100);
  const iw = coverImg.naturalWidth || coverImg.width || 1;
  const ih = coverImg.naturalHeight || coverImg.height || 1;
  const ar = ih / iw;
  let w = side, h = side * ar;
  const maxH = side * 1.35;
  if(h > maxH){ h = maxH; w = h / ar; }
  return { w: Math.max(16, w), h: Math.max(16, h) };
}
function coverRect(){
  if(!coverImg || !S.coverOn || S.coverOpacity <= 0) return null;
  const dim = coverDims();
  const area = frameArea();
  const m = ((S.coverMargin || 0) / 100) * Math.min(W, H);
  const blocks = coverBlocks();
  const order = [S.coverPos || 'tr'];
  ['tr','tl','br','bl'].forEach(p => { if(order.indexOf(p) < 0) order.push(p); });
  for(const scale of [1, 0.82, 0.66]){
    const w = dim.w * scale, h = dim.h * scale;
    if(w > area.w - 4 || h > area.h - 4) continue;
    for(const pos of order){
      const freed = pushFree(cornerRect(area, w, h, m, pos), blocks, area);
      if(freed && !blocks.some(b => rectsOverlap(freed, b, 2))) return freed;
    }
  }
  const w = Math.min(dim.w, area.w - 4), h = Math.min(dim.h, area.h - 4);
  return cornerRect(area, Math.max(16, w), Math.max(16, h), m, S.coverPos || 'tr');
}
function roundRect(x, y, w, h, r){
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function drawCoverCard(){
  const r = coverRect(); if(!r) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, S.coverOpacity / 100));
  const rad = Math.max(4, 8 * U);
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 16 * U;
  ctx.shadowOffsetY = 4 * U;
  roundRect(r.x, r.y, r.w, r.h, rad);
  ctx.fillStyle = '#1c140c';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  const pad = Math.max(3 * U, Math.min(r.w, r.h) * 0.045);
  ctx.save();
  roundRect(r.x + pad, r.y + pad, r.w - pad * 2, r.h - pad * 2, Math.max(2, rad - 2));
  ctx.clip();
  const iw = coverImg.naturalWidth || coverImg.width, ih = coverImg.naturalHeight || coverImg.height;
  const dw = r.w - pad * 2, dh = r.h - pad * 2;
  const s = Math.max(dw / iw, dh / ih);
  const sw = iw * s, sh = ih * s;
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(coverImg, r.x + pad + (dw - sw) / 2, r.y + pad + (dh - sh) / 2, sw, sh);
  ctx.restore();
  roundRect(r.x, r.y, r.w, r.h, rad);
  ctx.lineWidth = Math.max(1.25, 2 * U);
  ctx.strokeStyle = S.color1 || '#f2b24a';
  ctx.stroke();
  ctx.restore();
}

/* ---------------- lyric captions ---------------- */
function wrapText(text, maxW){
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  words.forEach(w => {
    const t = cur ? cur + ' ' + w : w;
    if(cur && ctx.measureText(t).width > maxW){ lines.push(cur); cur = w; }
    else cur = t;
  });
  if(cur) lines.push(cur);
  return lines.length ? lines : [''];
}
function parseLyrics(src){
  const lines = [];
  let offset = 0;
  String(src || '').split(/\r?\n/).forEach(raw => {
    const line = raw.trim();
    if(!line) return;
    const off = line.match(/^\[offset:\s*([+-]?\d+)\s*\]$/i);
    if(off){ offset = (+off[1]) / 1000; return; }
    if(/^\[(ar|ti|al|by|length|re|ve|tool|au|la):/i.test(line)) return;
    const stamps = [];
    const re = /\[(\d{1,3}):(\d{1,2}(?:\.\d+)?)\]/g;
    let m, last = 0;
    while((m = re.exec(line))){ stamps.push((+m[1]) * 60 + parseFloat(m[2])); last = re.lastIndex; }
    const text = line.slice(last).trim();
    if(stamps.length){
      if(!text) return;
      stamps.forEach(t => lines.push({ t: Math.round((t + offset) * 100) / 100, text }));
    } else lines.push({ t: null, text: line });
  });
  return { lines, offset };
}
function formatTs(t){
  t = Math.max(0, +t || 0);
  let m = Math.floor(t / 60);
  let s = t - m * 60;
  let whole = Math.floor(s + 1e-6);
  let frac = Math.round((s - whole) * 100);
  if(frac >= 100){ frac -= 100; whole += 1; }
  if(whole >= 60){ whole -= 60; m += 1; }
  return String(m).padStart(2, '0') + ':' + String(whole).padStart(2, '0') + '.' + String(frac).padStart(2, '0');
}
function formatLyrics(lines){
  return lines.map(l => (l.t == null || !isFinite(l.t)) ? l.text : '[' + formatTs(l.t) + '] ' + l.text).join('\n');
}
function songTime(){
  // One clock for preview, export, and stamping. forceClipT is clip-relative
  // (used to freeze a frame); audio.currentTime is the song position.
  if(typeof forceClipT !== 'undefined' && forceClipT != null && typeof clipBounds === 'function') return clipBounds().start + forceClipT;
  if(hasAudio && isFinite(audio.currentTime)) return audio.currentTime;
  return 0;
}
function captionClock(){ return songTime(); }
function clipOrigin(){
  if(typeof clipBounds === 'function') return clipBounds().start || 0;
  return 0;
}
function currentLyricLines(){
  const src = $('lyricsBox') ? $('lyricsBox').value : (S.lyricsText || '');
  if(src !== lyricSrc){ lyricSrc = src; lyricLines = parseLyrics(src).lines; }
  return lyricLines;
}
function activeCaption(){
  if(!S.lyricsOn) return null;
  const timed = currentLyricLines().filter(l => l.t != null && isFinite(l.t) && l.text);
  const time = captionClock();
  if(!timed.length) return { text: '', alpha: 0, time };
  let i = -1;
  for(let k = 0; k < timed.length; k++) if(timed[k].t <= time + 0.03) i = k;
  if(i < 0) return { text: '', alpha: 0, time };
  const cur = timed[i];
  const nextT = timed[i + 1] ? timed[i + 1].t : cur.t + Math.max(2.4, (+S.lyricsFade || 0.35) + 1.4);
  const fade = Math.max(0, +S.lyricsFade || 0);
  let a = 1;
  if(fade >= 0.02){
    const inn = time - cur.t;
    if(inn < fade) a = Math.max(0, inn / fade);
    const out = nextT - time;
    if(out < fade) a = Math.min(a, Math.max(0, out / fade));
  }
  return { text: cur.text, alpha: Math.max(0, Math.min(1, a)), time };
}
function captionArea(){
  if(IS_SOCIAL){ const b = safeBox(); return { x: b.x, y: b.y, w: b.w, h: b.h, cx: b.cx, y2: b.y2 }; }
  const m = 0.04;
  return { x: W * m, y: H * m, w: W * (1 - 2 * m), h: H * (1 - 2 * m), cx: W / 2, y2: H * (1 - m) };
}
function drawCaptions(){
  const cap = activeCaption();
  if(!cap || !cap.text || cap.alpha < 0.02) return;
  const area = captionArea();
  ctx.save();
  const font = S.lyricsFont || S.font;
  let fs = (S.lyricsSize || 42) * U;
  const maxW = area.w * 0.92;
  let lines, lh;
  for(let i = 0; i < 36; i++){
    ctx.font = '600 ' + fs + 'px ' + font;
    lines = wrapText(cap.text, maxW);
    lh = fs * 1.28;
    const widest = Math.max.apply(null, lines.map(l => ctx.measureText(l).width));
    if((widest <= maxW + 0.5 && lines.length * lh <= area.h * 0.34) || fs <= 12 * U) break;
    fs *= 0.92;
  }
  ctx.font = '600 ' + fs + 'px ' + font;
  const tw = Math.max.apply(null, lines.map(l => ctx.measureText(l).width));
  const th = lines.length * lh;
  const padX = fs * 0.55, padY = fs * 0.34;
  let cy = H * (S.lyricsY || 76) / 100;
  cy = Math.max(area.y + th / 2 + padY, Math.min(area.y2 - th / 2 - padY, cy));
  let rect = { x: area.cx - tw / 2 - padX, y: cy - th / 2 - padY, w: tw + padX * 2, h: th + padY * 2 };
  const blocks = [];
  if(typeof logoRect === 'function'){ const lr = logoRect(); if(lr) blocks.push(lr); }
  const cr = coverRect(); if(cr) blocks.push(cr);
  blocks.forEach(b => {
    if(!rectsOverlap(rect, b, 4 * U)) return;
    const opts = [b.y - 8 * U - rect.h / 2, b.y + b.h + 8 * U + rect.h / 2]
      .filter(y => y - rect.h / 2 >= area.y - 1 && y + rect.h / 2 <= area.y2 + 1);
    if(!opts.length) return;
    opts.sort((a, c) => Math.abs(a - cy) - Math.abs(c - cy));
    cy = opts[0];
    rect = { x: area.cx - tw / 2 - padX, y: cy - th / 2 - padY, w: tw + padX * 2, h: th + padY * 2 };
  });
  if(rect.y < area.y) { cy += area.y - rect.y; rect.y = area.y; }
  if(rect.y + rect.h > area.y2){ cy -= (rect.y + rect.h - area.y2); rect.y = area.y2 - rect.h; }
  ctx.restore();
  // Paint the caption into its own bitmap, then blit it. A plain image copy
  // is what the export recorder reliably keeps; shadowBlur on the live canvas is not.
  const pw = Math.max(2, Math.ceil(rect.w));
  const ph = Math.max(2, Math.ceil(rect.h));
  if(!capLayer) capLayer = document.createElement('canvas');
  if(capLayer.width !== pw || capLayer.height !== ph){ capLayer.width = pw; capLayer.height = ph; }
  const lx = capLayer.getContext('2d');
  lx.setTransform(1,0,0,1,0,0);
  lx.clearRect(0, 0, pw, ph);
  lx.globalAlpha = 1;
  if(S.lyricsBackdrop !== 'shadow'){
    lx.fillStyle = 'rgba(16,10,6,0.72)';
    lx.beginPath();
    const rad = Math.min(ph / 2, 14 * U);
    lx.moveTo(rad, 0); lx.arcTo(pw, 0, pw, ph, rad); lx.arcTo(pw, ph, 0, ph, rad); lx.arcTo(0, ph, 0, 0, rad); lx.arcTo(0, 0, pw, 0, rad); lx.closePath();
    lx.fill();
  }
  lx.font = '600 ' + fs + 'px ' + font;
  lx.textAlign = 'center'; lx.textBaseline = 'middle';
  lx.lineJoin = 'round';
  const y0 = (cy - rect.y);
  lines.forEach((l, i) => {
    const yy = y0 + (i - (lines.length - 1) / 2) * lh;
    lx.lineWidth = Math.max(3, fs * 0.14);
    lx.strokeStyle = 'rgba(0,0,0,0.88)';
    lx.strokeText(l, pw / 2, yy);
    lx.fillStyle = S.lyricsColor || '#fff4e0';
    lx.fillText(l, pw / 2, yy);
  });
  ctx.save();
  ctx.globalAlpha = cap.alpha;
  ctx.drawImage(capLayer, rect.x, rect.y, pw, ph);
  ctx.restore();
}
function lyricSourceLines(){
  return parseLyrics($('lyricsBox') ? $('lyricsBox').value : '').lines;
}
function writeLines(lines, keepIndex){
  writingLyrics = true;
  lyricSrc = '';
  const text = formatLyrics(lines);
  $('lyricsBox').value = text;
  lyricFirst = lines[0] ? lines[0].text : '';
  lyricLineCount = lines.length;
  $('lyricsBox').dispatchEvent(new Event('input', { bubbles: true }));
  writingLyrics = false;
  if(!keepIndex){ /* index managed by the caller */ }
  updateLyricUI();
}
function pushUndo(){
  if(!$('lyricsBox')) return;
  stampUndo.push({ text: $('lyricsBox').value, index: tapIndex });
  if(stampUndo.length > 40) stampUndo.shift();
}
function restartStamp(){
  tapIndex = 0;
  updateLyricUI();
}
function updateLyricUI(){
  const lines = lyricSourceLines();
  if(tapIndex < 0) tapIndex = 0;
  if(lines.length && tapIndex > lines.length) tapIndex = lines.length;
  const nextEl = $('lyricNext');
  if(nextEl){
    if(!lines.length) nextEl.innerHTML = 'Next line to stamp: paste lyrics, then play from the clip start.';
    else if(tapIndex >= lines.length) nextEl.innerHTML = 'Next line to stamp: <b>all ' + lines.length + ' lines are stamped.</b> Restart to begin again at line 1.';
    else nextEl.innerHTML = 'Next line to stamp: <b>line ' + (tapIndex + 1) + '</b> — ' + (lines[tapIndex].text || '').replace(/[<>&]/g, '');
  }
  const box = $('lyricLines');
  if(box){
    box.innerHTML = '';
    lines.forEach((l, i) => {
      const row = document.createElement('div');
      row.className = 'lyricrow' + (i === tapIndex ? ' on' : '');
      row.dataset.i = String(i);
      const pick = document.createElement('button');
      pick.type = 'button'; pick.className = 'lyricpick';
      const tm = document.createElement('span'); tm.className = 'tm'; tm.textContent = l.t == null ? '—:—' : formatTs(l.t);
      pick.appendChild(tm);
      pick.appendChild(document.createTextNode(l.text || ''));
      row.appendChild(pick);
      [-0.1, 0.1].forEach(d => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'mini nudge'; b.dataset.nudge = String(d); b.dataset.i = String(i);
        b.textContent = (d < 0 ? '−' : '+') + '0.1';
        b.disabled = l.t == null;
        b.title = 'Nudge this line ' + (d < 0 ? 'earlier' : 'later') + ' by 0.1 seconds';
        row.appendChild(b);
      });
      box.appendChild(row);
    });
  }
  const warn = $('lyricWarn');
  if(warn){
    const notes = [];
    let prev = null, messy = false;
    lines.forEach(l => {
      if(l.t == null) return;
      if(prev != null && l.t + 0.001 < prev) messy = true;
      prev = l.t;
    });
    if(messy) notes.push('These times are out of order. Sort by time, or Re-stamp and tap them from the top.');
    if(typeof clipBounds === 'function' && hasAudio){
      const b = clipBounds();
      const timed = lines.filter(l => l.t != null && isFinite(l.t));
      if(timed.length && timed.every(l => l.t < b.start - 0.05 || l.t >= b.end - 0.02)){
        notes.push('Your lyric times are before or after this clip (' + formatTs(b.start) + '–' + formatTs(b.end) + ').');
      }
    }
    warn.textContent = notes.join(' ');
  }
  const note = $('lyricsTapNote');
  if(note && !lines.length) note.textContent = 'One line per row. A line can start with [mm:ss.xx]. You can also import a .lrc file.';
}
function undoStamp(){
  const prev = stampUndo.pop();
  if(!prev || !$('lyricsBox')) return;
  tapIndex = prev.index;
  writingLyrics = true;
  lyricSrc = '';
  $('lyricsBox').value = prev.text;
  $('lyricsBox').dispatchEvent(new Event('input', { bubbles: true }));
  writingLyrics = false;
  updateLyricUI();
}
function nudgeLine(i, delta){
  const lines = lyricSourceLines();
  const line = lines[i];
  if(!line || line.t == null) return;
  pushUndo();
  line.t = Math.max(0, Math.round((line.t + delta) * 100) / 100);
  writeLines(lines);
}
function shiftAll(delta){
  const lines = lyricSourceLines();
  if(!lines.some(l => l.t != null)) return;
  pushUndo();
  lines.forEach(l => { if(l.t != null) l.t = Math.max(0, Math.round((l.t + delta) * 100) / 100); });
  writeLines(lines);
}
function sortLinesByTime(){
  const lines = lyricSourceLines();
  pushUndo();
  const timed = lines.filter(l => l.t != null).sort((a, b) => a.t - b.t);
  const open = lines.filter(l => l.t == null);
  tapIndex = 0;
  writeLines(timed.concat(open));
}
function clearStamps(){
  const lines = lyricSourceLines();
  pushUndo();
  lines.forEach(l => { l.t = null; });
  tapIndex = 0;
  writeLines(lines);
}
function stampNextLine(){
  const lines = lyricSourceLines();
  if(!lines.length){ if($('lyricsBox')) $('lyricsBox').focus(); return; }
  if(tapIndex >= lines.length) tapIndex = 0;
  if(tapIndex < 0) tapIndex = 0;
  pushUndo();
  const t = Math.round(songTime() * 100) / 100;
  lines[tapIndex].t = Math.max(0, t);
  tapIndex++;
  writeLines(lines);
}
function drawV3Layers(){
  drawCoverCard();
  drawCaptions();
  if(typeof exporting !== 'undefined' && exporting && captureTrack){
    try{ captureTrack.requestFrame(); }catch(e){}
  }
}

function initV3(){
  const add = $('slideAdd');
  if(add) add.addEventListener('change', e => {
    if(e.target.files && e.target.files.length) loadBackgroundFiles(e.target.files, false);
    e.target.value = '';
  });
  const list = $('slideList');
  if(list) list.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if(!btn || btn.dataset.i == null) return;
    const i = +btn.dataset.i;
    if(btn.dataset.act === 'up') moveSlide(i, -1);
    else if(btn.dataset.act === 'down') moveSlide(i, 1);
    else if(btn.dataset.act === 'x') removeSlide(i);
  });
  const cover = $('coverFile');
  if(cover) cover.addEventListener('change', e => {
    const f = e.target.files && e.target.files[0]; if(!f) return;
    if(coverUrl) URL.revokeObjectURL(coverUrl);
    coverUrl = URL.createObjectURL(f);
    const im = new Image();
    im.onload = () => {
      coverImg = im;
      $('coverName').textContent = f.name;
      $('coverOn').checked = true;
      $('coverOn').dispatchEvent(new Event('change', { bubbles: true }));
    };
    im.onerror = () => setStatus('Could not read that cover image.');
    im.src = coverUrl;
  });
  const clear = $('coverClear');
  if(clear) clear.addEventListener('click', () => {
    if(coverUrl) URL.revokeObjectURL(coverUrl);
    coverUrl = null; coverImg = null;
    if($('coverFile')) $('coverFile').value = '';
    $('coverName').textContent = 'Choose cover image…';
    $('coverOn').checked = false;
    $('coverOn').dispatchEvent(new Event('change', { bubbles: true }));
  });
  const lrc = $('lyricsFile');
  if(lrc) lrc.addEventListener('change', e => {
    const f = e.target.files && e.target.files[0]; if(!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseLyrics(String(reader.result || ''));
      $('lyricsBox').value = parsed.lines.length ? formatLyrics(parsed.lines) : String(reader.result || '');
      lyricSrc = '';
      tapIndex = 0;
      lyricFirst = parsed.lines[0] ? parsed.lines[0].text : '';
      lyricLineCount = parsed.lines.length;
      $('lyricsFileName').textContent = f.name;
      $('lyricsOn').checked = true;
      writingLyrics = true;
      $('lyricsBox').dispatchEvent(new Event('input', { bubbles: true }));
      writingLyrics = false;
      $('lyricsOn').dispatchEvent(new Event('change', { bubbles: true }));
      updateLyricUI();
    };
    reader.onerror = () => setStatus('Could not read that lyrics file.');
    reader.readAsText(f);
  });
  if($('lyricsTap')) $('lyricsTap').addEventListener('click', stampNextLine);
  if($('lyricsRestart')) $('lyricsRestart').addEventListener('click', restartStamp);
  if($('lyricsUndo')) $('lyricsUndo').addEventListener('click', undoStamp);
  if($('lyricsSort')) $('lyricsSort').addEventListener('click', sortLinesByTime);
  if($('lyricsRestamp')) $('lyricsRestamp').addEventListener('click', clearStamps);
  if($('lyricsShiftApply')) $('lyricsShiftApply').addEventListener('click', () => {
    const d = parseFloat($('lyricsShift').value);
    if(!isFinite(d) || Math.abs(d) < 0.001) return;
    shiftAll(d);
    $('lyricsShift').value = '0';
  });
  if($('lyricsNudgeAllM')) $('lyricsNudgeAllM').addEventListener('click', () => shiftAll(-0.1));
  if($('lyricsNudgeAllP')) $('lyricsNudgeAllP').addEventListener('click', () => shiftAll(0.1));
  const lineBox = $('lyricLines');
  if(lineBox) lineBox.addEventListener('click', e => {
    const nudge = e.target.closest('[data-nudge]');
    if(nudge){ nudgeLine(+nudge.dataset.i, parseFloat(nudge.dataset.nudge)); return; }
    const row = e.target.closest('.lyricrow');
    if(!row || row.dataset.i == null) return;
    tapIndex = +row.dataset.i;
    updateLyricUI();
  });
  if($('lyricsBox')){
    $('lyricsBox').addEventListener('paste', () => { stampResetOnInput = true; });
    $('lyricsBox').addEventListener('input', () => {
      lyricSrc = '';
      if(!writingLyrics){
        const lines = lyricSourceLines();
        const first = lines[0] ? lines[0].text : '';
        if(stampResetOnInput || lines.length !== lyricLineCount || first !== lyricFirst) tapIndex = 0;
        if(stampResetOnInput){
          $('lyricsOn').checked = true;
          $('lyricsOn').dispatchEvent(new Event('change', { bubbles: true }));
        }
        lyricLineCount = lines.length;
        lyricFirst = first;
        stampResetOnInput = false;
      }
      updateLyricUI();
    });
  }
  ['clipStart','clipStartNum','customLen'].forEach(id => { const el = $(id); if(el) el.addEventListener('input', updateLyricUI); });
  audio.addEventListener('play', () => {
    if(!hasAudio) return;
    if(Math.abs((audio.currentTime || 0) - clipOrigin()) < 0.35) restartStamp();
  });
  function typingTarget(e){
    const nodes = [e.target, document.activeElement];
    return nodes.some(n => n && (n.isContentEditable || /INPUT|SELECT|TEXTAREA/.test(n.tagName || '')));
  }
  document.addEventListener('keydown', e => {
    if(e.repeat) return;
    if((e.code === 'KeyZ' && (e.metaKey || e.ctrlKey) && !e.altKey) || e.code === 'KeyU'){
      if(typingTarget(e)) return;
      if(e.code === 'KeyU' && (e.metaKey || e.ctrlKey || e.altKey)) return;
      e.preventDefault();
      undoStamp();
      return;
    }
    if(e.code !== 'KeyT' || e.metaKey || e.ctrlKey || e.altKey) return;
    if(!S.lyricsTapOn) return;
    if(typingTarget(e)) return;
    e.preventDefault();
    stampNextLine();
  });
  renderSlideList();
  updateLyricUI();
}

Object.assign(EXT, {
  loadBackgroundFiles,
  backgroundCount: () => (slides.length >= 2 ? slides.length : (img ? 1 : 0)),
  slideNames: () => (slides.length >= 2 ? slides.map(s => s.name) : (img ? [$('imgName').textContent] : [])),
  slidesActive,
  setSlideHold: (t, dur) => { slideHold = t; if(dur != null) slideHoldDur = dur; },
  clearSlideHold: () => { slideHold = null; },
  slideTimeline,
  advanceBeat,
  parseLyrics,
  formatLyrics,
  stampNextLine,
  restartStamp,
  undoStamp,
  songTime,
  activeCaption,
  captionClock,
  coverRect,
  stringLightGeom,
  guitarStringGeom,
  coverLoaded: () => !!coverImg,
  logoBounds: () => (typeof logoRect === 'function' ? logoRect() : null),
  hookBounds: () => hookBlock(),
  ctaBounds: () => ctaBlock(),
  tapAt: () => tapIndex
});
