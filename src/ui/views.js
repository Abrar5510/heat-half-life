// HTML for the result screen. Each function takes plain data and returns a string; names and user text are escaped.
// Times are shown as the worst case (the safe number to plan on), with the best case beside it.
// A time that should count down live is a <span data-h="hours from hour 0">; app.js updates those each second.

import { esc, dur, clockAt, fmtTemp } from './format.js';
import { PERSON_TYPES } from '../engine/scenario.js';

const URGENT_H = 3;
const SOON_H = 12;

/** Hours left after `elapsed` hours, as a live span. null = not within the window. */
export function timeLeft(h, elapsed, windowHours) {
  if (h === null) return `${windowHours} h+`;
  return `<span data-h="${h}">${dur(Math.max(0, h - elapsed), true)}</span>`;
}

/** The person's type, unless their name already says it ("Child", "Older adult 2"). */
function typeNote(p) {
  const label = PERSON_TYPES[p.type].label;
  const name = p.name.toLowerCase().replace(/ \d+$/, '');
  return label.toLowerCase().includes(name) ? '' : label;
}

export const levelOf = (h, elapsed) => (h === null ? 'safe' : h - elapsed <= URGENT_H ? 'danger' : h - elapsed <= SOON_H ? 'warn' : 'ok');

const DANGER_MEANS = {
  home: (first, t) => `Danger = the room falls to ${t(first.lines.danger)}`,
  tent: (first, t) => `Danger = the tent drops below the bag's ${first.lines.danger === first.lines.caution ? 'comfort' : 'limit'} rating, ${t(first.lines.danger)}`,
  car: () => 'Danger = past the safe cold-exposure limit (ISO 11079)',
  outdoors: () => 'Danger = past the safe cold-exposure limit (ISO 11079)',
};

function modePill(mode, weather) {
  if (mode === 'replay') return '<span class="pill">Replay · real weather, Feb 2021</span>';
  if (mode === 'plan') return `<span class="pill">Trip · from ${clockAt(weather, 0)}</span>`;
  return '<span class="pill live"><i></i>Live · counting down</span>';
}

export function heroHtml({ result, weather, unit, travelMin, mode, elapsed, callHref }) {
  const { situation, first, hours, people } = result;
  const level = levelOf(first.danger.worst, elapsed);
  const note = typeNote(first);
  const forWho = people.length > 1 || first.name !== 'You'
    ? `<p class="for">for <strong>${esc(first.name)}</strong>${note ? ` (${esc(note.toLowerCase())})` : ''}, first at risk</p>` : '';
  const head = `<div class="hero-card lvl-${level}">${modePill(mode, weather)}`;

  if (first.danger.worst === null) {
    return `${head}<p class="label">Nobody hits the danger line</p>
      <p class="clock">Safe</p><p class="sub">for the next ${hours} h with this forecast. Forecasts change: check again.</p></div>`;
  }
  if (first.danger.worst - elapsed <= 0 && mode === 'plan') {
    return `${head}<p class="label">Past the danger line from the start</p>${forWho}
      <p class="clock">Too cold</p>
      <p class="sub">This setup isn't warm enough for this trip. Change the gear or the plan.</p>
      <button type="button" class="call-big gear-btn" data-go="who">Change the gear</button></div>`;
  }
  if (first.danger.worst - elapsed <= 0) {
    return `${head}<p class="label">Already past the danger line</p>${forWho}
      <p class="clock">Now</p>
      <p class="sub"><strong>${situation === 'home' ? 'Leave for a warm place now.' : 'Get somewhere warm now.'}</strong></p>
      <a class="call-big" href="${callHref}">Call emergency services</a></div>`;
  }
  const means = DANGER_MEANS[situation](first, c => fmtTemp(c, unit));
  const best = first.danger.best === null ? `beyond ${hours} h` : timeLeft(first.danger.best, elapsed, hours);
  const caution = first.caution.worst !== null && first.caution.worst < first.danger.worst
    ? `<p class="caution">${esc(result.levels.caution)} in ${timeLeft(first.caution.worst, elapsed, hours)}</p>` : '';
  return `${head}<p class="label">Time before it gets dangerous</p>${forWho}
    <p class="clock">${timeLeft(first.danger.worst, elapsed, hours)}</p>
    <p class="sub">Plan on this. Best case ${best}.</p>
    ${caution}
    <p class="means">${esc(means)}</p>
    ${leaveByHtml(result, weather, travelMin)}</div>`;
}

