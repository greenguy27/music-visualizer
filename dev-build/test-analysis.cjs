const fs=require('fs'), cp=require('child_process');
const file = process.argv[2]; const clipLen = +(process.argv[3]||30);
const buf = cp.execFileSync('ffmpeg',['-v','error','-i',file,'-ac','1','-ar','22050','-f','f32le','-'],{maxBuffer:1<<30});
const mono = new Float32Array(buf.buffer, buf.byteOffset, buf.length/4);
eval(fs.readFileSync(__dirname+'/analysis.js','utf8')+';globalThis.analyzePCM=analyzePCM;');
const t0=Date.now(); const r = analyzePCM(mono,22050,{clipLen, ws:+(process.env.WS||6)});
console.log('ms',Date.now()-t0,'dur',r.dur.toFixed(1),'bpm',r.bpm,'beat',r.beat.toFixed(2),'conf',r.conf.toFixed(2));
console.log(JSON.stringify(r.picks));
if(process.argv[4]){ for(const c of r.cands.slice().sort((a,b)=>a.t-b.t)) console.log(c.t.toFixed(1).padStart(6), c.s.toFixed(2), c.c.map(v=>v.toFixed(2)).join(' '), 'al', c.al.toFixed(2)); }
