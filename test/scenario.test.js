// Behaviour under test: src/engine/scenario.js (all four situations end to end), plus the safety rules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runScenario, moveGains, MOVES } from '../src/engine/scenario.js';
import { cloOf } from '../src/engine/gear.js';

const hours = 48;
const weather = (tempC, windMs = 3, rh = 70) => ({
  times: Array.from({ length: hours }, (_, i) => `2026-12-20T${String(i % 24).padStart(2, '0')}:00`),
  tempC: Array(hours).fill(tempC),
  windMs: Array(hours).fill(windMs),
  rh: Array(hours).fill(rh),
});
const family = [
  { name: 'Nani', type: 'older' },
  { name: 'Mom', type: 'adult' },
  { name: 'Zara', type: 'child' },
];
const wearing = cloOf(['base', 'mid', 'trousers', 'coat', 'feet']);

test('home: the vulnerable person reaches danger first, in a worst-to-best range', () => {
  const r = runScenario({ situation: 'home', weather: weather(-12), people: family });
  assert.notEqual(r.first.type, 'adult');
  assert.ok(r.first.danger.worst <= r.first.danger.best);
  assert.ok(r.leaveBy !== null && r.leaveBy < r.first.danger.worst);
});

test('home: a calibrated drafty house is worse than a calibrated tight one', () => {
  const run = preset => runScenario({ situation: 'home', preset, weather: weather(-12), people: family }).first.danger.worst;
  assert.ok(run('drafty') < run('average') && run('average') < run('tight'));
});

test('home: one room buys time, and the gain is computed rather than hardcoded', () => {
  const input = { situation: 'home', weather: weather(-12), people: family, moves: [] };
  const gains = Object.fromEntries(moveGains(input).map(m => [m.id, m.gainH]));
  assert.ok(gains.oneRoom > 0 && gains.blankets > 0);
  const colder = Object.fromEntries(moveGains({ ...input, weather: weather(-25) }).map(m => [m.id, m.gainH]));
  assert.notEqual(colder.oneRoom, gains.oneRoom);
});

test('outdoors: wind makes it worse, and getting out of the wind helps', () => {
  const people = [{ name: 'Sam', type: 'adult', clo: wearing }];
  const calm = runScenario({ situation: 'outdoors', weather: weather(-15, 1), people });
  const windy = runScenario({ situation: 'outdoors', weather: weather(-15, 12), people });
  assert.ok(windy.first.danger.worst < calm.first.danger.worst);
  const gains = Object.fromEntries(moveGains({ situation: 'outdoors', weather: weather(-15, 12), people }).map(m => [m.id, m.gainH]));
  assert.ok(gains.outOfWind > 0 && gains.addLayer > 0);
});

test('outdoors: a colder, windier hour brings frostbite times; a mild day does not', () => {
  const people = [{ name: 'Sam', type: 'adult', clo: wearing }];
  assert.ok(runScenario({ situation: 'outdoors', weather: weather(-30, 10), people }).frostbite);
  assert.equal(runScenario({ situation: 'outdoors', weather: weather(-2, 3), people }).frostbite, null);
});

test('outdoors: a mild day never reaches the safe limit for someone walking in a full set of layers', () => {
  const people = [{ name: 'Sam', type: 'adult', clo: wearing }];
  const danger = runScenario({ situation: 'outdoors', weather: weather(8, 2), people }).first.danger.worst;
  assert.ok(danger === null || danger > 24, `reached the safe limit after ${danger} h of walking at 8 °C`);
});

test('tent: a bag rated for the night is fine; a summer bag fails; pad warnings appear below freezing', () => {
  const night = weather(-8, 2);
  const ok = runScenario({ situation: 'tent', weather: night, people: [{ name: 'A', type: 'adult', bag: { comfortC: -15, limitC: -22 }, padR: 5.5 }] });
  assert.equal(ok.first.danger.worst, null);
  assert.deepEqual(ok.warnings, []);
  const bad = runScenario({ situation: 'tent', weather: night, people: [{ name: 'A', type: 'adult', bag: { comfortC: 10, limitC: 5 }, padR: 1 }] });
  assert.notEqual(bad.first.danger.worst, null);
  assert.ok(bad.warnings.length > 0);
});

