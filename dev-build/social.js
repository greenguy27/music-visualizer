/* ======================================================================
   v2 additions for the Social Maker only:
   best-part finder, waveform strip + markers, batch export, hook text, end card
   ====================================================================== */
let audioFileRef = null, analysis = null, bestPicks = [], forceClipT = null, lastStripKey = '';
const batch = { active:false, cancel:false, i:0, n:0, files:[] };
let exportWaiter = null;
const fmtTimeT = t => { t = Math.max(0, t || 0); const m = Math.floor(t/60), s = t - m*60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); };
function startTag(s){ const m = Math.floor(s/60), sec = Math.round((s - m*60)*10)/10; return m + 'm' + (sec < 10 ? '0' : '') + sec + 's'; }

/* ---------------- hook line + end card ---------------- */
function clipRelT(){
  if(forceClipT != null) return { t: forceClipT, len: clipBounds().len };
  if(exporting || previewingClip){ const b = clipBounds(); return { t: audio.currentTime - b.start, len: b.len }; }
  return null;
}
function wrapLines(text, maxW){
  const words = text.split(/\s+/).filter(Boolean), lines = []; let cur = '';
  words.forEach(w => { const t = cur ? cur + ' ' + w : w; if(cur && ctx.measureText(t).width > maxW){ lines.push(cur); cur = w; } else cur = t; });
  if(cur) lines.push(cur); return lines.length ? lines : [''];
}
function backOut(p){ const c1 = 1.70158, c3 = c1 + 1, q = p - 1; return 1 + c3*q*q*q + c1*q*q; }
function drawHook(rt){
  if(!S.hookOn || !S.hookText.trim()) return;
  let t = 0.9, dur = S.hookDur;
  if(rt){ t = rt.t; if(t < 0 || t > dur) return; }
  const box = safeBox(), maxW = box.w*0.86;
  ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  let fs = S.hookSize*U, lines, lh;
  for(let i=0;i<80;i++){
    ctx.font = '800 ' + fs + 'px ' + S.font; lines = wrapLines(S.hookText.trim(), maxW);
    const widest = Math.max.apply(null, lines.map(l => ctx.measureText(l).width)); lh = fs*1.12;
    if((widest <= maxW && lines.length*lh <= box.h*0.45) || fs < 8*U) break; fs *= 0.94;
  }
  const bh = lines.length*lh, pad = 10*U;
  const cx = box.cx; let cy = Math.max(box.y + bh/2 + pad, Math.min(box.y2 - bh/2 - pad, H*S.hookY/100));
  cy = avoidLogo(cx, cy, Math.max.apply(null, lines.map(l => ctx.measureText(l).width)), bh, box);
  const p = Math.min(1, t/0.34), sc = 0.55 + 0.45*backOut(p);
  let alpha = Math.min(1, t/0.1), scale = sc;
  if(rt && t > dur - 0.25){ const k = Math.max(0, (dur - t)/0.25); alpha *= k; scale *= 1 + (1 - k)*0.04; }
  ctx.translate(cx, cy); ctx.scale(scale, scale); ctx.globalAlpha = Math.max(0, alpha); ctx.lineJoin = 'round';
  const drawLines = (dx, color, blur) => {
    ctx.fillStyle = color; ctx.shadowColor = blur ? S.color1 : 'transparent'; ctx.shadowBlur = blur;
    lines.forEach((l, i) => ctx.fillText(l, dx, (i - (lines.length-1)/2)*lh));
  };
  if(t < 0.34){ const off = (1 - t/0.34)*16*U; ctx.globalAlpha = Math.max(0, alpha)*0.8; drawLines(-off, S.color2, 0); drawLines(off, S.color1, 0); ctx.globalAlpha = Math.max(0, alpha); }
  ctx.lineWidth = Math.max(2, fs*0.08); ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.shadowBlur = 0;
  lines.forEach((l, i) => ctx.strokeText(l, 0, (i - (lines.length-1)/2)*lh));
  drawLines(0, S.hookColor, 22*U);
  ctx.restore();
}
function drawCta(rt){
  if(!S.ctaOn || !S.ctaText.trim()) return;
  let t = 1; const dur = S.ctaDur;
  if(rt){ t = rt.t - (rt.len - dur); if(t < 0) return; }
  const box = safeBox(); ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  let fs = S.ctaSize*U; const maxW = box.w*0.84;
  ctx.font = '800 ' + fs + 'px ' + S.font; const text = S.ctaText.trim();
  for(let i=0;i<80 && fs > 8*U && ctx.measureText(text).width + fs*1.6 > maxW; i++){ fs *= 0.94; ctx.font = '800 ' + fs + 'px ' + S.font; }
  const tw = ctx.measureText(text).width, pw = tw + fs*1.6, ph = fs*1.75;
  const cx = box.cx; let cy = Math.max(box.y + ph/2 + 8*U, Math.min(box.y2 - ph/2 - 14*U, H*S.ctaY/100));
  cy = avoidLogo(cx, cy, pw, ph, box);
  const p = Math.min(1, t/0.4), scale = 0.8 + 0.2*backOut(p), alpha = Math.min(1, t/0.18);
  ctx.translate(cx, cy); ctx.scale(scale, scale); ctx.globalAlpha = alpha;
  const rr = ph/2, x0 = -pw/2, y0 = -ph/2;
  ctx.beginPath(); ctx.moveTo(x0 + rr, y0); ctx.lineTo(x0 + pw - rr, y0); ctx.arc(x0 + pw - rr, 0, rr, -Math.PI/2, Math.PI/2); ctx.lineTo(x0 + rr, y0 + ph); ctx.arc(x0 + rr, 0, rr, Math.PI/2, Math.PI*1.5); ctx.closePath();
  ctx.fillStyle = 'rgba(0,0,0,0.62)'; ctx.fill();
  const g = ctx.createLinearGradient(x0, 0, x0 + pw, 0); g.addColorStop(0, S.color1); g.addColorStop(1, S.useGrad ? S.color2 : S.color1);
  ctx.lineWidth = Math.max(2, 3*U); ctx.strokeStyle = g; ctx.shadowColor = S.color1; ctx.shadowBlur = 14*U; ctx.stroke();
  ctx.shadowBlur = 0; ctx.fillStyle = '#ffffff'; ctx.fillText(text, 0, fs*0.04);
  ctx.restore();
}
function drawOverlays(){ const rt = clipRelT(); drawHook(rt); drawCta(rt); }

