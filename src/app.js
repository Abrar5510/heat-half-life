// Heat Half-Life: state, steps, events and rendering. The physics lives in src/engine/; this file wires it to the page.
// Flow: where → who → cold → result, one question per screen. The step lives in the URL hash so Back works.

import { runScenario, moveGains, ACTIVITIES, INDOOR_BANDS } from './engine/scenario.js';
import { SHELTERS, SHELTER_ACTIVITY_MET, bodyHeatW, calibrateTau, tauFromReadings } from './engine/shelter.js';
import { roadHazards, leavePlan } from './engine/leave.js';
import { cloOf, CLOTHING, BAG_EXAMPLES, PAD_EXAMPLES } from './engine/gear.js';
import { fetchNow, fetchPlan, fetchReplay, geocode, flatWeather, cutHours, resumeClock, CALM_MS, WINDY_MS } from './weather.js';
import { toDisp, fromDisp, fmtTemp, windText, hourLabel, dur, esc } from './ui/format.js';
import { drawChart } from './ui/chart.js';
import { heroHtml, homeHeroHtml, readingsHtml, groupHtml, summaryHtml, frostbiteHtml, tentAdviceHtml, safetyHtml } from './ui/views.js';
import { peopleHtml, clothingHtml } from './ui/setup.js';
import { ACTIONS, todoHtml } from './ui/actions.js';
import { windChillC } from './engine/windchill.js';

const THERMOMETER_STEP_C = { F: 0.56, C: 1 }; // a typical whole-degree thermometer
const HOUR_MS = 3600e3;
const TICK_MS = 1000;
const SAVE_KEY = 'hhl-saved-plan';
const CHIP_TEMPS_C = [0, -6.7, -17.8, -28.9]; // 32, 20, 0 and -20 °F
const SAVED_FIELDS = ['weather', 'situation', 'unit', 'people', 'clothing', 'activity', 'startC', 'preset', 'calibrations', 'readings'];
const LIVE_MODES = ['now', 'manual']; // the clock runs in real time; a replay or a trip stays still
const READING_EVERY_MIN = 30;
const SAME_READING_MIN = 10; // a reading this close in time to another replaces it
const TITLE = document.title;
const STEPS = ['where', 'who', 'cold', 'result'];
const START_C = { home: 20, car: 18, tent: null, outdoors: 20 };
const SHORT_NAME = { adult: 'Adult', child: 'Child', older: 'Older adult', chronic: 'Ill' };

const defaultBag = BAG_EXAMPLES[1];
const newPerson = (name, type = 'adult') => ({ name, type, bagId: defaultBag.id, bag: { comfortC: defaultBag.comfortC, limitC: defaultBag.limitC }, padId: 'foam' });
const EXAMPLE_FAMILY = [newPerson('Nani', 'older'), newPerson('Mom'), newPerson('Dad'), newPerson('Zara', 'child')];

// 911 in the Americas (only some US carriers pass 112 on); 112 elsewhere, which mobile networks route locally.
const CALL_HREF = /^(America|US|Canada)\/|Honolulu/.test(Intl.DateTimeFormat().resolvedOptions().timeZone) ? 'tel:911' : 'tel:112';

function initialPlanStart() {
  const d = new Date(Date.now() + 3 * 24 * HOUR_MS);
  return `${d.toISOString().slice(0, 10)}T18:00`;
}

let state = {
  step: 'where',
  mode: 'now', // now | plan | manual (typed temperature) | replay
  situation: 'home',
  unit: 'F',
  place: null, // { place, lat, lon }
  planStart: initialPlanStart(),
  weather: null,
  clockStart: 0, // when the answer first appeared: the model starts from how things are at that moment
  people: [newPerson('You')],
  ownPeople: null, // your list, kept aside while the example family is on screen
  clothing: CLOTHING.filter(g => g.on).map(g => g.id),
  activity: 'stand', // stuck, not hiking: assuming movement would overstate the time left
  startC: 20,
  preset: 'average',
  calibrations: {},
  readings: [], // home: thermostat readings with the heat off, [{ at (ms), c }], oldest first
  done: [], // ticked "do this now" steps
  manualC: null,
  windy: false,
  travelMin: 30,
};
let lastResult = null;

