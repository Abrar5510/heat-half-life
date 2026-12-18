import { open, click, fire, text, wait } from './lib.mjs';
const { browser, page } = await open();
const day = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
await click(page, '[name=mode][value=plan]');
for (const city of ['Denver', 'Flagstaff', 'Fairbanks']) {
  await fire(page, '#city', city); await page.evaluate(() => document.querySelector('#city-form').requestSubmit()); await wait(2500);
  await fire(page, '#plan-start', day + 'T18:00'); await wait(2000);
  await click(page, '[name=situation][value=tent]'); await wait(400);
  console.log(city, '|', await text(page, '#place'), '|', await text(page, '#wx-summary'));
  console.log('  tent 3-season (Nani older first?):', (await text(page, '#hero')).slice(0, 170));
}
await browser.close();
