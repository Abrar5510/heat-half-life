// Heat Half-Life: state, events and rendering. The physics lives in src/engine/; this file wires it to the page.

import { runScenario, moveGains, ACTIVITIES, INDOOR_BANDS } from './engine/scenario.js';
import { SHELTERS, SHELTER_ACTIVITY_MET, bodyHeatW, calibrateTau } from './engine/shelter.js';
import { cloOf, CLOTHING, BAG_EXAMPLES, PAD_EXAMPLES } from './engine/gear.js';
import { fetchNow, fetchPlan, fetchReplay, geocode, PLAN_HOURS } from './weather.js';
import { toDisp, fromDisp, fmtTemp, windText, hourLabel, esc } from './ui/format.js';
import { drawChart } from './ui/chart.js';
import { heroHtml, movesHtml, groupHtml, frostbiteHtml, tentAdviceHtml, safetyHtml } from './ui/views.js';
import { peopleHtml, clothingHtml } from './ui/setup.js';
import { windChillC } from './engine/windchill.js';

const THERMOMETER_STEP_C = { F: 0.56, C: 1 }; // a typical whole-degree thermometer
const HOUR_MS = 3600e3;
const SAVE_KEY = 'hhl-saved-plan';
const SAVED_FIELDS = ['weather', 'situation', 'unit', 'people', 'clothing', 'activity', 'startC', 'preset', 'calibrations'];

const defaultBag = BAG_EXAMPLES[1];
const newPerson = (name, type = 'adult') => ({ name, type, bagId: defaultBag.id, bag: { comfortC: defaultBag.comfortC, limitC: defaultBag.limitC }, padId: 'foam' });

function initialPlanStart() {
  const d = new Date(Date.now() + 3 * 24 * HOUR_MS);
  return `${d.toISOString().slice(0, 10)}T18:00`;
}

let state = {
  mode: 'replay', // replay | now | plan
  situation: 'home',
  unit: 'F',
  place: null, // { place, lat, lon }
  planStart: initialPlanStart(),
  weather: null,
  people: [newPerson('Nani', 'older'), newPerson('Mom'), newPerson('Dad'), newPerson('Zara', 'child')],
  clothing: CLOTHING.filter(g => g.on).map(g => g.id),
  activity: 'walk',
  startC: 20,
  preset: 'average',
  calibrations: {},
  moves: [],
  travelMin: 30,
  loading: false,
};

const $ = sel => document.querySelector(sel);
const show = (el, on) => { el.hidden = !on; };

function setState(patch, { people = false } = {}) {
  state = { ...state, ...patch };
  if (people) renderSetup();
  render();
}

// ---------- engine input ----------
const bagOf = p => (p.bagId === 'custom' ? p.bag : BAG_EXAMPLES.find(b => b.id === p.bagId) ?? p.bag);
const padOf = p => PAD_EXAMPLES.find(x => x.id === p.padId)?.r ?? 2;

function engineInput(s = state) {
  const clo = cloOf(s.clothing);
  return {
    situation: s.situation, weather: s.weather, activity: s.situation === 'outdoors' ? s.activity : undefined, moves: s.moves, travelMin: s.travelMin,
    startC: s.startC ?? undefined,
    preset: s.preset, tauRange: s.calibrations[s.situation]?.range ?? null,
    people: s.people.map(p => ({ name: p.name.trim() || 'Someone', type: p.type, clo, bag: bagOf(p), padR: padOf(p) })),
  };
}

// ---------- weather ----------
let latestRequest = 0; // only the newest request may change the page