/* ---------------- best part finder ---------------- */
async function decodeMono(file){
  const buf = await file.arrayBuffer();
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if(!OAC) throw new Error('OfflineAudioContext is not available in this browser');
  const sr = 22050, octx = new OAC(1, sr, sr);
  const ab = await new Promise((res, rej) => { try{ const p = octx.decodeAudioData(buf, res, rej); if(p && p.then) p.then(res, rej); }catch(e){ rej(e); } });
  const n = ab.length, ch = ab.numberOfChannels, mono = new Float32Array(n);
  for(let c=0;c<ch;c++){ const d = ab.getChannelData(c); for(let i=0;i<n;i++) mono[i] += d[i]/ch; }
  return mono;
}
function clearAnalysis(){
  analysis = null; bestPicks = []; lastStripKey = '';
  $('bestChips').innerHTML = ''; $('strip').style.display = 'none'; $('stripMarks').innerHTML = ''; $('batchFill').disabled = true;
  $('bestNote').textContent = 'Scans the loaded song (offline, in your browser) for the strongest sections — chorus or drop — and suggests the top 3 starts.';
}
async function findBestPart(){
  if(!audioFileRef || exporting) return;
  const btn = $('findBest'); btn.disabled = true; $('bestNote').textContent = 'Analyzing the song… (this runs offline in your browser)';
  try{
    const mono = await decodeMono(audioFileRef);
    await new Promise(r => setTimeout(r, 20));
    const res = analyzePCM(mono, 22050, { clipLen: wantedLen() });
    analysis = res; bestPicks = res.picks.slice();
    renderBest();
  }catch(err){ $('bestNote').textContent = 'Could not analyze this file: ' + (err && err.message || err); }
  btn.disabled = !hasAudio;
}
function renderBest(){
  const box = $('bestChips'); box.innerHTML = '';
  if(!bestPicks.length){ $('bestNote').textContent = 'No clear sections found — try setting the start by hand.'; return; }
  bestPicks.forEach((p, i) => {
    const chip = document.createElement('span'); chip.className = 'chip'; chip.dataset.t = p.start;
    chip.title = 'Rise at ' + fmtTimeT(p.onset) + ' · strength ' + p.score + '%. Start is snapped ' + (p.onset - p.start).toFixed(1) + 's earlier.';
    const b1 = document.createElement('button'); b1.textContent = (i === 0 ? '★ ' : '') + '#' + p.rank + ' · ' + fmtTimeT(p.start);
    b1.addEventListener('click', () => { if(!exporting) setClipStart(p.start, true); });
    const b2 = document.createElement('button'); b2.className = 'plus'; b2.textContent = '＋ batch'; b2.title = 'Add this start to the batch export';
    b2.addEventListener('click', () => addToBatch(p.start));
    chip.appendChild(b1); chip.appendChild(b2); box.appendChild(chip);
  });
  $('bestNote').textContent = 'Top ' + bestPicks.length + ' sections (about ' + analysis.bpm + ' BPM). Each start sits one beat (' + analysis.beat.toFixed(2) + 's) before the rise. Click a chip to set the clip start.';
  $('batchFill').disabled = false; $('strip').style.display = 'block'; drawStrip(); renderMarks(); lastStripKey = '';
}
function drawStrip(){
  if(!analysis) return;
  const cvs = $('stripCv'), w = Math.max(100, $('strip').clientWidth || 300), h = 34; cvs.width = w; cvs.height = h;
  const g = cvs.getContext('2d'); g.clearRect(0, 0, w, h);
  const pk = analysis.peaks, P = pk.length; let mx = 1e-6; for(let i=0;i<P;i++) if(pk[i] > mx) mx = pk[i];
  g.fillStyle = 'rgba(139,143,163,0.6)';
  for(let x=0;x<w;x++){ const a = Math.floor(x/w*P), b = Math.max(a+1, Math.floor((x+1)/w*P)); let m = 0; for(let i=a;i<b&&i<P;i++) if(pk[i] > m) m = pk[i]; const hh = Math.max(1, Math.sqrt(m/mx)*h*0.9); g.fillRect(x, (h-hh)/2, 1, hh); }
  g.strokeStyle = 'rgba(34,211,238,0.9)'; g.lineWidth = 1.5; g.beginPath();
  const env = analysis.env, N = env.length;
  for(let x=0;x<w;x++){ const a = Math.floor(x/w*N), b = Math.max(a+1, Math.floor((x+1)/w*N)); let s = 0, c = 0; for(let i=a;i<b&&i<N;i++){ s += env[i]; c++; } const v = c ? s/c : 0; const y = h - 3 - Math.min(1, v)*(h-8); if(x === 0) g.moveTo(x, y); else g.lineTo(x, y); }
  g.stroke();
}
function renderMarks(){
  const box = $('stripMarks'); box.innerHTML = ''; if(!analysis) return;
  const dur = analysis.dur;
  bestPicks.forEach(p => {
    const m = document.createElement('div'); m.className = 'mark'; m.style.left = (p.start/dur*100) + '%'; m.title = '#' + p.rank + ' · ' + fmtTimeT(p.start) + ' — click to set the clip start';
    const s = document.createElement('span'); s.textContent = p.rank; m.appendChild(s);
    m.addEventListener('pointerdown', e => e.stopPropagation());
    m.addEventListener('click', e => { e.stopPropagation(); if(!exporting) setClipStart(p.start, true); });
    box.appendChild(m);
  });
  [1,2,3].forEach(i => {
    const v = parseFloat($('batchStart' + i).value);
    if($('batchOn' + i).checked && isFinite(v)){ const m = document.createElement('div'); m.className = 'bmark'; m.style.left = (v/dur*100) + '%'; const s = document.createElement('span'); s.textContent = 'B' + i; m.appendChild(s); box.appendChild(m); }
  });
}
function syncStrip(){
  // keep the highlighted clip region and chip highlight in step with the clip start (cheap; only touches the DOM when something changed)
  if(!analysis) return;
  const b = clipBounds(), key = b.start.toFixed(2) + '|' + b.len.toFixed(2) + '|' + [1,2,3].map(i => $('batchOn' + i).checked + ':' + $('batchStart' + i).value).join(',');
  if(key === lastStripKey) return; lastStripKey = key;
  const d = analysis.dur; $('stripClip').style.left = (b.start/d*100) + '%'; $('stripClip').style.width = (b.len/d*100) + '%';
  document.querySelectorAll('#bestChips .chip').forEach(c => c.classList.toggle('on', Math.abs(parseFloat(c.dataset.t) - b.start) < 0.06));
  renderMarks();
}
$('findBest').addEventListener('click', findBestPart);
$('audFile').addEventListener('change', e => { if(exporting) return; const f = e.target.files[0]; if(!f) return; audioFileRef = f; clearAnalysis(); });
audio.addEventListener('loadedmetadata', () => { $('findBest').disabled = false; $('batchBtn').disabled = false; });
audio.addEventListener('error', () => { $('findBest').disabled = true; $('batchBtn').disabled = true; });
$('strip').addEventListener('pointerdown', e => { if(!hasAudio || exporting || !analysis) return; const r = $('strip').getBoundingClientRect(); audio.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left)/r.width))*audio.duration; });
window.addEventListener('resize', () => { if(analysis) drawStrip(); });

