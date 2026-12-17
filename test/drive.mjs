import fs from 'fs';
const tabs = await (await fetch('http://localhost:9333/json/new?about:blank', {method:'PUT'})).json();
const ws = new WebSocket(tabs.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0; const pend = new Map(); const errors = [];
ws.onmessage = m => { const d = JSON.parse(m.data);
  if(d.id && pend.has(d.id)){ pend.get(d.id)(d); pend.delete(d.id); }
  if(d.method === 'Runtime.exceptionThrown') errors.push('EXC ' + JSON.stringify(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text));
  if(d.method === 'Runtime.consoleAPICalled' && ['error','warning'].includes(d.params.type)) errors.push('CON ' + d.params.args.map(a=>a.value||a.description).join(' '));
};
const send = (method, params={}) => new Promise(r => { const i=++id; pend.set(i,r); ws.send(JSON.stringify({id:i,method,params})); });
const ev = async (expr) => { const r = await send('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true}); if(r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails)); return r.result.result.value; };
const sleep = ms => new Promise(r=>setTimeout(r,ms));
const shot = async (name) => { const r = await send('Page.captureScreenshot',{format:'png'}); fs.writeFileSync(name, Buffer.from(r.result.data,'base64')); };
await send('Runtime.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride',{width:1500,height:900,deviceScaleFactor:1,mobile:false});
await send('Page.navigate',{url:'http://localhost:8765/visualizer.html'}); await sleep(1500);
await shot('s0-demo.png');
const load = (inputId, url, name, type) => ev(`(async()=>{const b=await (await fetch('${url}')).blob();const f=new File([b],'${name}',{type:'${type}'});const dt=new DataTransfer();dt.items.add(f);const i=document.getElementById('${inputId}');i.files=dt.files;i.dispatchEvent(new Event('change',{bubbles:true}));})()`);
await load('imgFile','/test/bg.jpg','bg.jpg','image/jpeg');
await load('audFile','/test/t.m4a','Test Song.m4a','audio/mp4'); await sleep(800);
console.log('hasAudio', await ev('window.__viz.hasAudio'));
await ev(`document.getElementById('artist').value='pREC.ice';document.getElementById('playBtn').click()`); await sleep(1500);
for(const st of ['wave','barsMirror','barsBottom','radial','scope','particles']){
  await ev(`(()=>{const s=document.getElementById('style');s.value='${st}';s.dispatchEvent(new Event('change'))})()`); await sleep(1200);
  await shot('s-'+st+'.png');
}
// 9:16
await ev(`document.querySelector('#aspectSeg button[data-a="9:16"]').click()`); await sleep(800); await shot('s-916.png');

await ev(`(()=>{const e=document.getElementById('blur');e.value=15;e.dispatchEvent(new Event('input'))})()`);
// export
const modes = process.argv[2] ? process.argv[2].split(',') : ['mp4','webm'];
console.log('formats', await ev(`[...document.getElementById('fmt').options].map(o=>o.value).join(',')`));
for(const m of modes){
  await ev(`document.getElementById('res').value='0.6667';document.getElementById('res').dispatchEvent(new Event('change'))`);
  await ev(`(()=>{const f=document.getElementById('fmt');f.value='${m}'})()`);
  await ev(`window.__lastExport=null;document.getElementById('exportBtn').click()`);
  await sleep(3000); await shot('s-exporting-'+m+'.png');
  console.log('progress', await ev(`document.getElementById('progTxt').textContent`));
  for(let i=0;i<40;i++){ await sleep(1000); if(await ev('!!window.__lastExport')) break; }
  console.log(m, JSON.stringify(await ev('window.__lastExport')));
  const b64 = await ev(`(async()=>{const b=await (await fetch(document.querySelector('#done a').href)).arrayBuffer();let s='';const u=new Uint8Array(b);for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(s)})()`);
  fs.writeFileSync('out-'+m+'.'+(m==='mp4'?'mp4':'webm'), Buffer.from(b64,'base64'));
}
console.log('errors', JSON.stringify(errors));
ws.close(); process.exit(0);
