import { launch, openPage, ROOT, SHOTS } from './v2-lib.mjs';
const browser = await launch();
for(const f of ['visualizer.html','visualizer-social.html']){
  const { page, errors } = await openPage(browser, f);
  console.log(f, 'title:', await page.title());
  await page.waitForTimeout(800);
  console.log(' presets:', await page.evaluate(() => [...document.getElementById('presetSel').options].map(o=>o.value+'|'+o.text).join(', ')));
  console.log(' errors:', JSON.stringify(errors));
  await page.screenshot({ path: '/tmp/smoke-' + f + '.png' });
}
await browser.close();
