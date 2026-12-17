// Builds visualizer.html and visualizer-social.html from the v1 backups plus the pieces in this folder.
// v2 fragments (presets, logo, Ken Burns, glitch, social tools) and v3 fragments (slideshow, cover, captions, new styles) are both applied.
// Usage: node build-v2.mjs      (run from this folder; v1 files are never modified)
import fs from 'fs';
import path from 'path';
const here = path.dirname(new URL(import.meta.url).pathname);
const root = path.join(here, '..');
const rd = f => fs.readFileSync(path.join(here, f), 'utf8');
function rep(s, old, neu, count = 1, label = old.slice(0, 50)){
  const parts = s.split(old);
  if(parts.length - 1 !== count) throw new Error('anchor "' + label + '" found ' + (parts.length - 1) + ' times, expected ' + count);
  return parts.join(neu);
}
function repRe(s, re, neu, label){
  const m = s.match(re); if(!m) throw new Error('regex anchor not found: ' + label);
  return s.replace(re, () => neu);
}
function build(kind){
  const social = kind === 'social';
  let s = fs.readFileSync(path.join(root, social ? 'visualizer-social.v1.html' : 'visualizer.v1.html'), 'utf8');
  // ---- CSS
  s = rep(s, '  @media (max-width:900px){ .app', rd('common.css') + rd('v3.css') + '  @media (max-width:900px){ .app', 1, 'media query');
  // ---- HTML
  s = rep(s, '    <div class="sec">\n      <h2>1 · Media</h2>', rd('common.html') + '    <div class="sec">\n      <h2>1 · Media</h2>', 1, 'media section');
  s = s.replace(/    <div class="sec">\n      <h2>\d · Text overlay/, m => rd('common-sections.html') + rd('v3-sections.html') + m);
  s = rep(s, '<input type="file" id="imgFile" accept="image/*">', '<input type="file" id="imgFile" accept="image/*" multiple>', 1, 'img multiple');
  s = rep(s, 'id="imgFile" accept="image/*" multiple></label>\n', 'id="imgFile" accept="image/*" multiple></label>\n' + rd('v3-slides.html'), 1, 'slideshow ui');
  s = rep(s, '<option value="particles">Particle pulse</option>', '<option value="particles">Particle pulse</option>\n        <option value="stringLights">String lights</option>\n        <option value="guitarStrings">Guitar strings</option>', 1, 'style options');
  s = rep(s, 'bars &amp; radial: symmetric layout</span></div>\n    </div>', 'bars &amp; radial: symmetric layout</span></div>\n' + rd('v3-lights.html') + '    </div>', 1, 'lights row');
  s = s.replace(/    <div class="sec">\n      <h2>\d · Export/, m => (social ? rd('social-sections.html') : '') + m);
  if(social){
    s = rep(s, 'function updateClipUI(){\n  const b = clipBounds();', 'function updateClipUI(){\n  if(typeof updateLyricUI === "function") updateLyricUI();\n  const b = clipBounds();', 1, 'lyric warn on clip change');
    s = rep(s, '      <p class="note" id="clipNote">', rd('social-clip.html') + '      <p class="note" id="clipNote">', 1, 'clipNote');
    s = rep(s, '        <div class="timeline" id="timeline"', rd('social-strip.html') + '        <div class="timeline" id="timeline"', 1, 'timeline');
  }
  // ---- JS
  s = rep(s, 'function readState(){', 'function readStateBase(){', 1, 'readState');
  s = rep(s, "case 'particles': drawParticles(d,dt); break;", "case 'particles': drawParticles(d,dt); break;\n      case 'stringLights': drawStringLights(d, dt); break;\n      case 'guitarStrings': drawGuitarStrings(d, dt); break;", 1, 'style switch');
  s = rep(s, `$('imgFile').addEventListener('change', e => {
  const f = e.target.files[0]; if(!f) return;
  if(imgUrl) URL.revokeObjectURL(imgUrl);
  imgUrl = URL.createObjectURL(f);
  const im = new Image();
  im.onload = () => { img = im; bgDirty = true; $('imgName').textContent = f.name; };
  im.onerror = () => setStatus('Could not read that image.');
  im.src = imgUrl;
});`, "$('imgFile').addEventListener('change', e => { if(e.target.files && e.target.files.length) loadBackgroundFiles(e.target.files, true); });", 1, 'image handler');
  // oversize background for Ken Burns
  const a = s.indexOf('function buildBackground(){'), b = s.indexOf('function setSize(){');
  if(a < 0 || b < a) throw new Error('buildBackground not found');
  let bb = s.slice(a, b);
  bb = bb.replace('bgCv.width = W; bgCv.height = H;', 'bgCv.width = BW; bgCv.height = BH;');
  bb = bb.replace(/\bMath\.max\(W,H\)/g, 'Math.max(BW,BH)').replace(/\bW\/2\b/g, 'BW/2').replace(/\bH\*/g, 'BH*').replace(/\(0,0,W,H\)/g, '(0,0,BW,BH)');
  bb = bb.replace(/drawCover\(([^,]+), img, W, H,/g, 'drawCover($1, img, BW, BH,');
  bb = bb.replace('cur.width=W; cur.height=H;', 'cur.width=BW; cur.height=BH;');
  bb = bb.replace('Math.min(W,cur.width*2); n.height=Math.min(H,cur.height*2)', 'Math.min(BW,cur.width*2); n.height=Math.min(BH,cur.height*2)');
  bb = bb.replace('const px = S.blur*U;', 'const px = S.blur*U*q;');
  bb = bb.replace('bgDirty = false;', 'bgDirty = false; const q = bgQ(); bgQLast = q; const BW = Math.round(W*q), BH = Math.round(H*q);');
  s = s.slice(0, a) + bb + s.slice(b);
  // common + social code block, inserted before the UI wiring section
  const block = '/* ======== v2 additions ======== */\n' + (social ? fs.readFileSync(path.join(here, 'analysis.js'), 'utf8') + '\n' : '') + rd('common.js') + '\n/* ======== v3 additions ======== */\n' + rd('v3.js') + (social ? '\n' + rd('social.js') : '') + '\n';
  s = rep(s, '/* ---------------- UI wiring ---------------- */', block + '/* ---------------- UI wiring ---------------- */', 1, 'UI wiring');
  // frame loop hooks
  s = rep(s, '  if(bgDirty) buildBackground();', '  if(bgQ() !== bgQLast) bgDirty = true;\n  if(bgDirty) buildBackground();', 1, 'bgDirty');
  s = rep(s, '  ctx.drawImage(bgCv, W*(1-sc)/2, H*(1-sc)/2, W*sc, H*sc);', '  drawBackground(sc, dt);', 1, 'bg draw');
  s = rep(s, '  drawText();\n  if(S.showProg', '  applyGlitch(dt);\n  drawText();\n' + (social ? '  drawOverlays();\n' : '') + '  if(S.showProg', 1, 'drawText');
  if(social) s = rep(s, '  drawSafeZones();\n\n  if(hasAudio){', '  drawLogo();\n  drawV3Layers();\n  drawSafeZones();\n\n  if(hasAudio){', 1, 'safe zones');
  else s = rep(s, '  // UI\n  if(hasAudio){', '  drawLogo();\n  drawV3Layers();\n  // UI\n  if(hasAudio){', 1, 'UI');
  s = rep(s, 'audio.pause(); parts.length = 0;', 'audio.pause(); parts.length = 0; resetFxClocks();', 1, 'export start');
  s = rep(s, 'const vstream = cv.captureStream(fps);', 'const vstream = cv.captureStream(fps);\n  captureTrack = vstream.getVideoTracks()[0];', 1, 'capture track');
  s = rep(s, 'setSize(); initFormats();', 'setSize(); initFormats(); initExtras();', 1, 'init');
  s = rep(s, 'window.__viz = {', 'window.__viz = { ext: EXT,', 1, '__viz');
  if(social){
    s = rep(s, "const lockIds = [", "const lockIds = ['findBest','batchFill','batchOn1','batchOn2','batchOn3','batchStart1','batchStart2','batchStart3','batchBtn',", 1, 'lockIds');
    s = rep(s, "  if(!exporting && hasAudio){\n    $('progTxt')", "  if(!exporting && !batch.active && hasAudio){\n    $('progTxt')", 1, 'progTxt idle');
    s = rep(s, "$('exportBtn').textContent = exporting ? '✕ Cancel export' :", "$('exportBtn').textContent = batch.active ? '✕ Cancel batch' : exporting ? '✕ Cancel export' :", 1, 'export label');
    s = rep(s, "'Recording… '+fmtTime(", "(batch.active ? 'Batch clip ' + batch.i + '/' + batch.n + ' · ' : '') + 'Recording… '+fmtTime(", 1, 'rec label');
    s = rep(s, "  if(recUrl) URL.revokeObjectURL(recUrl);", "  if(recUrl && !batch.active) URL.revokeObjectURL(recUrl);", 1, 'revoke');
    s = rep(s, "const name = safeName($('title').value || audioLabel) + '-' + (W + 'x' + H)", "const name = safeName($('title').value || audioLabel) + (batch.active ? '-start-' + startTag(b.start) : '') + '-' + (W + 'x' + H)", 1, 'file name');
    s = rep(s, "chunks = []; return; }\n  const blob", "chunks = []; if(exportWaiter){ const w = exportWaiter; exportWaiter = null; w('cancelled'); } return; }\n  const blob", 1, 'cancelled');
    s = rep(s, "mime: recMime, clip: b };", "mime: recMime, clip: b };\n  if(batch.active){ batch.files.push({ name, url: recUrl, size: blob.size }); renderBatchDone(); }\n  if(exportWaiter){ const w = exportWaiter; exportWaiter = null; w('done'); }", 1, 'last export');
    s = rep(s, "$('exportBtn').addEventListener('click', () => { exporting ? cancelExport() : startExport(); });", "$('exportBtn').addEventListener('click', () => { if(batch.active){ batch.cancel = true; if(exporting) cancelExport(); return; } exporting ? cancelExport() : startExport(); });", 1, 'export click');
    s = rep(s, "  if(hasAudio){\n    const dur = audio.duration||0;\n    const b = clipBounds();", "  syncStrip();\n  if(hasAudio){\n    const dur = audio.duration||0;\n    const b = clipBounds();", 1, 'sync strip');
  }
  // titles
  s = s.replace('<title>Music Visualizer – Video Maker</title>', '<title>Music Visualizer – Video Maker</title>');
  return s;
}
fs.writeFileSync(path.join(root, 'visualizer.html'), build('video'));
fs.writeFileSync(path.join(root, 'visualizer-social.html'), build('social'));
console.log('built');
