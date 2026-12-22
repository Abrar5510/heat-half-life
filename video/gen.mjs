// Builds hf/index.html from timing.json: one clip per visual, one audio clip per scene.
// A "shots" scene shows each phone screenshot in turn, with its caption beside it.
import { readFileSync, writeFileSync } from 'node:fs';

const GAP = 0.5;       // quiet between scenes
const LEAD = 0.2;      // voice starts just after the picture
const END_HOLD = 3;    // closing card stays up
const scenes = JSON.parse(readFileSync('timing.json', 'utf8'));
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const r = n => Math.round(n * 1000) / 1000;

const visuals = [];
const audios = [];
const tweens = [];
let t = 0;

const clip = (id, start, dur, inner, cls = '') => {
  visuals.push(`<div id="${id}" class="clip scene ${cls}" data-start="${r(start)}" data-duration="${r(dur)}" data-track-index="0"><div class="inner" id="${id}-in">${inner}</div></div>`);
  // The first frame is the thumbnail: show it at once instead of fading in.
  if (start > 0) tweens.push(`tl.fromTo('#${id}-in', { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' }, ${r(start)});`);
};
// Text cards hold for a long time: a slow push-in keeps them alive, and bullets arrive as the voice reaches them.
const drift = (id, start, dur) => tweens.push(`tl.fromTo('#${id}-in > *', { scale: 1 }, { scale: 1.035, duration: ${r(dur)}, ease: 'none' }, ${r(start)});`);

for (const s of scenes) {
  const dur = s.duration + GAP + (s.closing ? END_HOLD : 0);
  audios.push(`<audio id="voice-${s.id}" class="clip" src="assets/${s.id}.wav" data-start="${r(t + LEAD)}" data-duration="${r(s.duration)}" data-track-index="1" data-volume="1"></audio>`);
  if (s.kind === 'title') {
    clip(s.id, t, dur, `<img class="logo" src="assets/icon.svg" alt=""><h1>Heat Half-Life</h1><p class="tag">Stay or leave: one answer, from your own house.</p><p class="hook">Measure your house. Then decide.</p>${s.closing ? '<p class="url">heat-half-life.vercel.app</p>' : ''}`);
    drift(s.id, t, dur);
  } else if (s.kind === 'card') {
    const body = s.bullets ? `<ul>${s.bullets.map(b => `<li>${esc(b)}</li>`).join('')}</ul>` : `<p class="tag">${esc(s.sub)}</p>`;
    clip(s.id, t, dur, `<h2>${esc(s.title)}</h2>${body}`);
    drift(s.id, t, dur);
    (s.bullets ?? []).forEach((_, i, all) => tweens.push(`tl.fromTo('#${s.id}-in li:nth-child(${i + 1})', { opacity: 0, x: -30 }, { opacity: 1, x: 0, duration: 0.4, ease: 'power2.out' }, ${r(t + 0.6 + i * (s.duration * 0.85 / all.length))});`));
  } else {
    const each = dur / s.shots.length;
    s.shots.forEach((shot, i) => {
      const id = `${s.id}-${i}`;
      const start = t + each * i;
      clip(id, start, each, `<div class="phone"><img src="assets/${shot.img}.png" alt=""></div>
        <div class="copy"><p class="label">${esc(s.label)}</p><p class="big">${esc(shot.big)}</p><p class="small">${esc(shot.small)}</p></div>`, 'shot');
      tweens.push(`tl.fromTo('#${id}-in .phone', { scale: 1 }, { scale: 1.03, duration: ${r(each)}, ease: 'none' }, ${r(start)});`);
      tweens.push(`tl.fromTo('#${id}-in .copy', { x: 40, opacity: 0 }, { x: 0, opacity: 1, duration: 0.5, ease: 'power2.out' }, ${r(start + 0.15)});`);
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
  @font-face { font-family: "Barlow Semi Condensed"; font-weight: 400; src: url(assets/barlow-400.woff2) format("woff2"); }
  @font-face { font-family: "Barlow Semi Condensed"; font-weight: 600; src: url(assets/barlow-600.woff2) format("woff2"); }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: 1920px; height: 1080px; overflow: hidden; background: #0a1520; }
  #root { position: relative; width: 100%; height: 100%; font-family: "Barlow Semi Condensed", sans-serif; color: #eef4fb;
    background: linear-gradient(rgba(10,21,32,.86), rgba(10,21,32,.94)), url(assets/snow.jpg) center / cover; }
  .scene { position: absolute; inset: 0; }
  .inner { width: 100%; height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 70px 140px; }
  .logo { width: 150px; height: 150px; margin-bottom: 30px; }
  h1 { font-size: 124px; font-weight: 600; letter-spacing: -0.01em; }
  h2 { font-size: 84px; font-weight: 600; margin-bottom: 44px; max-width: 1500px; }
  .tag { font-size: 50px; line-height: 1.35; color: #a9bdd6; margin-top: 22px; max-width: 1400px; }
  .hook { font-size: 52px; color: #ffb03a; margin-top: 40px; font-weight: 600; }
  .url { font-size: 52px; color: #7fb6ff; margin-top: 46px; }
  ul { list-style: none; max-width: 1500px; }
  li { font-size: 46px; line-height: 1.3; margin: 20px 0; padding: 20px 34px; background: rgba(17,33,48,.85); border: 2px solid #22384f; border-radius: 18px; text-align: left; }
  .shot .inner { flex-direction: row; justify-content: flex-start; gap: 110px; padding: 0 160px; text-align: left; }
  .phone { flex: none; height: 960px; border-radius: 44px; overflow: hidden; border: 3px solid #2a4260; box-shadow: 0 30px 90px rgba(0,0,0,.55); }
  .phone img { display: block; height: 100%; width: auto; }
  .copy { max-width: 1000px; }
  .label { font-size: 38px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: #7fb6ff; margin-bottom: 26px; }
  .big { font-size: 112px; font-weight: 600; line-height: 1.02; color: #ffb03a; }
  .small { font-size: 52px; line-height: 1.3; color: #c8d6e8; margin-top: 30px; }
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