const $ = sel => document.querySelector(sel);
const show = (el, on) => { el.hidden = !on; };

function setState(patch, { people = false } = {}) {
  state = { ...state, ...patch };
  if (people) renderSetup();
  render();
}

// ---------- steps ----------
/** Move to a step, with a history entry so the phone's Back button goes back one step. */
function go(step, { push = true } = {}) {
  const target = step === 'result' && !state.weather ? 'cold' : step;
  if (push && location.hash !== `#${target}`) history.pushState(null, '', `#${target}`);
  setState({ step: target });
  window.scrollTo(0, 0);
  document.querySelector(`[data-step="${target}"] h1`)?.focus({ preventScroll: true });
}

// ---------- engine input ----------
const bagOf = p => (p.bagId === 'custom' ? p.bag : BAG_EXAMPLES.find(b => b.id === p.bagId) ?? p.bag);
const padOf = p => PAD_EXAMPLES.find(x => x.id === p.padId)?.r ?? 2;

const bodyHeatOf = (people, situation) => people.reduce((sum, p) => sum + bodyHeatW(p.type, SHELTER_ACTIVITY_MET[situation]), 0);

/** Home: the house's own cooling from the readings. fit is null until there are two readings that make sense. */
function homeMeasure(s = state) {
  if (s.readings.length < 2 || !s.weather) return { fit: null, error: '' };
  const last = s.weather.tempC.length - 1;
  const hourIndex = at => Math.min(Math.max(Math.floor(hourOf(at)), 0), last); // before hour 0: use hour 0
  const span = s.weather.tempC.slice(hourIndex(s.readings[0].at), hourIndex(s.readings.at(-1).at) + 1);
  try {
    const fit = tauFromReadings(s.readings, {
      tOut: span.reduce((a, b) => a + b, 0) / span.length, gainW: bodyHeatOf(s.people, 'home'),
      ua: SHELTERS.home.ua, resolution: THERMOMETER_STEP_C[s.unit],
    });
    return { fit, error: '' };
  } catch (err) {
    return { fit: null, error: err.message };
  }
}

function engineInput(s = state, measure = homeMeasure(s)) {
  const clo = cloOf(s.clothing);
  const home = s.situation === 'home';
  return {
    situation: s.situation, weather: s.weather, activity: s.situation === 'outdoors' ? s.activity : undefined,
    moves: ACTIONS[s.situation].filter(a => a.move && s.done.includes(a.id)).map(a => a.move),
    startC: (home ? s.readings.at(-1)?.c : undefined) ?? s.startC ?? undefined,
    preset: s.preset, tauRange: home ? measure.fit?.range ?? null : s.calibrations[s.situation]?.range ?? null,
    people: s.people.map(p => ({ name: p.name.trim() || 'Someone', type: p.type, clo, bag: bagOf(p), padR: padOf(p) })),
  };
}

/** Hours since the answer appeared. Only counts in real time; a replay or a future trip stays still.
 *  ponytail: forecast hours stay aligned to the top of the hour, up to 59 min off the live clock; fine for hour-scale answers. */
function elapsedHours() {
  if (!state.clockStart || !LIVE_MODES.includes(state.mode)) return 0;
  return Math.max(0, (Date.now() - state.clockStart) / HOUR_MS);
}

/** Now on the model's clock (frozen for a replay or a trip), and a time in ms as model hours. */
const nowMs = () => state.clockStart + elapsedHours() * HOUR_MS;
const hourOf = at => (at - state.clockStart) / HOUR_MS;
const isoPlus = (iso, ms) => new Date(Date.parse(`${iso}:00Z`) + ms).toISOString().slice(0, 16);