async function loadWeather() {
  const request = ++latestRequest;
  setStatus('Loading the weather…', false);
  try {
    let weather;
    if (state.mode === 'replay') weather = await fetchReplay();
    else {
      if (!state.place) throw new Error('Type a city and press Go, or use your location.');
      weather = state.mode === 'now' ? await fetchNow(state.place) : await fetchPlan(state.place, state.planStart);
    }
    if (request !== latestRequest) return;
    setStatus('', false);
    setState({ weather, moves: [] });
  } catch (err) {
    if (request !== latestRequest) return;
    const saved = err.offline ? readSaved() : null;
    if (!saved) return setStatus(err.message, true);
    setState(Object.fromEntries(SAVED_FIELDS.map(k => [k, saved[k]])), { people: true });
    fillSettings();
    setStatus(`${err.message} Showing the plan you saved on ${new Date(saved.savedAt).toLocaleString()}.`, true);
  }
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

/** Put the form fields back in step with the state (after restoring a saved plan). */
function fillSettings() {
  $('#start').value = state.startC === null ? '' : Math.round(toDisp(state.startC, state.unit));
  $('#preset').value = state.preset;
  $('#activity').value = state.activity;
}

function savePlan() {
  if (!state.weather) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ savedAt: Date.now(), ...Object.fromEntries(SAVED_FIELDS.map(k => [k, state[k]])) }));
    $('#save-msg').textContent = ' Saved. It will open if you have no signal.';
  } catch {
    $('#save-msg').textContent = " Couldn't save here (private browsing or storage is full).";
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
    state = { ...state, place: await geocode(name) };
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
      state = { ...state, place: { place: 'Your location', lat: pos.coords.latitude, lon: pos.coords.longitude } };
      loadWeather();
    },
    () => setStatus("Couldn't get your location. Type a city instead.", true),
    { timeout: 10000 },
  );
}

