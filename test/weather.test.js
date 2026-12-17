// Behaviour under test: src/weather.js parsing and slicing (the network calls are checked in the browser).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHourly, sliceFrom, checkPlanStart } from '../src/weather.js';

const hourly = n => ({
  hourly: {
    time: Array.from({ length: n }, (_, i) => `2026-12-20T${String(i % 24).padStart(2, '0')}:00`),
    temperature_2m: Array(n).fill(-5),
    relative_humidity_2m: Array(n).fill(80),
    wind_speed_10m: Array(n).fill(4),
  },
});

test('parses an Open-Meteo hourly block into aligned arrays', () => {
  const w = parseHourly(hourly(5), 'Somewhere');
  assert.equal(w.place, 'Somewhere');
  assert.equal(w.tempC.length, 5);
  assert.equal(w.windMs[0], 4);
});

test('rejects missing, mismatched and null data with a message a person can act on', () => {
  assert.throws(() => parseHourly({}, 'x'), /unexpected/);
  const gap = hourly(4);
  gap.hourly.temperature_2m[2] = null;
  assert.throws(() => parseHourly(gap, 'x'), /incomplete/);
  const short = hourly(4);
  short.hourly.wind_speed_10m.pop();
  assert.throws(() => parseHourly(short, 'x'), /incomplete/);
});

test('slices from the chosen hour and refuses a window that runs past the forecast', () => {
  const w = parseHourly(hourly(48), 'x');
  const cut = sliceFrom(w, '2026-12-20T10:00', 6);
  assert.equal(cut.times[0], '2026-12-20T10:00');
  assert.equal(cut.tempC.length, 6);
  assert.throws(() => sliceFrom(w, '2026-12-20T10:00', 100), /doesn't reach/);
  assert.throws(() => sliceFrom(w, '2030-01-01T00:00', 6), /outside the forecast/);
});

test('plan start dates: today and next week are fine; the past and too far ahead get a plain message', () => {
  const now = new Date('2026-12-17T12:00:00Z');
  assert.doesNotThrow(() => checkPlanStart('2026-12-17T18:00', now));
  assert.doesNotThrow(() => checkPlanStart('2026-12-30T18:00', now));
  assert.throws(() => checkPlanStart('2026-12-10T18:00', now), /already passed/);
  assert.throws(() => checkPlanStart('2027-03-01T18:00', now), /two weeks ahead/);
  assert.throws(() => checkPlanStart('', now), /Pick a start/);
});