// ---------- weather ----------
let latestRequest = 0; // only the newest request may change the page

function showWeather(weather) {
  setStatus('', false);
  // Live: hour 0 is this minute, not the top of the hour, so clock times match the countdown.
  // ponytail: the device's minutes; off for a place in a half-hour time zone that isn't the device's.
  const origin = `${weather.times[0].slice(0, 13)}:${String(new Date().getMinutes()).padStart(2, '0')}`;
  setState({ weather: LIVE_MODES.includes(state.mode) ? { ...weather, origin } : weather, clockStart: Date.now() });
  go('result');
}

async function loadWeather() {
  const request = ++latestRequest;
  setStatus('Loading the weather…', false);
  try {
    let weather;
    if (state.mode === 'replay') weather = await fetchReplay();
    else weather = state.mode === 'plan' ? await fetchPlan(state.place, state.planStart) : await fetchNow(state.place);
    if (request !== latestRequest) return;
    showWeather(weather);
  } catch (err) {
    if (request !== latestRequest) return;
    const saved = err.offline ? readSaved() : null;
    if (saved) return openSaved(saved, err.message);
    setStatus(err.offline ? `${err.message} Tap a temperature instead: that works with no signal.` : err.message, true);
    if (state.step !== 'cold') go('cold');
  }
}

/** No signal needed: one temperature, typed or tapped. */
function useTemperature(tempC) {
  latestRequest++; // a forecast still on its way must not replace this
  switchMode('manual', { manualC: tempC });
  showWeather(flatWeather(tempC, state.windy ? WINDY_MS : CALM_MS));
}

/** Change mode, swapping the example family in or out. */
function switchMode(mode, patch = {}) {
  let { people, ownPeople } = state;
  if (mode === 'replay' && state.mode !== 'replay') [people, ownPeople] = [EXAMPLE_FAMILY, people];
  if (mode !== 'replay' && state.mode === 'replay') [people, ownPeople] = [ownPeople ?? people, null];
  const readings = mode === 'replay' || state.mode === 'replay' ? [] : state.readings; // readings belong to the house, not the weather
  setState({ ...patch, mode, people, ownPeople, weather: null, done: [], readings }, { people: true });
}

function openSaved(saved, why) {
  latestRequest++;
  const { mode, clockStart, expired } = resumeClock(saved);
  if (expired) {
    setStatus(`${why ? `${why} ` : ''}The forecast in your saved plan has run out. Tap a temperature instead: that works with no signal.`, true);
    return go('cold');
  }
  setState({ ...Object.fromEntries(SAVED_FIELDS.map(k => [k, saved[k]])), mode, clockStart }, { people: true });
  fillSettings();
  go('result');
  setStatus(`${why ? `${why} ` : ''}Showing the plan you saved on ${new Date(saved.savedAt).toLocaleString()}.`, true);
}

/** The saved plan (forecast and setup), for when there's no signal. null if none or unreadable. */
function readSaved() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
    return saved && SAVED_FIELDS.every(k => k in saved) && saved.weather?.tempC?.length ? saved : null;
  } catch {
    return null;
  }
}

/** Put the form fields back in step with the state (after a restore or a situation change). */
function fillSettings() {
  $('#start').value = state.startC === null ? '' : Math.round(toDisp(state.startC, state.unit));
  $('#preset').value = state.preset;
  $('#activity').value = state.activity;
}

function savePlan() {
  if (!state.weather) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ savedAt: Date.now(), clockStart: state.clockStart, mode: state.mode, ...Object.fromEntries(SAVED_FIELDS.map(k => [k, state[k]])) }));
    $('#save-msg').textContent = 'Saved. It opens if you have no signal.';
    show($('#open-saved'), true);
  } catch {
    $('#save-msg').textContent = "Couldn't save here (private browsing or storage is full).";
  }
}

function setStatus(text, isError) {
  const el = $('#status');
  el.textContent = text;
  el.classList.toggle('error', isError);
}

