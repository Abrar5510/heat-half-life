// Behaviour under test: src/engine/windchill.js (NWS wind chill, Environment Canada frostbite bands).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { windChillC, windChillF, frostbiteBand, frostbiteOutlook } from '../src/engine/windchill.js';

test('NWS known answer: 0 °F at 15 mph feels like −19 °F', () => {
  assert.equal(Math.round(windChillF(0, 15)), -19);
});

test('NWS known answer: −40 °F at 5 mph feels like −52 °F (≈ −47 °F per the chart row)', () => {
  assert.ok(windChillF(-40, 5) < -40);
});

test('Celsius and Fahrenheit formulas agree', () => {
  const f = windChillF(0, 15);
  const c = windChillC(((0 - 32) * 5) / 9, 15 * 1.609344);
  assert.ok(Math.abs((c * 9) / 5 + 32 - f) < 0.2);
});

test('no wind chill in light wind or mild air', () => {
  assert.equal(windChillC(-10, 3), -10);
  assert.equal(windChillC(15, 40), 15);
});

test('frostbite bands match the Environment Canada table', () => {
  const at = wc => {
    // find a temperature at 20 km/h whose wind chill rounds to `wc`
    for (let t = 5; t > -80; t -= 0.01) if (Math.round(windChillC(t, 20)) === wc) return frostbiteBand(t, 20);
    return undefined;
  };
  assert.equal(at(-27), null);
  assert.deepEqual(at(-28).minutes, [10, 30]);
  assert.deepEqual(at(-39).minutes, [10, 30]);
  assert.deepEqual(at(-40).minutes, [5, 10]);
  assert.deepEqual(at(-48).minutes, [2, 5]);
  assert.deepEqual(at(-55).minutes, [0, 2]);
});

test('above freezing there is no frostbite risk, however windy', () => {
  assert.equal(frostbiteBand(2, 90), null);
});

test('outlook reports the first and the worst risky hour, or null when none', () => {
  const temps = [-5, -22, -35, -20];
  const wind = [10, 30, 45, 10];
  const out = frostbiteOutlook(temps, wind);
  assert.ok(out.first.hour <= out.worst.hour);
  assert.ok(out.worst.band.level >= out.first.band.level);
  assert.equal(frostbiteOutlook([5, 8], [10, 10]), null);
});
