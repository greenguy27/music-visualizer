// Builds the local files the headless checks need: dark backgrounds, a white logo,
// solid colors for the slideshow, a short tone, and a 100s song whose energy
// rises at 35s so the best-part finder still has a chorus to find.
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const fix = path.join(here, 'fixtures');
fs.mkdirSync(fix, { recursive: true });

function png(name, color, size){
  const out = path.join(fix, name);
  if(fs.existsSync(out)) return;
  execFileSync('ffmpeg', ['-y','-v','error','-f','lavfi','-i',`color=c=${color}:s=${size}`, '-frames:v','1', out]);
}
const bg16 = path.join(fix, 'bg-16x9.png');
const logo = path.join(fix, 'logo.png');
// A detailed still, so Ken Burns changes pixels, and a square mark tall enough to reach the bottom-right probe.
execFileSync('ffmpeg', ['-y','-v','error','-i', path.join(here, 'bg.jpg'), '-vf', 'scale=1600:900', bg16]);
execFileSync('ffmpeg', ['-y','-v','error','-f','lavfi','-i','color=c=white:s=400x400', '-frames:v','1', logo]);
png('bg-9x16.png', '0x14141c', '1080x1920');
png('red.png', 'red', '800x800');
png('blue.png', 'blue', '800x800');
png('cover.png', '0xff4422', '640x640');

const tone = path.join(fix, 'test-tone.wav');
if(!fs.existsSync(tone)) fs.copyFileSync(path.join(here, 't.wav'), tone);

const song = path.join(fix, 'blood-and-borders-original.wav');
if(!fs.existsSync(song)){
  const sr = 22050, dur = 100, n = sr * dur;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  for(let i = 0; i < n; i++){
    const t = i / sr;
    const chorus = (t >= 35 && t < 55) || (t >= 75 && t < 95) ? 1 : 0;
    const verse = 1 - chorus;
    const ph = (t % 0.5) / 0.5;
    const click = ph < 0.08 ? Math.exp(-ph * 40) * 0.25 : 0;
    const noise = ((((i * 1103515245 + 12345) >>> 0) % 1000) / 1000 - 0.5) * 0.012;
    let s = (0.08 * verse + 0.02 * chorus) * Math.sin(2 * Math.PI * 98 * t);
    const b = 0.02 * verse + 0.22 * chorus;
    s += b * Math.sin(2 * Math.PI * 196 * t);
    s += b * 0.8 * Math.sin(2 * Math.PI * 247 * t);
    s += b * 0.7 * Math.sin(2 * Math.PI * 294 * t);
    s += chorus * 0.12 * Math.sin(2 * Math.PI * 392 * t);
    s += click * (0.4 + 0.6 * chorus) + noise;
    s = Math.max(-1, Math.min(1, s));
    buf.writeInt16LE((s * 32767) | 0, 44 + i * 2);
  }
  fs.writeFileSync(song, buf);
  console.log('wrote', song);
}
console.log('fixtures ready', fix);