async function lookUpCity(name) {
  setStatus('Looking up the place…', false);
  try {
    const place = await geocode(name);
    switchMode(state.mode === 'plan' ? 'plan' : 'now', { place });
    await loadWeather();
  } catch (err) {
    setStatus(err.message, true);
  }
}

function useMyLocation() {
  if (!navigator.geolocation) return setStatus("This browser can't share a location. Type a city instead.", true);
  setStatus('Asking for your location…', false);
  navigator.geolocation.getCurrentPosition(
    pos => {
      switchMode(state.mode === 'plan' ? 'plan' : 'now', { place: { place: 'Your location', lat: pos.coords.latitude, lon: pos.coords.longitude } });
      loadWeather();
    },
    () => setStatus("Couldn't get your location. Type a city, or tap a temperature.", true),
    { timeout: 10000 },
  );
}

// ---------- calibration ----------
function calibrate() {
  const read = id => parseFloat($(id).value);
  const [t1, t2, minutes, out] = [read('#cal-t1'), read('#cal-t2'), read('#cal-min'), read('#cal-out')];
  if ([t1, t2, minutes, out].some(Number.isNaN)) return setCalMessage('Fill in all four boxes first.');
  try {
    const calibration = calibrateTau({
      t1: fromDisp(t1, state.unit), t2: fromDisp(t2, state.unit), minutes, tOut: fromDisp(out, state.unit),
      gainW: bodyHeatOf(state.people, state.situation),
      ua: SHELTERS[state.situation].ua, resolution: THERMOMETER_STEP_C[state.unit],
    });
    setCalMessage('');
    setState({ calibrations: { ...state.calibrations, [state.situation]: calibration }, startC: fromDisp(t2, state.unit) });
    $('#start').value = Math.round(t2 * 10) / 10;
  } catch (err) {
    setCalMessage(err.message);
  }
}
const setCalMessage = text => { $('#cal-msg').textContent = text; };

// ---------- readings (home) ----------
/** Add a thermostat reading. A reading taken now restarts a live model at this minute, from this temperature. */
function addReading(c, minutesAgo) {
  if (!state.weather) return;
  const at = nowMs() - minutesAgo * 60000;
  const kept = state.readings.filter(r => Math.abs(r.at - at) >= SAME_READING_MIN * 60000);
  const readings = [...kept, { at, c }].sort((a, b) => a.at - b.at);
  setState({ readings, ...(minutesAgo === 0 ? restartAtNow() : {}) });
}

/** Live: drop the forecast hours already gone and make this minute hour 0. Elsewhere time stands still. */
function restartAtNow() {
  if (!LIVE_MODES.includes(state.mode)) return {};
  const elapsed = elapsedHours();
  const gone = Math.min(Math.floor(elapsed), state.weather.times.length - 1);
  const origin = isoPlus(state.weather.origin ?? state.weather.times[0], elapsed * HOUR_MS);
  return { weather: { ...cutHours(state.weather, gone), origin }, clockStart: Date.now() };
}

function readingDue() {
  const last = state.readings.at(-1);
  return state.situation === 'home' && LIVE_MODES.includes(state.mode) && Boolean(last)
    && Date.now() >= last.at + READING_EVERY_MIN * 60000;
}

function renderReadings({ fit, error }) {
  const last = state.readings.at(-1);
  const nextAt = LIVE_MODES.includes(state.mode) && last ? { at: last.at + READING_EVERY_MIN * 60000, due: readingDue() } : null;
  const { status, list, next } = readingsHtml({ readings: state.readings, weather: state.weather, unit: state.unit, fit, error, nextAt, hourOf });
  $('#reading-status').innerHTML = status;
  $('#reading-list').innerHTML = list;
  $('#reading-next').innerHTML = next;
  $('#readings').classList.toggle('due', Boolean(nextAt?.due));
  document.title = nextAt?.due ? `⏰ Reading due · ${TITLE}` : TITLE;
}

