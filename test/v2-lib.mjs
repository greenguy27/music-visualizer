import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, '..');
export const FIX = path.join(ROOT, 'test', 'fixtures');
export const SHOTS = path.join(ROOT, 'test', 'screenshots-v2');

const require = createRequire(path.join(ROOT, 'package.json'));
export const { chromium } = require('playwright-core');

export async function launch(){
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox','--autoplay-policy=no-user-gesture-required'].concat(process.env.GLFLAGS === 'none' ? [] : ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']) });
  return browser;
}
export async function openPage(browser, file, opts = {}){
  const ctx = await browser.newContext({ viewport: { width: opts.w || 1500, height: opts.h || 950 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if(['error','warning'].includes(m.type()) && !/willReadFrequently/.test(m.text())) errors.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.goto('file://' + ROOT + '/' + file);
  await page.waitForTimeout(600);
  return { page, ctx, errors };
}
