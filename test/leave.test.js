// Behaviour under test: src/engine/leave.js (which hours are bad for driving, and the stay-or-leave decision).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roadHazards, leavePlan } from '../src/engine/leave.js';

const fine = n => Array(n).fill(null);

test('road hazards: freezing rain, snow, and dark below freezing are bad; a cold, dry day is not', () => {
  const weather = {
    tempC: [-5, -5, -5, -5, 2],
    isDay: [1, 1, 1, 0, 0],
    snowCm: [0, 0.8, 0, 0, 0],
    code: [66, 3, 0, 0, 0],
  };
  assert.deepEqual(roadHazards(weather), ['ice', 'snow', null, 'dark', null]);
});

test('road hazards: a typed-in temperature has no forecast, so no hour is marked', () => {
  assert.deepEqual(roadHazards({ tempC: [-20, -20] }), [null, null]);
});

test('stay when nobody reaches the danger line', () => {
  assert.deepEqual(leavePlan({ dangerH: null, travelH: 0.5, roads: fine(48) }), { kind: 'stay' });
});

test('clear roads: leave by the danger time minus the trip', () => {
  const plan = leavePlan({ dangerH: 10, travelH: 0.5, roads: fine(48) });
  assert.equal(plan.kind, 'leave');
  assert.equal(plan.at, 9.5);
  assert.equal(plan.cause, null);
  assert.equal(plan.from, 0);
});

test('the roads close before the house does: leave before the snow starts, not at the house deadline', () => {
  const roads = fine(48);
  for (let h = 5; h < 20; h++) roads[h] = 'snow';
  const plan = leavePlan({ dangerH: 12, travelH: 0.5, roads });
  assert.equal(plan.kind, 'leave');
  assert.equal(plan.at, 4.5); // arrive as the snow starts at hour 5
  assert.equal(plan.cause, 'snow');
  assert.equal(plan.causeAt, 5);
  assert.ok(plan.at < plan.latest);
});

test('dark now, light later: leave in the light, and not before it', () => {
  const roads = fine(48);
  for (let h = 0; h < 7; h++) roads[h] = 'dark';
  const plan = leavePlan({ dangerH: 9, travelH: 0.5, roads });
  assert.equal(plan.kind, 'leave');
  assert.equal(plan.at, 8.5);
  assert.equal(plan.from, 7);
  assert.equal(plan.waitFor, 'dark');
});

test('roads bad from now until past the deadline: buy time instead', () => {
  const roads = fine(48);
  for (let h = 0; h < 10; h++) roads[h] = 'snow';
  assert.deepEqual(leavePlan({ dangerH: 6, travelH: 0.5, roads }), { kind: 'roadsBad', latest: 5.5, cause: 'snow' });
});

test('dark and freezing until past the deadline, but dry: leave anyway, flagged as dark', () => {
  const roads = fine(48);
  for (let h = 0; h < 12; h++) roads[h] = 'dark';
  const plan = leavePlan({ dangerH: 6, travelH: 0.5, roads });
  assert.equal(plan.kind, 'leave');
  assert.equal(plan.at, 5.5);
  assert.equal(plan.dark, true);
});

test('snow, then dark past the deadline: wait out the snow, then go in the dark', () => {
  const roads = fine(48);
  for (let h = 0; h < 3; h++) roads[h] = 'snow';
  for (let h = 3; h < 12; h++) roads[h] = 'dark';
  const plan = leavePlan({ dangerH: 8, travelH: 0.5, roads });
  assert.equal(plan.kind, 'leave');
  assert.equal(plan.from, 3);
  assert.equal(plan.waitFor, 'snow');
  assert.equal(plan.dark, true);
});

test('no time left: leave now', () => {
  assert.equal(leavePlan({ dangerH: 0.4, travelH: 0.5, roads: fine(48) }).kind, 'now');
  const roads = fine(48);
  for (let h = 1; h < 10; h++) roads[h] = 'ice';
  const icy = leavePlan({ dangerH: 6, travelH: 1, roads }); // ice from hour 1, and the trip takes an hour
  assert.equal(icy.kind, 'now');
  assert.equal(icy.cause, 'ice');
});