// ---------- render ----------
function renderChips() {
  $('#chips').innerHTML = CHIP_TEMPS_C.map(c =>
    `<button type="button" data-temp="${c}" aria-pressed="${state.mode === 'manual' && state.manualC === c}">${fmtTemp(c, state.unit)}</button>`).join('');
}

function renderSetup() {
  $('#people').innerHTML = peopleHtml(state);
  $('#clothing').innerHTML = clothingHtml(state);
}

const CHART = { outside: '#6f8aa3', inside: '#9fd3ff' };

function chartSpec(result) {
  const { weather, unit } = state;
  const outside = { values: weather.tempC, color: CHART.outside, width: 1.6, dash: [5, 4] };
  const label = h => hourLabel(weather, h);
  if (result.situation === 'outdoors') {
    const feels = weather.tempC.map((t, i) => windChillC(t, weather.windMs[i] * 3.6));
    return { hours: result.hours, range: null, lines: [outside, { values: feels, color: CHART.inside, width: 2.4 }], bands: [], unit, hourLabel: label };
  }
  const bands = result.situation === 'home' ? INDOOR_BANDS : result.situation === 'tent' ? bagBands(result) : [];
  const air = result.air;
  return {
    hours: result.hours, range: { worst: air.worst, best: air.best },
    lines: [outside, { values: air.mid, color: CHART.inside, width: 2.6 }], bands, unit, hourLabel: label,
  };
}

function bagBands(result) {
  const person = state.people.find(p => (p.name.trim() || 'Someone') === result.first.name) ?? state.people[0];
  const bag = bagOf(person);
  return [{ c: bag.comfortC, label: `${result.first.name}’s bag comfort` }, { c: bag.limitC, label: 'bag limit' }];
}

function legendHtml(situation) {
  const inside = { home: 'inside the house', car: 'inside the car', tent: 'inside the tent' }[situation];
  if (situation === 'outdoors') return '<span class="key out"></span> air <span class="key mid"></span> feels like (with wind)';
  return `<span class="key mid"></span> ${inside} <span class="key range"></span> best to worst case <span class="key out"></span> outside <span class="key band"></span> danger lines`;
}

function render() {
  const { situation, unit, step } = state;
  document.body.dataset.situation = situation;
  document.querySelectorAll('.step').forEach(el => show(el, el.dataset.step === step));
  $('#unit').textContent = `°${unit === 'F' ? 'C' : 'F'}`;
  document.querySelectorAll('.unit-label').forEach(el => { el.textContent = `°${unit}`; });
  document.querySelectorAll('[data-situations]').forEach(el => show(el, el.dataset.situations.split(' ').includes(situation)));
  document.querySelectorAll('[data-mode]').forEach(el => show(el, el.dataset.mode.split(' ').includes(state.mode)));
  document.querySelectorAll('.tile').forEach(t => t.setAttribute('aria-pressed', String(t.dataset.situation === situation && Boolean(state.weather))));
  const home = situation === 'home';
  show($('#preset-row'), home);
  show($('#readings'), home && state.mode !== 'plan');
  $('#preset').disabled = home ? Boolean(homeMeasure().fit) : Boolean(state.calibrations[situation]);
  $('#h-todo').textContent = home ? 'What buys time' : 'Do this now';
  $('#todo-hint').textContent = home ? 'Tap what you have done. The verdict updates.' : 'Tick each step. Watch the clock.';
  $('#planning').setAttribute('aria-pressed', String(state.mode === 'plan'));
  $('#planning').textContent = state.mode === 'plan' ? 'Not a trip? Use right now' : 'Planning a trip? Pick a date';
  $('#who-next').textContent = state.weather ? 'Show my clock' : 'Next';
  renderChips();
  $('#cal-reset').hidden = !state.calibrations[situation];
  renderCalibration();
  if (state.weather && step === 'result') renderResults();
}