// ---------- calibration ----------
function calibrate() {
  const read = id => parseFloat($(id).value);
  const [t1, t2, minutes, out] = [read('#cal-t1'), read('#cal-t2'), read('#cal-min'), read('#cal-out')];
  if ([t1, t2, minutes, out].some(Number.isNaN)) return setCalMessage('Fill in all four boxes first.');
  const input = engineInput();
  const met = SHELTER_ACTIVITY_MET[state.situation];
  try {
    const calibration = calibrateTau({
      t1: fromDisp(t1, state.unit), t2: fromDisp(t2, state.unit), minutes, tOut: fromDisp(out, state.unit),
      gainW: input.people.reduce((sum, p) => sum + bodyHeatW(p.type, met), 0),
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

// ---------- render ----------
function renderSetup() {
  $('#people').innerHTML = peopleHtml(state);
  $('#clothing').innerHTML = clothingHtml(state);
}

function chartSpec(result) {
  const { weather, unit } = { weather: state.weather, unit: state.unit };
  const outside = { values: weather.tempC, color: '#6b87a0', width: 1.6, dash: [5, 4] };
  const label = h => hourLabel(weather, h);
  if (result.situation === 'outdoors') {
    const feels = weather.tempC.map((t, i) => windChillC(t, weather.windMs[i] * 3.6));
    return { hours: result.hours, range: null, lines: [outside, { values: feels, color: '#102a43', width: 2.4 }], bands: [], unit, hourLabel: label };
  }
  const bands = result.situation === 'home' ? INDOOR_BANDS
    : result.situation === 'tent' ? bagBands(result) : [];
  const air = result.air;
  return {
    hours: result.hours, range: { worst: air.worst, best: air.best },
    lines: [outside, { values: air.mid, color: '#102a43', width: 2.6 }], bands, unit, hourLabel: label,
  };
}

function bagBands(result) {
  const person = state.people.find(p => (p.name.trim() || 'Someone') === result.first.name) ?? state.people[0];
  const bag = bagOf(person);
  return [{ c: bag.comfortC, label: `${result.first.name}’s bag comfort` }, { c: bag.limitC, label: 'bag limit' }];
}

function legendHtml(situation) {
  const inside = { home: 'inside the house', car: 'inside the car', tent: 'inside the tent' }[situation];
  if (situation === 'outdoors') return '<span class="key out"></span> air temperature <span class="key mid"></span> feels like (with wind)';
  return `<span class="key mid"></span> ${inside} (likely) <span class="key range"></span> best to worst case <span class="key out"></span> outside <span class="key band"></span> danger lines`;
}

function render() {
  const { situation, unit } = state;
  document.body.dataset.situation = situation;
  $('#unit').textContent = `°${unit === 'F' ? 'C' : 'F'}`;
  document.querySelectorAll('.unit-label').forEach(el => { el.textContent = `°${unit}`; });
  document.querySelectorAll('[data-situations]').forEach(el => show(el, el.dataset.situations.split(' ').includes(situation)));
  document.querySelectorAll('[data-mode]').forEach(el => show(el, el.dataset.mode.split(' ').includes(state.mode)));
  document.querySelectorAll('[name="mode"]').forEach(r => { r.checked = r.value === state.mode; });
  document.querySelectorAll('[name="situation"]').forEach(r => { r.checked = r.value === situation; });
  show($('#preset-row'), situation === 'home');
  $('#preset').disabled = Boolean(state.calibrations[situation]);
  $('#place').textContent = state.weather?.place ?? '';
  $('#cal-reset').hidden = !state.calibrations[situation];
  renderCalibration();
  if (!state.weather) {
    clearResults();
    return;
  }
  renderResults();
}

function renderCalibration() {
  const c = state.calibrations[state.situation];
  if (!c) {
    if ($('#cal-msg').textContent.startsWith('Measured')) setCalMessage('');
    return;
  }
  const [lo, hi] = c.range;
  const wide = hi / lo > 3 ? ' The range is wide: wait longer between readings to narrow it.' : '';
  setCalMessage(`Measured: it cools with a time constant of about ${Math.round(c.tau * 10) / 10} h (${Math.round(lo * 10) / 10} to ${Math.round(hi * 10) / 10} h). The guesses are ignored now.${wide}`);
}

function clearResults() {
  $('#hero').innerHTML = '<p class="muted">Choose a place to see the clock.</p>';
  for (const sel of ['#moves', '#group', '#extra', '#safety', '#legend', '#wx-summary']) $(sel).innerHTML = '';
  const canvas = $('#chart');
  canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
}

function renderResults() {
  const input = engineInput();
  let result;
  try {
    result = runScenario(input);
  } catch (err) {
    return setStatus(err.message, true);
  }
  const { weather, unit } = state;
  const shown = $('#hero .big')?.textContent;
  $('#hero').innerHTML = heroHtml({ result, weather, unit, travelMin: state.travelMin });
  const big = $('#hero .big');
  if (big && big.textContent !== shown) big.classList.add('changed');
  const gains = moveGains(input).filter(g => !(g.id === 'keepMoving' && state.activity === 'walk')); // already walking
  $('#moves').innerHTML = movesHtml(gains, result.hours);
  $('#group').innerHTML = groupHtml(result);
  $('#extra').innerHTML = result.situation === 'tent' ? tentAdviceHtml(result, unit) : frostbiteHtml(result.frostbite, weather, unit);
  $('#safety').innerHTML = safetyHtml(result.situation);
  $('#legend').innerHTML = legendHtml(result.situation);
  $('#chart-title').textContent = `The next ${result.hours} hours`;
  $('#wx-summary').textContent = weatherSummary(weather, unit);
  drawChart($('#chart'), chartSpec(result));
}

function weatherSummary(weather, unit) {
  const lowest = Math.min(...weather.tempC);
  const windiest = Math.max(...weather.windMs);
  return `Coldest hour ${fmtTemp(lowest, unit)}. Strongest wind ${windText(windiest, unit)}.`;
}

// ---------- events ----------
function bind() {
  $('#unit').addEventListener('click', () => {
    const next = state.unit === 'F' ? 'C' : 'F';
    for (const id of ['#start', '#cal-t1', '#cal-t2', '#cal-out']) {
      const v = parseFloat($(id).value);
      if (!Number.isNaN(v)) $(id).value = Math.round(toDisp(fromDisp(v, state.unit), next) * 10) / 10;
    }
    setState({ unit: next }, { people: true });
  });
  document.querySelectorAll('[name="mode"]').forEach(r => r.addEventListener('change', e => {
    setState({ mode: e.target.value, weather: null });
    if (e.target.value === 'replay' || state.place) loadWeather();
    else setStatus('Type a city and press Go, or use your location.', false);
  }));
  document.querySelectorAll('[name="situation"]').forEach(r => r.addEventListener('change', e => {
    setState({ situation: e.target.value, moves: [], startC: e.target.value === 'tent' ? null : e.target.value === 'car' ? 18 : 20 }, { people: true });
    fillSettings();
  }));
  $('#city-form').addEventListener('submit', e => {
    e.preventDefault();
    const q = $('#city').value.trim();
    if (q) lookUpCity(q);
  });
  $('#locate').addEventListener('click', useMyLocation);
  $('#save').addEventListener('click', savePlan);
  $('#plan-start').addEventListener('change', e => {
    if (!e.target.value) return;
    setState({ planStart: `${e.target.value.slice(0, 13)}:00` });
    if (state.place) loadWeather();
  });
  $('#start').addEventListener('input', e => {
    const v = parseFloat(e.target.value);
    setState({ startC: Number.isNaN(v) ? null : fromDisp(v, state.unit) });
  });
  $('#preset').addEventListener('change', e => setState({ preset: e.target.value }));
  $('#activity').addEventListener('change', e => setState({ activity: e.target.value }));
  $('#calibrate').addEventListener('click', calibrate);
  $('#cal-reset').addEventListener('click', () => { setCalMessage(''); setState({ calibrations: { ...state.calibrations, [state.situation]: null } }); });
  $('#add').addEventListener('click', () => setState({ people: [...state.people, newPerson(`Person ${state.people.length + 1}`)] }, { people: true }));
  $('#people').addEventListener('input', onPersonInput);
  $('#people').addEventListener('change', onPersonChange);
  $('#people').addEventListener('click', e => {
    const i = e.target.dataset.remove;
    if (i !== undefined) setState({ people: state.people.filter((_, j) => j !== Number(i)) }, { people: true });
  });
  $('#clothing').addEventListener('change', e => {
    const id = e.target.dataset.cloth;
    if (!id) return;
    setState({ clothing: e.target.checked ? [...state.clothing, id] : state.clothing.filter(c => c !== id) });
  });
  $('#moves').addEventListener('click', e => {
    const id = e.target.closest('[data-move]')?.dataset.move;
    if (id) setState({ moves: state.moves.includes(id) ? state.moves.filter(m => m !== id) : [...state.moves, id] });
  });
  $('#hero').addEventListener('change', e => {
    const v = parseFloat(e.target.value);
    if (e.target.id === 'travel' && !Number.isNaN(v) && v >= 0) setState({ travelMin: v });
  });
  window.addEventListener('resize', () => state.weather && render());
}

const patchPerson = (i, patch) => state.people.map((p, j) => (j === i ? { ...p, ...patch } : p));

function onPersonInput(e) {
  const { i, f } = e.target.dataset;
  if (f === 'name') setState({ people: patchPerson(Number(i), { name: e.target.value }) });
}

function onPersonChange(e) {
  const { i, f } = e.target.dataset;
  const idx = Number(i);
  const v = e.target.value;
  if (f === 'type') setState({ people: patchPerson(idx, { type: v }) });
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
bind();
$('#plan-start').value = state.planStart;
$('#activity').innerHTML = Object.entries(ACTIVITIES).map(([id, a]) => `<option value="${id}" ${id === state.activity ? 'selected' : ''}>${esc(a.label)}</option>`).join('');
renderSetup();
render();
loadWeather();
document.fonts.ready.then(() => state.weather && render()); // the chart is drawn on canvas, so redraw once the font is in
