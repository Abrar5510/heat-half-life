// Behaviour under test: src/engine/shelter.js (cooling physics, calibration, moves). No earlier test file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simulate, crossing, calibrateTau, tauFromReadings, shelterParams, bodyHeatW, SHELTERS } from '../src/engine/shelter.js';

test('after one time constant with no heat gain, the gap to outdoors shrinks to 1/e', () => {
  const temps = simulate({ start: 20, outdoor: Array(30).fill(0), tau: 30, ua: 200, gainW: 0 });
  assert.ok(Math.abs(temps[30] - 20 / Math.E) < 1e-9);
});

test('body heat lifts the equilibrium by gain / UA', () => {
  const temps = simulate({ start: 0, outdoor: Array(2000).fill(0), tau: 30, ua: 200, gainW: 400 });
  assert.ok(Math.abs(temps.at(-1) - 2) < 1e-6);
});

test('crossing interpolates inside the hour, and reports already-below and never', () => {
  assert.equal(crossing([20, 10, 0], 15), 0.5);
  assert.equal(crossing([10, 9], 15), 0);
  assert.equal(crossing([20, 19], 5), null);
});

test('calibration recovers the time constant that produced the readings', () => {
  const t2 = simulate({ start: 20, outdoor: [0, 0], tau: 12, ua: 200, gainW: 0 })[2];
  const cal = calibrateTau({ t1: 20, t2, minutes: 120, tOut: 0, gainW: 0, ua: 200, resolution: 0 });
  assert.ok(Math.abs(cal.tau - 12) < 1e-9);
});

test('calibration range widens with a coarser thermometer and always contains the estimate', () => {
  const args = { t1: 20, t2: 19.5, minutes: 60, tOut: -10, gainW: 0, ua: 200 };
  const fine = calibrateTau({ ...args, resolution: 0.1 });
  const coarse = calibrateTau({ ...args, resolution: 1 });
  assert.ok(coarse.range[1] - coarse.range[0] > fine.range[1] - fine.range[0]);
  assert.ok(coarse.range[0] <= coarse.tau && coarse.tau <= coarse.range[1]);
});

test('calibration refuses impossible readings with a clear message', () => {
  const base = { t1: 18, minutes: 60, tOut: 0, gainW: 0, ua: 200 };
  assert.throws(() => calibrateTau({ ...base, t2: 19 }), /did not drop/);
  assert.throws(() => calibrateTau({ ...base, t2: 17, minutes: 0 }), /more than 0 minutes/);
  assert.throws(() => calibrateTau({ ...base, t2: -1 }), /already as cold/);
});

test('one room keeps tau the same but cuts heat loss to a quarter', () => {
  const base = shelterParams('home', []);
  const one = shelterParams('home', ['oneRoom']);
  assert.equal(one.ua, base.ua * 0.25);
  assert.equal(one.tauScale, base.tauScale);
});

test('moves for another situation are ignored', () => {
  assert.deepEqual(shelterParams('car', ['oneRoom']), shelterParams('car', []));
});

test('body heat is derived from ASHRAE met values: a resting adult is about 105 W, a sleeper about 73 W', () => {
  assert.ok(Math.abs(bodyHeatW('adult', 1.0) - 104.67) < 0.1);
  assert.ok(Math.abs(bodyHeatW('adult', 0.7) - 73.3) < 0.1);
  assert.ok(bodyHeatW('child', 1.0) < bodyHeatW('adult', 1.0));
});

test('every situation has a preset time-constant range with worst below best', () => {
  for (const s of Object.values(SHELTERS)) {
    for (const [lo, hi] of Object.values(s.presets)) assert.ok(lo > 0 && lo < hi);
  }
});

test('readings: the earliest and latest set the measurement, in any order; one reading is not enough', () => {
  const args = { tOut: 0, gainW: 0, ua: 200, resolution: 0.5 };
  const t2 = 20 * Math.exp(-2 / 30); // a house with tau = 30 h, read 2 h apart
  const hour = 3600e3;
  const readings = [{ at: 2 * hour, c: t2 }, { at: 0, c: 20 }, { at: hour, c: 19.9 }];
  const fit = tauFromReadings(readings, args);
  assert.ok(Math.abs(fit.tau - 30) < 1e-6);
  assert.ok(fit.range[0] <= 30 && 30 <= fit.range[1]);
  assert.equal(tauFromReadings([{ at: 0, c: 20 }], args), null);
  const later = tauFromReadings([...readings, { at: 4 * hour, c: 20 * Math.exp(-4 / 30) }], args);
  assert.ok(later.range[1] - later.range[0] < fit.range[1] - fit.range[0], 'a longer gap narrows the range');
});