function renderCalibration() {
  const c = state.calibrations[state.situation];
  if (!c) {
    if ($('#cal-msg').textContent.startsWith('Measured')) setCalMessage('');
    return;
  }
  const [lo, hi] = c.range;
  const wide = hi / lo > 3 ? ' Wide range: wait longer between readings to narrow it.' : '';
  setCalMessage(`Measured: it cools with a time constant of about ${Math.round(c.tau * 10) / 10} h (${Math.round(lo * 10) / 10} to ${Math.round(hi * 10) / 10} h).${wide}`);
}

function renderResults() {
  const measure = homeMeasure();
  const input = engineInput(state, measure);
  let result;
  try {
    result = runScenario(input);
  } catch (err) {
    return setStatus(err.message, true);
  }
  lastResult = result;
  const { weather, unit, mode } = state;
  const elapsed = elapsedHours();
  $('#summary').innerHTML = summaryHtml({ situation: state.situation, people: state.people, weather, unit });
  if (result.situation === 'home') {
    const plan = leavePlan({ dangerH: result.first.danger.worst, travelH: state.travelMin / 60, roads: roadHazards(weather) });
    $('#hero').innerHTML = homeHeroHtml({ result, plan, weather, unit, mode, elapsed, travelMin: state.travelMin, callHref: CALL_HREF, measured: Boolean(measure.fit) });
    renderReadings(measure);
  } else {
    $('#hero').innerHTML = heroHtml({ result, weather, unit, mode, elapsed, callHref: CALL_HREF });
  }
  const gains = moveGains(input).filter(g => !(g.id === 'keepMoving' && state.activity === 'walk')); // already walking
  $('#todo').innerHTML = todoHtml({ situation: state.situation, done: state.done, gains, windowHours: result.hours });
  $('#group').innerHTML = groupHtml(result, elapsed);
  show($('#group').closest('section'), result.people.length > 1); // one person: the verdict already says it
  $('#extra').innerHTML = result.situation === 'tent' ? tentAdviceHtml(result, unit) : frostbiteHtml(result.frostbite, weather, unit);
  $('#safety').innerHTML = safetyHtml(result.situation);
  $('#legend').innerHTML = legendHtml(result.situation);
  $('#chart-title').textContent = `The next ${result.hours} hours`;
  $('#wx-summary').textContent = `${weather.place}. Coldest hour ${fmtTemp(Math.min(...weather.tempC), unit)}, strongest wind ${windText(Math.max(...weather.windMs), unit)}.`;
  drawChart($('#chart'), chartSpec(result));
}

/** Count every live time down, without rebuilding the page (that would drop focus and redraw the chart). */
function tick() {
  if (state.step !== 'result' || !state.weather) return;
  const elapsed = elapsedHours();
  if (!elapsed) return;
  if (readingDue() !== $('#readings').classList.contains('due')) {
    if (readingDue()) navigator.vibrate?.([200, 100, 200]);
    return render();
  }
  let crossed = false; // a deadline just passed: the verdict changes, so rebuild
  document.querySelectorAll('[data-h]').forEach(el => {
    const text = dur(Math.max(0, Number(el.dataset.h) - elapsed), true);
    if (text === 'now' && el.textContent !== 'now') crossed = true;
    if (el.textContent !== text) el.textContent = text;
  });
  if (crossed) render();
}

/** After a ticked step: show how much time it bought, right on the clock. */
function flashGain(before) {
  const after = lastResult?.first.danger.worst;
  if (before === undefined || after === undefined) return;
  const gained = before === null ? 0 : after === null ? Infinity : after - before;
  if (Math.abs(gained) < 0.05) return;
  const text = gained === Infinity ? 'Safe now' : `${gained > 0 ? '+' : '−'}${dur(Math.abs(gained), true)}`;
  const card = $('#hero .hero-card');
  card?.insertAdjacentHTML('beforeend', `<span class="gain-pop ${gained > 0 ? 'up' : 'down'}" aria-hidden="true">${esc(text)}</span>`);
  card?.classList.add('bumped');
}

