// HTML for the result panels. Each function takes plain data and returns a string;
// names and any user text are escaped. Wording differs by situation because the lines mean different things.

import { esc, dur, range, clockAt, fmtTemp } from './format.js';
import { PERSON_TYPES } from '../engine/scenario.js';

const DANGER_PHRASE = {
  home: 'reaches the danger line',
  tent: 'is colder than their bag allows',
  car: 'is past the safe cold-exposure limit',
  outdoors: 'is past the safe cold-exposure limit',
};
const CAUTION_PHRASE = {
  home: 'getting too cold',
  tent: 'below their bag’s comfort rating',
  car: 'getting cold',
  outdoors: 'getting cold',
};

const cautionText = (person, situation, hours) => person.caution.worst === 0
  ? `already ${CAUTION_PHRASE[situation]}`
  : `${CAUTION_PHRASE[situation]} in ${range(person.caution, hours)}`;

export function heroHtml({ result, weather, unit, travelMin }) {
  const { situation, first, hours } = result;
  const name = esc(first.name);
  if (first.danger.worst === null) {
    return `<p class="eyebrow">Next ${hours} hours</p>
      <p class="big safe">Everyone stays safe</p>
      <p class="sub">With this forecast, nobody reaches their danger line in the next ${hours} hours. Keep checking: forecasts change.</p>
      ${first.caution.worst === null ? '' : `<p class="sub">${name} may be ${cautionText(first, situation, hours)}.</p>`}`;
  }
  if (first.danger.worst === 0) {
    return `<p class="eyebrow">${name} ${DANGER_PHRASE[situation]}</p>
      <p class="big">Already</p>
      <p class="sub">At the start of this forecast ${name} is already past the line. ${situation === 'home'
        ? '<strong>Leave for a warm place now.</strong> If someone is confused, very sleepy or has stopped shivering, call emergency services.'
        : 'Get somewhere warm, or try the moves below. If someone is confused, very sleepy or has stopped shivering, call emergency services.'}</p>`;
  }
  const when = first.danger.best === null
    ? `at the earliest ${clockAt(weather, first.danger.worst)}`
    : `between ${clockAt(weather, first.danger.worst)} and ${clockAt(weather, first.danger.best)}`;
  return `<p class="eyebrow">Time until ${name} ${DANGER_PHRASE[situation]}</p>
    <p class="big">${range(first.danger, hours, true)}</p>
    <p class="sub">${when}.</p>
    ${first.caution.worst !== null && first.caution.worst < first.danger.worst
      ? `<p class="sub muted">${name} is ${cautionText(first, situation, hours)}.</p>` : ''}
    ${leaveByHtml(result, weather, travelMin)}`;
}

function leaveByHtml({ situation, leaveBy }, weather, travelMin) {
  if (situation !== 'home' || leaveBy === null) return '';
  const when = leaveBy <= 0
    ? '<strong>Leave for a warm place now.</strong>'
    : `Leave for a warm place by <strong>${clockAt(weather, leaveBy)}</strong>`;
  return `<p class="sub">${when} (for a <input id="travel" type="number" min="0" max="600" step="5" value="${travelMin}" aria-label="Minutes to reach a warm place"> minute trip).</p>`;
}

export function movesHtml(gains, windowHours) {
  if (!gains.length) return '<p class="muted">There are no quick moves for a tent. Change the sleeping bags and pads and watch the clock.</p>';
  const amount = h => (h === Infinity ? `safe for all ${windowHours} h` : h > 0 ? `+${dur(h)}` : `−${dur(-h)}`);
  const gain = g => {
    const small = Math.abs(g.gainH) < 0.1; // under 6 minutes in the worst case
    if (small && g.bestGainH > 0.25) return `best case: ${amount(g.bestGainH)}`;
    return Math.abs(g.gainH) < 1 / 60 ? 'barely changes it' : amount(g.gainH);
  };
  return gains.map(g => `
    <button class="move ${g.on ? 'on' : ''}" data-move="${g.id}" aria-pressed="${g.on}">
      <span>${esc(g.label)}</span><span class="gain">${gain(g)}</span>
    </button>`).join('');
}

export function groupHtml(result) {
  const { people, hours, levels } = result;
  const rows = people.map(p => `
    <tr>
      <td><strong>${esc(p.name)}</strong><br><small>${esc(PERSON_TYPES[p.type].label)}</small></td>
      <td>${range(p.caution, hours)}</td>
      <td class="danger">${range(p.danger, hours)}</td>
    </tr>`).join('');
  return `<table>
    <thead><tr><th scope="col">Person</th><th scope="col">${esc(levels.caution)}</th><th scope="col">${esc(levels.danger)}</th></tr></thead>
    <tbody>${rows}</tbody></table>`;
}

export function frostbiteHtml(frostbite, weather, unit) {
  if (!frostbite) return '';
  const { first, worst } = frostbite;
  const worse = worst.band.level > first.band.level
    ? ` At its worst (${clockAt(weather, worst.hour)}, feels like ${fmtTemp(worst.windChillC, unit)}) it's <strong>${worst.band.label}</strong>.` : '';
  return `<div class="card frost"><h2>Frostbite on bare skin</h2>
    <p>From <strong>${clockAt(weather, first.hour)}</strong>, with the wind, bare skin can freeze in <strong>${first.band.label}</strong> (feels like ${fmtTemp(first.windChillC, unit)}).${worse}</p>
    <p class="muted">Cover your face, hands and ears. Numb, white or waxy skin is a warning sign. Source: Environment Canada wind chill risk table.</p></div>`;
}

export function tentAdviceHtml(result, unit) {
  const coldest = Math.min(...result.air.worst);
  const advice = `<p>The coldest tent air in this forecast is about <strong>${fmtTemp(coldest, unit)}</strong>. Look for a sleeping bag with a <strong>comfort rating at or below that</strong>, and a pad of <strong>R 5 or more</strong> if it's below freezing.</p>`;
  const warns = result.warnings.map(w => `<p class="notice">${esc(w)}</p>`).join('');
  return `<div class="card"><h2>Gear check</h2>${advice}${warns}
    <p class="muted">Bag ratings (ISO 23537) assume a base layer, a hat and an insulated pad. The tent's own warmth is a rough guess.</p></div>`;
}

const SAFETY = {
  home: ['Never heat with a gas oven, a grill, a camp stove or a generator indoors.',
    'They make <strong>carbon monoxide</strong>, which you cannot see or smell, and it is a top cause of death in winter power outages. Run generators outside, at least 20 feet (6 m) from windows and doors (CDC).'],
  car: ['Keep the exhaust pipe clear of snow.',
    'A blocked pipe lets <strong>carbon monoxide</strong> into the cabin. Run the engine about 10 minutes each hour and crack a window for fresh air (CDC).'],
  tent: ['Never use a stove, lantern with a flame or heater inside a tent.',
    'They use up the oxygen and make <strong>carbon monoxide</strong> in a small, closed space. Cook outside or in the vestibule with the door open.'],
  outdoors: ['Wet clothes lose their warmth.',
    'Change out of anything damp, keep sweat down by opening layers while you work, and eat and drink to keep your body making heat.'],
};
export const safetyHtml = situation => `<div class="card warn"><h2>${SAFETY[situation][0]}</h2><p>${SAFETY[situation][1]}</p></div>`;
