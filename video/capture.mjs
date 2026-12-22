// Drives the live site at phone size and screenshots each moment the video shows.
// Logs the text on screen so the narration can be checked against it.
import { open, click, fire, wait } from './lib.mjs';

const CITY = process.env.CITY ?? 'Minneapolis';
const { browser, page } = await open(390, 844);
const log = {};

const textOf = sel => page.evaluate(s => document.querySelector(s)?.innerText.replace(/\s+/g, ' ').trim() ?? '', sel);
// Phone-screen shot with `sel` near the top (under the sticky bar), or the page top.
async function shot(name, sel, logSel = sel ?? '#hero') {
  await page.evaluate(s => {
    const e = s && document.querySelector(s);
    window.scrollTo(0, e ? e.getBoundingClientRect().top + scrollY - 64 : 0);
  }, sel);
  await wait(700);
  await page.screenshot({ path: `shots/${name}.png` });
  log[name] = await textOf(logSel);
}
async function expect(sel, words) {
  const t = await textOf(sel);
  if (!t.includes(words)) throw new Error(`${sel} should say "${words}" but says: ${t.slice(0, 300)}`);
}
const addReading = async (value, minutesAgo) => {
  await fire(page, '#reading-c', value);
  await fire(page, '#reading-when', String(minutesAgo));
  await page.evaluate(() => document.querySelector('#reading-form').requestSubmit());
  await wait(500);
};

// ---- The three questions, then the 2021 Texas freeze replay (frozen clock: same numbers every run)
await shot('p1-where', null, '[data-step="where"]');
await click(page, '#replay'); await wait(4000);
await expect('#hero', 'Leave by');
await shot('r1-verdict');
await click(page, '#summary [data-go="who"]'); await wait(600);
await shot('p2-who', null, '#people');
await click(page, '#who-next'); await wait(800);

// ---- What buys time: everyone in one room
await shot('r2-todo', '#h-todo', '#todo');
await click(page, '#todo [data-step="oneRoom"]'); await wait(300);
await shot('r2-verdict');
await click(page, '#todo [data-step="oneRoom"]'); await wait(600); // back to the guessed house alone

// ---- The house as the sensor: 68 two hours ago, 62 now
await addReading(68, 120);
await addReading(62, 0);
await expect('#hero', 'measured');
await shot('r3-readings', '#readings', '#readings');
await shot('r3-verdict');
await shot('r4-group', '#h-group', '#group');
await shot('r5-chart', '#chart-title', '#chart-title');
log['r5-legend'] = await textOf('#legend');

// ---- Live: your own people, a real forecast
await click(page, '.brand'); await wait(500);
await click(page, '.tile[data-situation="home"]'); await wait(600);
await click(page, '[data-add="older"]'); await wait(300);
await click(page, '#who-next'); await wait(600);
await shot('p3-cold', null, '[data-step="cold"]');
await fire(page, '#city', CITY);
await page.evaluate(() => document.querySelector('#city-form').requestSubmit()); await wait(5000);
await shot('l1-live');
log['l1-summary'] = await textOf('#summary');

// ---- Stuck in a car, same forecast
await click(page, '.brand'); await wait(500);
await click(page, '.tile[data-situation="car"]'); await wait(1500);
await shot('c1-car');
await shot('c2-safety', '#safety', '#safety');

console.log(JSON.stringify(log, null, 1));
await browser.close();