// ---------- events ----------
function bind() {
  document.addEventListener('click', e => {
    const goTo = e.target.closest('[data-go]');
    if (goTo) {
      e.preventDefault();
      go(goTo.dataset.go);
    }
    if (e.target.closest('[data-open="signs"]')) $('#signs').showModal();
  });
  window.addEventListener('popstate', () => {
    const step = location.hash.slice(1);
    go(STEPS.includes(step) ? step : 'where', { push: false });
  });
  document.querySelectorAll('.tile').forEach(t => t.addEventListener('click', () => {
    const situation = t.dataset.situation;
    if (state.mode === 'replay') switchMode('now'); // leaving the example: your own people, your own weather
    if (situation !== state.situation) setState({ situation, done: [], startC: START_C[situation] }, { people: true });
    fillSettings();
    go(state.weather ? 'result' : 'who');
  }));
  $('#who-next').addEventListener('click', () => go(state.weather ? 'result' : 'cold'));
  document.querySelectorAll('[data-add]').forEach(b => b.addEventListener('click', () => {
    const type = b.dataset.add;
    const base = SHORT_NAME[type];
    const same = state.people.filter(p => p.name.startsWith(base)).length;
    setState({ people: [...state.people, newPerson(same ? `${base} ${same + 1}` : base, type)] }, { people: true });
  }));
  $('#unit').addEventListener('click', () => {
    const next = state.unit === 'F' ? 'C' : 'F';
    for (const id of ['#start', '#temp', '#cal-t1', '#cal-t2', '#cal-out', '#reading-c']) {
      const v = parseFloat($(id).value);
      if (!Number.isNaN(v)) $(id).value = Math.round(toDisp(fromDisp(v, state.unit), next) * 10) / 10;
    }
    setState({ unit: next }, { people: true });
  });
  $('#city-form').addEventListener('submit', e => {
    e.preventDefault();
    const q = $('#city').value.trim();
    if (q) lookUpCity(q);
  });
  $('#chips').addEventListener('click', e => {
    const c = e.target.closest('[data-temp]')?.dataset.temp;
    if (c === undefined) return;
    $('#temp').value = Math.round(toDisp(Number(c), state.unit));
    useTemperature(Number(c));
  });
  $('#temp-form').addEventListener('submit', e => {
    e.preventDefault();
    const v = parseFloat($('#temp').value);
    if (Number.isNaN(v)) return setStatus('Type a number, or tap one of the temperatures.', true);
    useTemperature(fromDisp(v, state.unit));
  });
  $('#windy').addEventListener('change', e => setState({ windy: e.target.checked }));
  $('#planning').addEventListener('click', () => {
    latestRequest++;
    switchMode(state.mode === 'plan' ? 'now' : 'plan');
    setStatus(state.mode === 'plan' ? 'Pick when the trip starts, then a place.' : '', false);
  });
  $('#replay').addEventListener('click', () => {
    switchMode('replay', { situation: 'home', startC: START_C.home });
    fillSettings();
    loadWeather();
  });
  $('#open-saved').addEventListener('click', () => openSaved(readSaved()));
  $('#todo').addEventListener('change', e => {
    const id = e.target.dataset.step;
    if (!id) return;
    const before = lastResult?.first.danger.worst;
    setState({ done: e.target.checked ? [...state.done, id] : state.done.filter(d => d !== id) });
    flashGain(before);
    $(`[data-step="${id}"]`)?.focus(); // the list was rebuilt; keep keyboard focus on the box
  });
  $('#locate').addEventListener('click', useMyLocation);
  $('#save').addEventListener('click', savePlan);
  $('#plan-start').addEventListener('change', e => {
    if (!e.target.value) return;
    setState({ planStart: `${e.target.value.slice(0, 13)}:00` });
    if (state.place) loadWeather();
  });
  $('#start').addEventListener('change', e => {
    const v = parseFloat(e.target.value);
    setState({ startC: Number.isNaN(v) ? null : fromDisp(v, state.unit) });
  });
  $('#preset').addEventListener('change', e => setState({ preset: e.target.value }));
  $('#activity').addEventListener('change', e => setState({ activity: e.target.value }));
  $('#calibrate').addEventListener('click', calibrate);
  $('#cal-reset').addEventListener('click', () => { setCalMessage(''); setState({ calibrations: { ...state.calibrations, [state.situation]: null } }); });
  $('#reading-form').addEventListener('submit', e => {
    e.preventDefault();
    const c = fromDisp(parseFloat($('#reading-c').value), state.unit);
    if (!(c > -40 && c < 40)) return setStatus('Type the temperature your thermostat shows.', true);
    setStatus('', false);
    addReading(c, Number($('#reading-when').value));
    $('#reading-c').value = '';
    $('#reading-when').value = '0';
  });
  $('#reading-list').addEventListener('click', e => {
    const i = e.target.closest('[data-remove-reading]')?.dataset.removeReading;
    if (i !== undefined) setState({ readings: state.readings.filter((_, j) => j !== Number(i)) });
  });
  $('#people').addEventListener('change', onPersonChange);
  $('#people').addEventListener('click', e => {
    const i = e.target.closest('[data-remove]')?.dataset.remove;
    if (i !== undefined) setState({ people: state.people.filter((_, j) => j !== Number(i)) }, { people: true });
  });
  $('#clothing').addEventListener('change', e => {
    const id = e.target.dataset.cloth;
    if (!id) return;
    setState({ clothing: e.target.checked ? [...state.clothing, id] : state.clothing.filter(c => c !== id) });
  });
  $('#hero').addEventListener('change', e => {
    const v = parseFloat(e.target.value);
    if (e.target.id === 'travel' && !Number.isNaN(v) && v >= 0) setState({ travelMin: v });
  });
  window.addEventListener('resize', () => state.weather && state.step === 'result' && drawChart($('#chart'), chartSpec(lastResult)));
}