function leaveByHtml({ situation, leaveBy }, weather, travelMin) {
  if (situation !== 'home' || leaveBy === null) return '';
  const when = leaveBy <= 0 ? '<strong>now</strong>' : `by <strong>${clockAt(weather, leaveBy)}</strong>`;
  return `<p class="leave">Leave for a warm place ${when}
    <span class="trip">for a <input id="travel" type="number" min="0" max="600" step="5" value="${travelMin}" aria-label="Minutes to reach a warm place"> min trip</span></p>`;
}

export function groupHtml(result, elapsed) {
  const { people, hours, levels } = result;
  return people.map(p => {
    const danger = p.danger.worst;
    const fill = danger === null ? 100 : Math.max(2, Math.min(100, ((danger - elapsed) / hours) * 100));
    const caution = p.caution.worst === null ? '' : `<small>${esc(levels.caution)} in ${timeLeft(p.caution.worst, elapsed, hours)}</small>`;
    return `<li class="lvl-${levelOf(danger, elapsed)}">
      <div class="who"><strong>${esc(p.name)}</strong><small>${esc(typeNote(p))}</small></div>
      <div class="t"><b>${timeLeft(danger, elapsed, hours)}</b><small>${danger === null ? 'stays safe' : 'until danger'}</small></div>
      <div class="meter" aria-hidden="true"><i style="width:${fill.toFixed(0)}%"></i></div>
      ${caution}
    </li>`;
  }).join('');
}

const SITUATION_LABEL = { home: 'Home, power out', car: 'Stuck in a car', outdoors: 'Stuck outside', tent: 'In a tent' };

export function summaryHtml({ situation, people, weather, unit }) {
  const coldest = Math.min(...weather.tempC);
  const place = weather.place.startsWith('Your own') ? 'Outside' : weather.place.split(' · ')[0];
  const n = people.length;
  return `<button type="button" data-go="where">${SITUATION_LABEL[situation]}</button>
    <button type="button" data-go="who">${n === 1 ? esc(people[0].name) : `${n} people`}</button>
    <button type="button" data-go="cold">${esc(place)} · low ${fmtTemp(coldest, unit)}</button>`;
}

export function frostbiteHtml(frostbite, weather, unit) {
  if (!frostbite) return '';
  const { first, worst } = frostbite;
  const worse = worst.band.level > first.band.level
    ? ` By ${clockAt(weather, worst.hour)}: <strong>${worst.band.label}</strong>.` : '';
  return `<div class="panel frost"><h2>Frostbite on bare skin</h2>
    <p>From <strong>${clockAt(weather, first.hour)}</strong> (feels like ${fmtTemp(first.windChillC, unit)}), bare skin can freeze in <strong>${first.band.label}</strong>.${worse}</p>
    <p class="hint">Cover face, hands and ears. Source: Environment Canada wind chill table.</p></div>`;
}

export function tentAdviceHtml(result, unit) {
  const coldest = Math.min(...result.air.worst);
  const warns = result.warnings.map(w => `<p class="notice">${esc(w)}</p>`).join('');
  return `<div class="panel"><h2>Gear check</h2>
    <p>Coldest tent air: about <strong>${fmtTemp(coldest, unit)}</strong>. Use a bag with a <strong>comfort rating at or below that</strong>, and a pad of <strong>R 5+</strong> below freezing.</p>${warns}
    <p class="hint">Bag ratings (ISO 23537) assume a base layer, a hat and a pad. The tent's warmth is a rough guess.</p></div>`;
}

const SAFETY = {
  home: ['Never heat with a gas oven, grill, camp stove or generator indoors.',
    'They make <strong>carbon monoxide</strong>, which you can\'t see or smell. Generators go outside, 20 ft (6 m) from windows and doors (CDC).'],
  car: ['Keep the exhaust pipe clear of snow.',
    'A blocked pipe fills the car with <strong>carbon monoxide</strong>. Run the engine 10 minutes an hour with a window cracked (CDC).'],
  tent: ['No stove, flame or heater inside a tent.',
    'In a closed tent they make <strong>carbon monoxide</strong>. Cook outside or in the open vestibule.'],
  outdoors: ['Wet clothes lose their warmth.',
    'Change anything damp, open layers before you sweat, and keep eating and drinking.'],
};
export const safetyHtml = situation => `<div class="panel warn"><h2>${SAFETY[situation][0]}</h2><p>${SAFETY[situation][1]}</p></div>`;
