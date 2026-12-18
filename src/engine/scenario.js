// One scenario in, one countdown out. Four situations share the same idea (heat in minus heat out
// gives the time to a danger line); only the model behind the line changes:
//   home      indoor air against WHO / UK Cold Weather Plan bands          (shelter model)
//   tent      tent air against the sleeping bag's ISO 23537 label ratings  (shelter model + gear)
//   car       cabin air → the person's body, ISO 11079                     (shelter model + body model)
//   outdoors  the weather → the person's body, ISO 11079, plus frostbite   (body model)
// Every result is a range (worst to best), because the inputs are never exact.

import { SHELTERS, SHELTER_ACTIVITY_MET, bodyHeatW, shelterParams, simulate, hourlyMeans, crossing } from './shelter.js';
import { bodyTimes } from './body.js';
import { frostbiteOutlook } from './windchill.js';
import { EXTRA_LAYER_CLO, CLO_UNCERTAINTY, padWarnings } from './gear.js';

export const PERSON_TYPES = {
  adult: { label: 'Healthy adult or teen', vulnerable: false },
  older: { label: 'Older adult', vulnerable: true },
  child: { label: 'Infant or child', vulnerable: true },
  chronic: { label: 'Person with a chronic illness', vulnerable: true },
};

/** Indoor air lines (°C). WHO 2018: 18 °C safe minimum, higher may be needed for vulnerable groups.
 *  UK Cold Weather Plan: 16 °C breathing risk, 9–12 °C heart strain, 5 °C high hypothermia risk. */
export const HOME_LINES = {
  healthy: { caution: 16, danger: 5 },
  vulnerable: { caution: 18, danger: 12 },
};
export const INDOOR_BANDS = [
  { c: 18, label: 'WHO safe minimum' },
  { c: 16, label: 'Breathing risk' },
  { c: 12, label: 'Heart strain' },
  { c: 5, label: 'High hypothermia risk' },
];

/** Activity outdoors or in a car (ASHRAE 55 met values and walking speeds). */
export const ACTIVITIES = {
  sit: { label: 'Sitting or resting', met: 1.0, walkSp: 0 },
  stand: { label: 'Standing around', met: 1.2, walkSp: 0 },
  walk: { label: 'Walking', met: 2.0, walkSp: 0.9 },
};

export const MOVES = {
  oneRoom: { situations: ['home'], label: 'Everyone in one room, doors shut' },
  blankets: { situations: ['home'], label: 'Blankets over the windows' },
  engine: { situations: ['car'], label: 'Run the engine 10 min each hour, exhaust clear (rough guess)' },
  addLayer: { situations: ['car', 'outdoors'], label: 'Add one more layer' },
  outOfWind: { situations: ['outdoors'], label: 'Get out of the wind' },
  keepMoving: { situations: ['outdoors'], label: 'Keep moving (walk)' },
};

const DEFAULT_START_C = { home: 20, car: 18 };
const DEFAULT_ACTIVITY = { car: 'sit', outdoors: 'walk', home: 'sit', tent: 'sit' };

/** What the two levels are called. Indoors they are health lines; on the body they are ISO 11079's limits,
 *  which are conservative engineering limits, well before hypothermia. */
export const LEVEL_NAMES = {
  home: { caution: 'Getting too cold', danger: 'Danger' },
  tent: { caution: 'Below bag comfort', danger: 'Below bag limit' },
  car: { caution: 'Getting cold', danger: 'Past the safe limit' },
  outdoors: { caution: 'Getting cold', danger: 'Past the safe limit' },
};
const orderKey = h => (h === null ? Infinity : h);

function validate({ situation, weather, people }) {
  if (!SHELTERS[situation] && situation !== 'outdoors') throw new Error(`Unknown situation: ${situation}`);
  if (!weather?.tempC?.length) throw new Error('There is no weather data yet.');
  if (!people?.length) throw new Error('Add at least one person.');
  const n = weather.tempC.length;
  if (weather.windMs.length !== n || weather.rh.length !== n) throw new Error('The weather data is incomplete.');
}

/** Worst-, best- and middle-case air temperature (hour boundaries) inside the shelter. */
function shelterAir(input, moves) {
  const { situation, weather, people, preset = 'average', tauRange = null } = input;
  const params = shelterParams(situation, moves);
  const met = SHELTER_ACTIVITY_MET[situation];
  const gainW = people.reduce((sum, p) => sum + bodyHeatW(p.type, met), 0);
  const [tauLo, tauHi] = (tauRange ?? SHELTERS[situation].presets[preset] ?? SHELTERS[situation].presets.average)
    .map(t => t * params.tauScale);
  const start = input.startC ?? DEFAULT_START_C[situation] ?? weather.tempC[0] + gainW / params.ua;
  const run = tau => ({ start, outdoor: weather.tempC, tau, ua: params.ua, gainW, reheatTo: params.reheatTo });
  const sim = tau => simulate(run(tau));
  return {
    worst: sim(tauLo), best: sim(tauHi), mid: sim(Math.sqrt(tauLo * tauHi)),
    means: { worst: hourlyMeans(run(tauLo)), best: hourlyMeans(run(tauHi)) },
  };
}

