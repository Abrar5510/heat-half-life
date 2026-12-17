// The JS ISO 11079 port must reproduce the reference solver (pythermalcomfort) on a grid of
// cold-weather cases. Oracle: test/oracle/iso11079.oracle.json, made by generate_iso11079_oracle.py.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { heatStorage, durationLimitedHours, minWalkSpeed } from '../src/engine/iso11079.js';

const oracle = JSON.parse(readFileSync(new URL('./oracle/iso11079.oracle.json', import.meta.url)));

test('matches the pythermalcomfort reference on every oracle case', () => {
  let compared = 0;
  for (const c of oracle) {
    for (const criterion of ['min', 'neutral']) {
      const expected = c[`dle_${criterion}`];
      const got = durationLimitedHours(
        heatStorage({ tdb: c.tdb, vr: c.vr, rh: c.rh, met: c.met, clo: c.clo, walkSp: c.walk, criterion }),
      );
      const label = `${criterion} @ ${JSON.stringify(c)}`;
      if (expected === null || expected < 0) {
        assert.ok(got === Infinity || got < 0, `expected no heat loss: ${label} (got ${got})`);
      } else {
        // reference stops iterating at |balance| <= 0.01 W/m²; allow 1% on the duration
        assert.ok(Math.abs(got - expected) / expected < 0.01, `${label}: got ${got}, expected ${expected}`);
      }
      compared += 1;
    }
  }
  assert.equal(compared, oracle.length * 2);
});

test('the pythermalcomfort docs example (−15 °C, 2 m/s, 2.8 clo) allows more than 8 hours', () => {
  const storage = heatStorage({ tdb: -15, vr: 2, rh: 55, met: 175 / 58.15, clo: 2.8, walkSp: 1.1, criterion: 'min' });
  assert.ok(durationLimitedHours(storage) > 8);
});

test('more clothing always means a longer exposure limit', () => {
  const hours = clo => durationLimitedHours(heatStorage({ tdb: -10, vr: 2, rh: 70, met: 1.2, clo, criterion: 'min' }));
  assert.ok(hours(1) < hours(1.5) && hours(1.5) < hours(2.5));
});

test('more wind always shortens the exposure limit', () => {
  const hours = vr => durationLimitedHours(heatStorage({ tdb: -10, vr, rh: 70, met: 1.2, clo: 1.5, criterion: 'min' }));
  assert.ok(hours(8) < hours(2) && hours(2) < hours(0.4));
});

test('the neutral criterion is stricter than the minimal one', () => {
  const run = criterion => durationLimitedHours(heatStorage({ tdb: -10, vr: 2, rh: 70, met: 1.2, clo: 1.5, criterion }));
  assert.ok(run('neutral') < run('min'));
});

test('minimum walking speed follows ISO: zero at rest, capped at 1.2 m/s', () => {
  assert.equal(minWalkSpeed(40), 0);
  assert.ok(Math.abs(minWalkSpeed(100) - 0.0052 * 42) < 1e-12);
  assert.equal(minWalkSpeed(1000), 1.2);
});

test('rejects an unknown criterion', () => {
  assert.throws(() => heatStorage({ tdb: 0, vr: 1, rh: 50, met: 1, clo: 1, criterion: 'bogus' }), /Unknown ISO criterion/);
});
