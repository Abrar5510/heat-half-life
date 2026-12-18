// Drives the LIVE site in headless Chrome so the video shows the real app.
import puppeteer from 'puppeteer-core';
import { readdirSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const SITE = process.env.SITE ?? 'https://heat-half-life.vercel.app/';
const root = join(homedir(), '.cache/hyperframes/chrome/chrome-headless-shell');
const dir = readdirSync(root).sort().pop();
const sub = readdirSync(join(root, dir))[0];
const exe = join(root, dir, sub, 'chrome-headless-shell');
if (!existsSync(exe)) throw new Error('No headless Chrome found at ' + exe);

export const wait = ms => new Promise(r => setTimeout(r, ms));
export async function open(width = 800, height = 1200) {
  const browser = await puppeteer.launch({ executablePath: exe, headless: 'shell' });
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 2 });
  await page.goto(SITE, { waitUntil: 'networkidle0' });
  await wait(1500);
  return { browser, page };
}
export const click = (page, sel) => page.evaluate(s => document.querySelector(s).click(), sel);
export const fire = (page, sel, v) => page.evaluate((s, val) => {
  const el = document.querySelector(s); el.value = val;
  el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
}, sel, v);
export const text = (page, sel) => page.evaluate(s => document.querySelector(s).innerText.replace(/\s+/g, ' ').trim(), sel);
export const card = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); return (e.closest('section,div.card,#extra,#safety') ?? e).id || null; }, sel);
