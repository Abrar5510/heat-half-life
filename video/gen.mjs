// Builds hf/index.html from timing.json: one clip per visual, one audio clip per scene.
import { readFileSync, writeFileSync } from 'node:fs';

const GAP = 0.6;       // quiet between scenes
const LEAD = 0.2;      // voice starts just after the picture
const END_HOLD = 4;    // closing card stays up
const scenes = JSON.parse(readFileSync('timing.json', 'utf8'));
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const r = n => Math.round(n * 1000) / 1000;

const visuals = [];
const audios = [];
const tweens = [];
let t = 0;

const clip = (id, start, dur, inner) => {
  visuals.push(`<div id="${id}" class="clip scene" data-start="${r(start)}" data-duration="${r(dur)}" data-track-index="0"><div class="inner" id="${id}-in">${inner}</div></div>`);
  tweens.push(`tl.fromTo('#${id}-in', { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' }, ${r(start)});`);
};

for (const s of scenes) {
  const dur = s.duration + GAP + (s.closing ? END_HOLD : 0);
  audios.push(`<audio id="voice-${s.id}" class="clip" src="assets/${s.id}.wav" data-start="${r(t + LEAD)}" data-duration="${r(s.duration)}" data-track-index="1" data-volume="1"></audio>`);
  if (s.kind === 'title') {
    clip(s.id, t, dur, `<img class="logo" src="assets/icon.svg" alt=""><h1>Heat Half-Life</h1><p class="tag">How long until the cold gets dangerous,<br>and what buys you more time.</p><p class="hook">Your place. Your gear. Your people.</p>${s.closing ? '<p class="url">heat-half-life.vercel.app</p>' : ''}`);
  } else if (s.kind === 'card') {
    const body = s.bullets ? `<ul>${s.bullets.map(b => `<li>${esc(b)}</li>`).join('')}</ul>` : `<p class="tag">${esc(s.sub)}</p>`;
    clip(s.id, t, dur, `<h2>${esc(s.title)}</h2>${body}`);
  } else {
    const each = dur / s.shots.length;
    s.shots.forEach((shot, i) => {
      const id = `${s.id}-${i}`;
      clip(id, t + each * i, each, `<p class="label">${esc(s.label)}</p><div class="frame"><img src="assets/${shot}.png" alt=""></div>`);
      tweens.push(`tl.fromTo('#${id}-in .frame', { scale: 1 }, { scale: 1.035, duration: ${r(each)}, ease: 'none' }, ${r(t + each * i)});`);
    });
  }
  t += dur;
}

const total = r(t);
writeFileSync('hf/index.html', `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=1920, height=1080" />
<script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: 1920px; height: 1080px; overflow: hidden; background: #0b1220; }
  #root { position: relative; width: 100%; height: 100%; font-family: Inter, sans-serif; color: #e8eefb; }
  .scene { position: absolute; inset: 0; }
  .inner { width: 100%; height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 70px 120px; }
  .logo { width: 150px; height: 150px; margin-bottom: 30px; }
  h1 { font-size: 110px; font-weight: 700; letter-spacing: -0.03em; }
  h2 { font-size: 76px; font-weight: 700; letter-spacing: -0.02em; margin-bottom: 44px; max-width: 1500px; }
  .tag { font-size: 44px; line-height: 1.4; color: #8fa3c4; margin-top: 22px; max-width: 1400px; }
  .hook { font-size: 46px; color: #ffb36b; margin-top: 40px; font-weight: 600; }
  .url { font-size: 48px; color: #6aa8ff; margin-top: 46px; }
  ul { list-style: none; max-width: 1500px; }
  li { font-size: 42px; line-height: 1.35; margin: 24px 0; padding: 22px 34px; background: #121c30; border: 2px solid #22304a; border-radius: 18px; text-align: left; }
  .label { position: absolute; top: 34px; left: 0; right: 0; font-size: 34px; font-weight: 600; color: #ffb36b; }
  .frame { display: flex; align-items: center; justify-content: center; width: 100%; height: 100%; padding-top: 56px; }
  .frame img { max-width: 1500px; max-height: 880px; width: auto; height: auto; object-fit: contain; }
  .frame img[src*="hero"], .frame img[src*="frost"], .frame img[src*="safety"], .frame img[src*="gear"], .frame img[src*="moves"] { width: 1500px; }
</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${total}" data-width="1920" data-height="1080">
${visuals.join('\n')}
${audios.join('\n')}
</div>
<script>
const tl = gsap.timeline({ paused: true });
${tweens.join('\n')}
window.__timelines = window.__timelines || {};
window.__timelines['main'] = tl;
tl.seek(0);
</script>
</body>
</html>
`);
console.log('total seconds', total, 'visual clips', visuals.length);