function homePerson(person, air) {
  const lines = PERSON_TYPES[person.type].vulnerable ? HOME_LINES.vulnerable : HOME_LINES.healthy;
  return {
    caution: { worst: crossing(air.worst, lines.caution), best: crossing(air.best, lines.caution) },
    danger: { worst: crossing(air.worst, lines.danger), best: crossing(air.best, lines.danger) },
    lines,
  };
}

function tentPerson(person, air) {
  const bag = person.bag ?? { comfortC: 0, limitC: -6 };
  const vulnerable = PERSON_TYPES[person.type].vulnerable;
  const comfort = { worst: crossing(air.worst, bag.comfortC), best: crossing(air.best, bag.comfortC) };
  const limit = { worst: crossing(air.worst, bag.limitC), best: crossing(air.best, bag.limitC) };
  // Ratings are for a healthy adult; for vulnerable people the comfort rating is the danger line.
  return { caution: comfort, danger: vulnerable ? comfort : limit, lines: { caution: bag.comfortC, danger: vulnerable ? bag.comfortC : bag.limitC } };
}

function bodyPerson(person, { airWorst, airBest, wind, rh, activity, extraClo }) {
  const clo = person.clo + extraClo;
  const common = { windMs: wind, rh, met: activity.met, walkSp: activity.walkSp, vulnerable: PERSON_TYPES[person.type].vulnerable };
  const worst = bodyTimes({ ...common, airC: airWorst, clo: clo * (1 - CLO_UNCERTAINTY) });
  const best = bodyTimes({ ...common, airC: airBest, clo: clo * (1 + CLO_UNCERTAINTY) });
  return {
    caution: { worst: worst.caution, best: best.caution },
    danger: { worst: worst.danger, best: best.danger },
  };
}

export function runScenario(input) {
  validate(input);
  const { situation, weather, people, travelMin = 30 } = input;
  const moves = (input.moves ?? []).filter(id => MOVES[id]?.situations.includes(situation));
  const hours = weather.tempC.length;
  const activity = moves.includes('keepMoving')
    ? ACTIVITIES.walk
    : ACTIVITIES[input.activity ?? DEFAULT_ACTIVITY[situation]];
  const wind = moves.includes('outOfWind') ? weather.windMs.map(() => 0) : weather.windMs;
  const extraClo = moves.includes('addLayer') ? EXTRA_LAYER_CLO : 0;

  const air = situation === 'outdoors' ? null : shelterAir(input, moves);
  const rows = people.map(person => {
    let result;
    if (situation === 'home') result = homePerson(person, air);
    else if (situation === 'tent') result = tentPerson(person, air);
    else if (situation === 'car') {
      result = bodyPerson(person, { airWorst: air.means.worst, airBest: air.means.best, wind: wind.map(() => 0), rh: weather.rh, activity, extraClo });
    } else {
      result = bodyPerson(person, { airWorst: weather.tempC, airBest: weather.tempC, wind, rh: weather.rh, activity, extraClo });
    }
    return { name: person.name, type: person.type, ...result };
  });
  rows.sort((a, b) => orderKey(a.danger.worst) - orderKey(b.danger.worst) || orderKey(a.caution.worst) - orderKey(b.caution.worst));

  const first = rows[0];
  const leaveBy = situation === 'home' && first.danger.worst !== null ? first.danger.worst - travelMin / 60 : null;
  const windKmh = wind.map(w => w * 3.6);
  const frostbite = situation === 'outdoors' ? frostbiteOutlook(weather.tempC, windKmh) : null;
  const warnings = situation === 'tent' ? tentWarnings(people, air) : [];
  return { situation, hours, air, people: rows, first, leaveBy, frostbite, warnings, activity, levels: LEVEL_NAMES[situation] };
}

function tentWarnings(people, air) {
  const minAir = Math.min(...air.worst);
  const lowestPad = Math.min(...people.map(p => p.padR ?? 2));
  return padWarnings(lowestPad, minAir);
}

/** For each move available here: how many hours it adds to the first danger time, in the worst and best case. */
export function moveGains(input) {
  const active = new Set(input.moves ?? []);
  const firstDanger = ids => {
    const { worst, best } = runScenario({ ...input, moves: ids }).first.danger;
    return { worst: orderKey(worst), best: orderKey(best) };
  };
  const difference = (a, b) => (Number.isNaN(a - b) ? 0 : a - b); // never − never = no change
  return Object.entries(MOVES)
    .filter(([, m]) => m.situations.includes(input.situation))
    .map(([id, m]) => {
      const without = [...active].filter(x => x !== id);
      const [after, before] = [firstDanger([...without, id]), firstDanger(without)];
      return { id, label: m.label, on: active.has(id), gainH: difference(after.worst, before.worst), bestGainH: difference(after.best, before.best) };
    });
}
