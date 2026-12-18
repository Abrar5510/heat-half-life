import { open, click, fire, text, wait } from './lib.mjs';
const { browser, page } = await open(800, 1000);
const log = {};
const snap = async (name, sel) => {
  const h = await page.evaluateHandle(s => { const e = document.querySelector(s); return e.closest('section') ?? (e.firstElementChild?.classList.contains('card') ? e.firstElementChild : e); }, sel);
  await h.asElement().scrollIntoView(); await wait(200);
  await h.asElement().screenshot({ path: `shots/${name}.png` });
  log[name] = (await h.asElement().evaluate(e => e.innerText.replace(/\s+/g, ' ').slice(0, 220)));
};
const row = async (name, n) => {
  const h = await page.$(`#people li:nth-child(${n})`);
  await h.scrollIntoView(); await wait(200);
  await h.screenshot({ path: `shots/${name}.png` });
  log[name] = await h.evaluate(e => [...e.querySelectorAll('select')].map(x => x.selectedOptions[0].text).join(' | '));
};
const day = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);

await page.screenshot({ path: 'shots/a0-top.png' });

// ---- Act 1: before you go, a family camping trip (live forecast)
await click(page, '[name=mode][value=plan]');
await fire(page, '#city', 'Flagstaff'); await page.evaluate(() => document.querySelector('#city-form').requestSubmit()); await wait(2500);
await fire(page, '#plan-start', day + 'T18:00'); await wait(2000);
await click(page, '[name=situation][value=tent]'); await wait(400);
await click(page, '[data-remove="0"]'); await wait(300); // Nani stays home
await page.screenshot({ path: 'shots/a1-top.png' });
await snap('a1-when', '#place');
await row('a1-people', 3); // Zara's row only, so it's readable
await snap('a1-hero', '#hero');
await snap('a1-chart', '#chart');
await snap('a1-gear', '#extra');
// fix: Zara (3rd person now index 2) gets a winter bag and pad
const sel = (i, f) => `[data-i="${i}"][data-f="${f}"]`;
await fire(page, sel(2, 'bagId'), 'winter'); await wait(300);
await fire(page, sel(2, 'padId'), 'winter'); await wait(300);
await row('a1-fix-people', 3); // Zara's row only, so it's readable
await snap('a1-fix-hero', '#hero');
await snap('a1-fix-chart', '#chart');

// ---- Act 2: right now, the 2021 Texas freeze at home
await click(page, '[name=mode][value=replay]'); await wait(2500);
await click(page, '[name=situation][value=home]'); await wait(500);
await page.reload({ waitUntil: 'networkidle0' }); await wait(2000); // back to the full household
await snap('a2-hero', '#hero');
await snap('a2-chart', '#chart');
await snap('a2-group', '#group');
await click(page, '.move'); await wait(500); // everyone in one room
await snap('a2-moves', '#moves');
await snap('a2-hero-after', '#hero');
await snap('a2-chart-after', '#chart');

// ---- Calibrate your own place
await page.evaluate(() => { document.querySelector('details').open = true; });
await fire(page, '#cal-t1', 68); await fire(page, '#cal-t2', 66); await fire(page, '#cal-min', 60); await fire(page, '#cal-out', 10);
await click(page, '#calibrate'); await wait(500);
await snap('a3-calibrate', '#calibrate');

// ---- Outdoors, wind and frostbite (live forecast, cold place)
await click(page, '[name=mode][value=plan]');
await fire(page, '#city', 'Fairbanks'); await page.evaluate(() => document.querySelector('#city-form').requestSubmit()); await wait(2500);
await fire(page, '#plan-start', day + 'T18:00'); await wait(2000);
await click(page, '[name=situation][value=outdoors]'); await wait(500);
await snap('a4-hero', '#hero');
await snap('a4-chart', '#chart');
await snap('a4-moves', '#moves');
await snap('a4-frost', '#extra');
await click(page, '[name=situation][value=car]'); await wait(500);
await snap('a4-car-hero', '#hero');
await snap('a4-safety', '#safety');

console.log(JSON.stringify(log, null, 1));
await browser.close();
