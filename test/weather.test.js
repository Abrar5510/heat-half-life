// Behaviour under test: src/weather.js parsing and slicing (the network calls are checked in the browser).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHourly, sliceFrom, cutHours, checkPlanStart, flatWeather, NOW_HOURS, resumeClock } from '../src/weather.js';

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

test('flatWeather holds one temperature, hour by hour, from the current local hour', () => {
  const w = flatWeather(-10, 4, new Date(2026, 11, 18, 21, 40));
  assert.equal(w.times[0], '2026-12-18T21:00');
  assert.equal(w.times[3], '2026-12-19T00:00');
  assert.equal(w.times.length, NOW_HOURS);
  assert.ok([w.tempC, w.windMs, w.rh].every(a => a.length === NOW_HOURS));
  assert.ok(w.tempC.every(t => t === -10));
});

test('road fields come through when present, are skipped when not, and stay in step when cut', () => {
  const json = hourly(6);
  Object.assign(json.hourly, { is_day: [0, 0, 1, 1, 1, 0], snowfall: [1, 0, 0, 0, 0, 0], weather_code: [73, 0, 0, 0, 0, 66] });
  const w = parseHourly(json, 'x');
  assert.deepEqual(w.isDay, [0, 0, 1, 1, 1, 0]);
  const cut = cutHours({ ...w, origin: '2026-12-20T00:40' }, 2);
  assert.deepEqual(cut.code, [0, 0, 0, 66]);
  assert.equal(cut.tempC.length, 4);
  assert.equal(cut.origin, '2026-12-20T00:40');
  assert.equal(parseHourly(hourly(6), 'x').isDay, undefined);
});

test('a saved plan keeps counting from when it was made, and expires with its forecast', () => {
  const HOUR = 3600e3;
  const weather = flatWeather(-10); // 72 hours
  const madeAt = Date.UTC(2026, 11, 20, 12);
  const live = { mode: 'now', clockStart: madeAt, savedAt: madeAt + 5000, weather };
  assert.deepEqual(resumeClock(live, madeAt + 30 * HOUR), { mode: 'now', clockStart: madeAt, expired: false });
  assert.equal(resumeClock(live, madeAt + 72 * HOUR).expired, true);
  const { clockStart, ...older } = live; // saved before clockStart was stored
  assert.equal(resumeClock(older, madeAt + HOUR).clockStart, live.savedAt);
});

test('a saved trip waits for its start, then counts from it', () => {
  const HOUR = 3600e3;
  const weather = flatWeather(-10);
  const start = new Date(weather.times[0]).getTime();
  const trip = { mode: 'plan', clockStart: start - 90 * HOUR, savedAt: start - 90 * HOUR, weather };
  assert.equal(resumeClock(trip, start - HOUR).mode, 'plan');
  assert.deepEqual(resumeClock(trip, start + 2 * HOUR), { mode: 'now', clockStart: start, expired: false });
});