const patchPerson = (i, patch) => state.people.map((p, j) => (j === i ? { ...p, ...patch } : p));

// Names change on "change" (not every key), so the list isn't rebuilt under the cursor.
function onPersonChange(e) {
  const { i, f } = e.target.dataset;
  const idx = Number(i);
  const v = e.target.value;
  if (f === 'name') setState({ people: patchPerson(idx, { name: v }) });
  else if (f === 'type') setState({ people: patchPerson(idx, { type: v }) });
  else if (f === 'padId') setState({ people: patchPerson(idx, { padId: v }) });
  else if (f === 'bagId') {
    const ex = BAG_EXAMPLES.find(b => b.id === v);
    setState({ people: patchPerson(idx, { bagId: v, bag: ex ? { comfortC: ex.comfortC, limitC: ex.limitC } : state.people[idx].bag }) }, { people: true });
  } else if (f === 'comfort' || f === 'limit') {
    const n = parseFloat(v);
    if (Number.isNaN(n)) return;
    const key = f === 'comfort' ? 'comfortC' : 'limitC';
    setState({ people: patchPerson(idx, { bag: { ...state.people[idx].bag, [key]: fromDisp(n, state.unit) } }) });
  }
}

// ---------- start ----------
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {}); // offline is a bonus, never an error
document.querySelectorAll('.js-call').forEach(a => { a.href = CALL_HREF; });
bind();
$('#plan-start').value = state.planStart;
$('#activity').innerHTML = Object.entries(ACTIVITIES).map(([id, a]) => `<option value="${id}" ${id === state.activity ? 'selected' : ''}>${esc(a.label)}</option>`).join('');
history.replaceState(null, '', '#where'); // a fresh visit always starts at the first question
renderSetup();
render();
show($('#open-saved'), Boolean(readSaved()));
setInterval(tick, TICK_MS);
document.fonts.ready.then(() => state.weather && state.step === 'result' && render()); // the chart is canvas: redraw once the font is in
