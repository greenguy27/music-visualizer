import { launch, openPage, FIX } from './v2-lib.mjs';
const browser = await launch();
const { page, errors } = await openPage(browser, 'visualizer.html');
await page.setInputFiles('#imgFile', FIX + '/bg-16x9.png');
await page.waitForTimeout(500);
const r = await page.evaluate(async () => {
  const set = (i, v) => { const el = document.getElementById(i); if(el.type === 'checkbox') el.checked = v; else el.value = v; el.dispatchEvent(new Event('input', {bubbles:true})); };
  const raf = () => new Promise(r => requestAnimationFrame(() => r()));
  const c = document.getElementById('cv'), x = c.getContext('2d');
  const out = [];
  for(const id of ['fxSplit','fxSlice','fxFlick']){
    set(id, false); set(id + 'I', 100); await raf(); await raf();
    const off = x.getImageData(0, 0, c.width, c.height).data.slice();
    set(id, true); window.__viz.ext.triggerHit(1); await raf();
    const on = x.getImageData(0, 0, c.width, c.height).data;
    let n = 0; for(let i=0;i<on.length;i+=16) if(Math.abs(on[i]-off[i]) + Math.abs(on[i+1]-off[i+1]) + Math.abs(on[i+2]-off[i+2]) > 30) n++;
    let m = 0; for(let i=0;i<on.length;i+=16) if(on[i]!==off[i]) m++;
    out.push([id, n, m, window.__viz.S[id], window.__viz.ext.fx.hit.toFixed(2)]);
    set(id, false);
  }
  return out;
});
console.log(JSON.stringify(r)); console.log(errors);
await browser.close();