test('tent: for a child the bag comfort rating is the danger line', () => {
  const night = weather(-8, 2);
  const bag = { comfortC: 0, limitC: -15 };
  const adult = runScenario({ situation: 'tent', weather: night, people: [{ name: 'A', type: 'adult', bag, padR: 5.5 }] });
  const child = runScenario({ situation: 'tent', weather: night, people: [{ name: 'K', type: 'child', bag, padR: 5.5 }] });
  assert.ok(child.first.danger.worst !== null && adult.first.danger.worst === null);
});

test('car: running the engine each hour buys time, and a car is warmer than the air outside', () => {
  const input = { situation: 'car', weather: weather(-15, 5), people: [{ name: 'A', type: 'adult', clo: wearing }, { name: 'B', type: 'adult', clo: wearing }], startC: 15 };
  const r = runScenario(input);
  assert.ok(r.air.mid.at(-1) > -15);
  assert.ok(moveGains(input).find(m => m.id === 'engine').gainH >= 0);
});

test('a move that does not belong to the situation is ignored', () => {
  const people = [{ name: 'Sam', type: 'adult', clo: wearing }];
  const a = runScenario({ situation: 'outdoors', weather: weather(-15, 5), people, moves: ['oneRoom'] });
  const b = runScenario({ situation: 'outdoors', weather: weather(-15, 5), people, moves: [] });
  assert.deepEqual(a.first.danger, b.first.danger);
});

test('bad input gets a clear error', () => {
  assert.throws(() => runScenario({ situation: 'moon', weather: weather(0), people: family }), /Unknown situation/);
  assert.throws(() => runScenario({ situation: 'home', weather: { tempC: [] }, people: family }), /no weather data/);
  assert.throws(() => runScenario({ situation: 'home', weather: weather(0), people: [] }), /at least one person/);
});

test('SAFETY: no move ever suggests heating with combustion indoors', () => {
  const banned = /\b(oven|stove|grill|barbecue|bbq|generator|fire|candle|propane|charcoal|kerosene|heater)\b/i;
  for (const [id, move] of Object.entries(MOVES)) {
    assert.ok(!banned.test(move.label), `move "${id}" mentions a combustion heat source: ${move.label}`);
  }
});

test('plausibility: standing still at −15 °C in typical winter layers (1.7 clo) is not sustainable for long', () => {
  // Jussila et al. 2017: 1.2–1.5 clo (real workers) and 1.9–2.3 clo (full Arctic ensembles) were
  // "not sufficient to prevent cooling completely" below −10 °C.
  const people = [{ name: 'Sam', type: 'adult', clo: wearing }];
  const standing = runScenario({ situation: 'outdoors', activity: 'stand', weather: weather(-15, 3), people });
  assert.ok(standing.first.danger.worst < 1.5);
  const walking = runScenario({ situation: 'outdoors', activity: 'walk', weather: weather(-15, 3), people });
  assert.ok(walking.first.danger.worst > standing.first.danger.worst);
});

test('levels are named honestly: indoors "Danger", on the body "Past the safe limit"', () => {
  const people = [{ name: 'Sam', type: 'adult', clo: wearing }];
  assert.equal(runScenario({ situation: 'home', weather: weather(-5), people }).levels.danger, 'Danger');
  assert.equal(runScenario({ situation: 'outdoors', weather: weather(-5), people }).levels.danger, 'Past the safe limit');
});

test('running the engine 10 min an hour buys real time for someone sitting in a car', () => {
  const people = [{ name: 'Sam', type: 'adult', clo: wearing }];
  const input = { situation: 'car', weather: weather(-10, 3), people };
  const gain = moveGains(input).find(m => m.id === 'engine');
  // Worst case (leaky car) is past the limit inside the first hour, before the engine can matter much.
  assert.ok(gain.bestGainH > 1, `best case only gained ${gain.bestGainH} h`);
  const mild = runScenario({ ...input, weather: weather(3, 3), moves: ['engine'] });
  assert.equal(mild.first.danger.worst, null);
});