/* ---------------- batch export ---------------- */
function addToBatch(t){
  for(let i=1;i<=3;i++){ if(!$('batchOn' + i).checked || !isFinite(parseFloat($('batchStart' + i).value))){ $('batchStart' + i).value = (+t).toFixed(1); $('batchOn' + i).checked = true; lastStripKey = ''; return; } }
  $('batchNote').textContent = 'All 3 batch slots are in use — edit one by hand.';
}
document.querySelectorAll('[data-batchuse]').forEach(b => b.addEventListener('click', () => { const i = b.dataset.batchuse; $('batchStart' + i).value = clipBounds().start.toFixed(1); $('batchOn' + i).checked = true; lastStripKey = ''; }));
$('batchFill').addEventListener('click', () => {
  for(let i=1;i<=3;i++){ const p = bestPicks[i-1]; $('batchOn' + i).checked = !!p; $('batchStart' + i).value = p ? p.start.toFixed(1) : ''; }
  lastStripKey = '';
});
['batchOn1','batchOn2','batchOn3','batchStart1','batchStart2','batchStart3'].forEach(id => $(id).addEventListener('input', () => { lastStripKey = ''; }));
function renderBatchDone(){
  const d = $('done'); d.style.display = 'block';
  d.innerHTML = '✔ Batch: ' + batch.files.length + ' of ' + batch.n + ' saved<br>' + batch.files.map(f => '<b>' + f.name + '</b> (' + (f.size/1048576).toFixed(1) + ' MB) <a href="' + f.url + '" download="' + f.name + '">save again</a>').join('<br>');
}
async function runBatch(){
  if(batch.active || exporting || !hasAudio) return;
  const slots = [1,2,3].filter(i => $('batchOn' + i).checked && isFinite(parseFloat($('batchStart' + i).value))).map(i => Math.max(0, parseFloat($('batchStart' + i).value)));
  if(slots.length < 2){ $('batchNote').textContent = 'Tick 2 or 3 clips and give each a start time (seconds).'; return; }
  batch.files.forEach(f => URL.revokeObjectURL(f.url));
  batch.active = true; batch.cancel = false; batch.n = slots.length; batch.files = [];
  const savedStart = clipStart; let ok = 0;
  $('done').style.display = 'none'; $('batchNote').textContent = 'Batch running… keep this tab open and visible.';
  for(let k=0;k<slots.length;k++){
    if(batch.cancel) break;
    batch.i = k + 1; setClipStart(slots[k], false);
    const done = new Promise(res => { exportWaiter = res; });
    await startExport();
    if(!exporting){ exportWaiter = null; break; }
    const r = await done; if(r !== 'done') break; ok++;
    await new Promise(r2 => setTimeout(r2, 400));
  }
  batch.active = false; exportWaiter = null; setClipStart(savedStart, false); updateClipUI();
  $('batchNote').textContent = ok === slots.length ? 'Batch finished: ' + ok + ' clips saved.' : 'Batch stopped after ' + ok + ' of ' + slots.length + ' clips.';
  $('progTxt').textContent = $('batchNote').textContent;
}
$('batchBtn').addEventListener('click', runBatch);
Object.defineProperties(EXT, { analysis: { get: () => analysis }, bestPicks: { get: () => bestPicks } });
Object.assign(EXT, { analyzePCM, findBestPart, runBatch, batch, drawHook, drawCta, setOverlayT: v => { forceClipT = v; }, addToBatch });
