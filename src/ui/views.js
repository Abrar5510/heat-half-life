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

export function heroHtml({ result, weather, unit, mode, elapsed, callHref }) {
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
    <p class="means">${esc(means)}</p></div>`;
}

const sameTime = (a, b) => (a === null || b === null ? a === b : Math.abs(a - b) < 1 / 60);
const joinNames = names => (names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} & ${names.at(-1)}`);

/** Who is at risk first: people with the same time share one row ("Nani & Zara  6h 26m"). */
export function groupHtml(result, elapsed) {
  const groups = [];
  for (const p of result.people) {
    const last = groups.at(-1);
    if (last && sameTime(last.p.danger.worst, p.danger.worst)) last.names.push(p.name);
    else groups.push({ p, names: [p.name] });
  }
  return groups.map(({ p, names }) => `<li class="lvl-${levelOf(p.danger.worst, elapsed)}">
      <span>${esc(joinNames(names))}</span>
      <b>${timeLeft(p.danger.worst, elapsed, result.hours)}</b><small>${p.danger.worst === null ? 'stays safe' : 'to danger'}</small>
    </li>`).join('');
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

// ---------- home: one verdict ----------
// The house gives a deadline; the forecast says when the roads are bad. The verdict is the decision
// (stay, leave by a time, leave now, or buy time), with the reason in one line under it.

const HAZARD = { snow: 'snowing', ice: 'freezing rain', dark: 'dark and below freezing' };
const DARK_LINE = '<p class="sub">It will be dark and below freezing on the way: drive slowly, roads may be icy.</p>';

/** "Mon 8:37 AM" → { day: "Mon", time: "8:37 AM" }, so the big clock stays short. */
function clockParts(weather, h) {
  const [day, ...rest] = clockAt(weather, h).split(' ');
  return { day, time: rest.join(' ') };
}

/** Inside now, and how fast it drops this hour (middle case), measured or guessed. */
function insideHtml({ air }, unit, measured) {
  const dropC = air.mid[0] - air.mid[1];
  const perHour = unit === 'F' ? dropC * 1.8 : dropC;
  const rate = perHour < 0.05 ? 'holding steady' : `dropping <strong>${perHour.toFixed(1)}°${unit}</strong> an hour`;
  const how = measured ? 'measured from your readings' : 'a guess until you add readings';
  return `<p class="inside">Inside <strong>${fmtTemp(air.mid[0], unit)}</strong>, ${rate} <small>${how}</small></p>`;
}

function verdict(tone, label, big, lines) {
  return { tone, body: `<p class="label">${label}</p><p class="clock verdict">${big}</p>${lines.filter(Boolean).join('')}` };
}

function homeVerdict({ result, plan, weather, unit, elapsed }) {
  const { first, hours } = result;
  const at = h => clockAt(weather, h);
  const line = fmtTemp(first.lines.danger, unit);
  const hits = `${esc(first.name)} ${first.name === 'You' ? 'hit' : 'hits'} the danger line (${line})`;
  const dangerLeft = first.danger.worst === null ? null : first.danger.worst - elapsed;

  if (dangerLeft !== null && dangerLeft <= 0) {
    return verdict('danger', 'Already past the danger line', 'Now', ['<p class="sub"><strong>Get everyone somewhere warm now.</strong></p>']);
  }
  if (plan.kind === 'stay') {
    return verdict('safe', 'Your house holds', 'Stay', [
      `<p class="sub">Nobody reaches the danger line (${line}) in the next ${hours} h.</p>`,
      '<p class="sub">Forecasts change. Keep adding readings.</p>']);
  }
  if (plan.kind === 'roadsBad') {
    return verdict('danger', 'Roads stay bad until after the danger line', 'Buy time', [
      `<p class="sub">It's ${HAZARD[plan.cause]} now, and ${hits} about <strong>${at(first.danger.worst)}</strong>.</p>`,
      '<p class="sub">Do the steps below now. Call for help early if anyone can\'t get warm.</p>']);
  }
  if (plan.kind === 'now' || plan.at - elapsed <= 0) {
    const why = plan.cause ? `It's ${HAZARD[plan.cause]} from ${at(plan.causeAt)}.` : `${hits} in about ${timeLeft(first.danger.worst, elapsed, hours)}.`;
    return verdict('danger', 'No time to wait', 'Leave now', [`<p class="sub">${why}</p>`, plan.dark ? DARK_LINE : '']);
  }
  const { day, time } = clockParts(weather, plan.at);
  const left = plan.at - elapsed;
  return verdict(left <= 3 ? 'danger' : left <= 12 ? 'warn' : 'ok', 'Leave by', time, [
    `<p class="sub">${day}, <span data-h="${plan.at}">${dur(left, true)}</span> from now.</p>`,
    plan.cause
      ? `<p class="sub">The house holds until about ${at(first.danger.worst)}, but it's <strong>${HAZARD[plan.cause]}</strong> from ${at(plan.causeAt)}.</p>`
      : `<p class="sub">${hits} about <strong>${at(first.danger.worst)}</strong>, worst case.</p>`,
    plan.from - elapsed > 0 ? `<p class="sub">Not before <strong>${at(plan.from)}</strong>: it's ${HAZARD[plan.waitFor]} until then.</p>` : '',
    plan.dark ? DARK_LINE : '',
  ]);
}

export function homeHeroHtml({ result, plan, weather, unit, mode, elapsed, travelMin, callHref, measured }) {
  const { tone, body } = homeVerdict({ result, plan, weather, unit, elapsed });
  const past = result.first.danger.worst !== null && result.first.danger.worst - elapsed <= 0;
  const call = past ? `<a class="call-big" href="${callHref}">Call emergency services</a>` : '';
  const roads = weather.isDay ? 'Bad roads = snow, freezing rain, or dark below freezing (rough guess).' : 'No forecast, so the roads aren\'t checked.';
  return `<div class="hero-card lvl-${tone}">${modePill(mode, weather)}
    ${insideHtml(result, unit, measured)}
    ${body}${call}
    <p class="trip">Trip to somewhere warm <input id="travel" type="number" min="0" max="600" step="5" value="${travelMin}" aria-label="Minutes to reach somewhere warm"> min</p>
    <p class="means">${esc(roads)}</p></div>`;
}

// ---------- home: readings ----------

/** Status line and the list of readings. `hourOf` turns a reading time (ms) into model hours for clockAt. */
export function readingsHtml({ readings, weather, unit, fit, error, nextAt, hourOf }) {
  const list = readings.map((r, i) => `<li>${clockAt(weather, hourOf(r.at)).replace(/^\w+ /, '')} <b>${fmtTemp(r.c, unit)}</b>
    <button type="button" class="x" data-remove-reading="${i}" aria-label="Remove this reading">×</button></li>`).join('');
  let status;
  if (error) status = `<span class="err">${esc(error)}</span>`;
  else if (!readings.length) status = 'Read an indoor thermometer (or a battery-powered thermostat) with the heat off. Add what it was set to when the power went out too (pick when). Two readings measure your own house.';
  else if (!fit) status = 'Add one more, at least 30 minutes apart. What it was set to when the power went out counts.';
  else status = `Measured from ${readings.length} readings over ${dur((readings.at(-1).at - readings[0].at) / 3600e3)}. Each new one makes it more exact.`;
  const next = nextAt === null ? '' : nextAt.due
    ? '<p class="next due"><strong>Time for a new reading.</strong></p>'
    : `<p class="next">Next reading at <strong>${clockAt(weather, hourOf(nextAt.at)).replace(/^\w+ /, '')}</strong></p>`;
  return { status, list, next };
}
