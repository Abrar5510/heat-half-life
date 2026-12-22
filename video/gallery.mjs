// Devpost gallery images (3:2, JPG) from the phone screenshots in shots/.
import { readFileSync, mkdirSync } from 'node:fs';
import { open, wait } from './lib.mjs';

const W = 1800, H = 1200;
const data = (file, type) => `data:${type};base64,${readFileSync(file).toString('base64')}`;
const shot = name => data(`shots/${name}.png`, 'image/png');
const font = w => data(`../assets/fonts/barlow-${w}.woff2`, 'font/woff2');

const SLIDES = [
  { file: '01-cover', cover: true, phones: ['r1-verdict'] },
  { file: '02-verdict', label: 'Replay · Texas, Feb 2021', big: 'Leave by 6:56 AM', small: 'Real weather from Austin, a guessed house. It\'s snowing until 6:00 and Nani reaches her danger line about 7:26: the safe window is under an hour.', phones: ['r1-verdict', 'p2-who'] },
  { file: '03-sensor', label: 'Your house is the sensor', big: '68°F → 62°F', small: 'Two thermometer readings measure your own house: dropping 2.7°F an hour. Nani\'s line now comes while it\'s snowing, so the verdict becomes "Buy time".', phones: ['r3-readings', 'r3-verdict'] },
  { file: '04-buy-time', label: 'What buys time', big: '+1h 41m', small: 'Only steps the model can put a number on. Everyone in one room moves the window into daylight: leave by 8:37 AM.', phones: ['r2-todo', 'r2-verdict'] },
  { file: '05-live', label: 'Live forecast · Minneapolis, Dec 18', big: 'Leave by 4:47 PM', small: 'The house holds until 7:10 PM, but it\'s dark and below freezing from 5:17. The roads close before the house does.', phones: ['p3-cold', 'l1-live'] },
  { file: '06-car', label: 'Stuck in a car', big: '36 minutes', small: 'A car cools fast. Keep the exhaust clear, then 10 minutes of engine an hour covers the whole forecast.', phones: ['c1-car', 'c2-safety'] },
];

const css = `
  @font-face { font-family: B; font-weight: 400; src: url(${font(400)}); }
  @font-face { font-family: B; font-weight: 600; src: url(${font(600)}); }
  * { margin: 0; box-sizing: border-box; }
  body { width: ${W}px; height: ${H}px; overflow: hidden; font-family: B, sans-serif; color: #eef4fb;
    background: linear-gradient(rgba(10,21,32,.84), rgba(10,21,32,.94)), url(${data('../assets/texture/snow.jpg', 'image/jpeg')}) center / cover; }
  .slide { display: flex; align-items: center; gap: 80px; height: 100%; padding: 0 100px; }
  .copy { flex: 1; }
  .phones { display: flex; gap: 36px; }
  .phones img { height: 1000px; border-radius: 44px; border: 3px solid #2a4260; box-shadow: 0 30px 90px rgba(0,0,0,.55); }
  .label { font-size: 34px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: #7fb6ff; }
  .big { font-size: 104px; font-weight: 600; line-height: 1.02; color: #ffb03a; margin: 22px 0 30px; }
  .small { font-size: 44px; line-height: 1.3; color: #c8d6e8; }
  .logo { width: 130px; }
  h1 { font-size: 150px; font-weight: 600; line-height: 1; margin: 26px 0; }
  .tag { font-size: 54px; line-height: 1.25; color: #c8d6e8; }
  .hook { font-size: 54px; font-weight: 600; color: #ffb03a; margin-top: 34px; }`;

const copy = s => s.cover
  ? `<img class="logo" src="${data('../icon.svg', 'image/svg+xml')}"><h1>Heat Half-Life</h1>
     <p class="tag">Power out in a winter storm? Stay, or leave by a set time: one answer, from your own house.</p>
     <p class="hook">Measure your house. Then decide.</p>`
  : `<p class="label">${s.label}</p><p class="big">${s.big}</p><p class="small">${s.small}</p>`;

mkdirSync('out/gallery', { recursive: true });
const { browser, page } = await open(W, H);
await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
for (const s of SLIDES) {
  await page.setContent(`<style>${css}</style><div class="slide"><div class="copy">${copy(s)}</div>
    <div class="phones">${s.phones.map(p => `<img src="${shot(p)}">`).join('')}</div></div>`);
  await page.evaluate(() => document.fonts.ready);
  await wait(200);
  await page.screenshot({ path: `out/gallery/${s.file}.jpg`, type: 'jpeg', quality: 90 });
  console.log(s.file);
}
await browser.close();
