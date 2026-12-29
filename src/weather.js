// Weather from Open-Meteo (free, no API key, CC BY 4.0): forecast, historical archive and geocoding.
// A "weather" object is hourly and aligned: { place, times[] (local ISO), tempC[], windMs[] (10 m), rh[] },
// plus, when the service has them, isDay[] (0/1), snowCm[] (snowfall per hour) and code[] (WMO weather code),
// which say when the roads turn bad. `origin` (local ISO to the minute) is when hour 0 starts, if not times[0].

const HOURLY = 'temperature_2m,relative_humidity_2m,wind_speed_10m,is_day,snowfall,weather_code';
const SERIES = ['times', 'tempC', 'rh', 'windMs', 'isDay', 'snowCm', 'code'];
const OPTIONAL = { isDay: 'is_day', snowCm: 'snowfall', code: 'weather_code' };
const BASE = '&wind_speed_unit=ms&temperature_unit=celsius&timezone=auto';
export const NOW_HOURS = 72;
export const PLAN_HOURS = 48;
export const MAX_FORECAST_DAYS = 16;

/** Texas freeze, February 2021 (Winter Storm Uri): the rolling blackouts began on the morning of Feb 15. */
export const REPLAY = {
  place: 'Austin, Texas · Feb 15, 2021 · Winter Storm Uri (replay of real weather)',
  lat: 30.27,
  lon: -97.74,
  startDate: '2021-02-15',
  endDate: '2021-02-18',
  fromHour: 1,
};

/** Turn an Open-Meteo `hourly` block into a weather object, or throw a message a person can act on. */
export function parseHourly(json, place) {
  const h = json?.hourly;
  const fields = [h?.time, h?.temperature_2m, h?.relative_humidity_2m, h?.wind_speed_10m];
  if (fields.some(f => !Array.isArray(f)) || !h.time.length) {
    throw new Error('The weather service sent back something unexpected. Try again in a minute.');
  }
  const n = h.time.length;
  if (fields.some(f => f.length !== n) || fields.slice(1).some(f => f.some(v => typeof v !== 'number'))) {
    throw new Error('The weather data for that time is incomplete. Try another time or place.');
  }
  const weather = { place, times: h.time, tempC: h.temperature_2m, rh: h.relative_humidity_2m, windMs: h.wind_speed_10m };
  for (const [key, field] of Object.entries(OPTIONAL)) {
    if (Array.isArray(h[field]) && h[field].length === n) weather[key] = h[field]; // road conditions are a bonus
  }
  return weather;
}

/** `count` hours of weather from hour index `start`, every series kept in step. */
export function cutHours(weather, start, count = weather.times.length - start) {
  const out = { ...weather };
  for (const key of SERIES) if (weather[key]) out[key] = weather[key].slice(start, start + count);
  return out;
}

export const CALM_MS = 4; // a typical breeze (about 9 mph)
export const WINDY_MS = 11; // about 25 mph
const FLAT_RH = 70;

/** No signal: hold one temperature the person read or guessed, hour by hour from this local hour.
 *  ponytail: flat temperature and wind, no night-time drop; a real forecast replaces it when there is signal. */
export function flatWeather(tempC, windMs = CALM_MS, now = new Date()) {
  const local = now.getTime() - now.getTimezoneOffset() * 60000; // wall-clock time, written as if UTC
  const fill = v => Array(NOW_HOURS).fill(v);
  return {
    place: 'Your own reading · held steady (no forecast)',
    times: Array.from({ length: NOW_HOURS }, (_, h) => `${new Date(local + h * 3600e3).toISOString().slice(0, 13)}:00`),
    tempC: fill(tempC), windMs: fill(windMs), rh: fill(FLAT_RH),
  };
}

/** Reopening a saved plan: which mode it opens in, and when its hour 0 was. A live plan keeps counting from when it
 *  was made, so the hours that have passed since are gone. A trip stays still until it starts, then counts.
 *  `expired` means the saved forecast has no hours left. */
export function resumeClock(saved, now = Date.now()) {
  if (saved.mode === 'replay') return { mode: 'replay', clockStart: now, expired: false };
  const tripStart = saved.mode === 'plan' ? new Date(saved.weather.times[0]).getTime() : null;
  if (tripStart !== null && now < tripStart) return { mode: 'plan', clockStart: now, expired: false };
  const clockStart = tripStart ?? saved.clockStart ?? saved.savedAt; // plans saved by older versions have no clockStart
  return { mode: 'now', clockStart, expired: (now - clockStart) / 3600e3 >= saved.weather.times.length };
}

/** `hours` of weather starting at the hour that begins at `startIso` (local time, e.g. "2026-12-22T18:00"). */
export function sliceFrom(weather, startIso, hours) {
  const start = weather.times.findIndex(t => t >= startIso);
  if (start < 0) throw new Error('That start time is outside the forecast.');
  if (start + hours > weather.times.length) {
    throw new Error(`The forecast doesn't reach ${hours} hours past that start time. Pick an earlier start.`);
  }
  return cutHours(weather, start, hours);
}

async function getJSON(url) {
  let res;
  try {
    res = await fetch(url);
  } catch {
    throw Object.assign(new Error("Couldn't reach the weather service. Check your connection."), { offline: true });
  }
  if (!res.ok) throw new Error(`The weather service had a problem (${res.status}). Try again in a minute.`);
  return res.json();
}

export async function geocode(name) {
  const json = await getJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=1`);
  const hit = json.results?.[0];
  if (!hit) throw new Error(`Couldn't find a place called "${name}". Try a nearby town.`);
  const place = [hit.name, hit.admin1, hit.country].filter(Boolean).join(', ');
  return { place, lat: hit.latitude, lon: hit.longitude };
}

/** Right now: the next 72 hours, starting this hour at the place. */
export async function fetchNow({ place, lat, lon }) {
  const json = await getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=${HOURLY}&forecast_hours=${NOW_HOURS}${BASE}`);
  return parseHourly(json, `${place} · live forecast`);
}

/** Throws a plain message unless the start date is one the forecast can cover (48 h from the start). */
export function checkPlanStart(startIso, now = new Date()) {
  const start = Date.parse(`${startIso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(start)) throw new Error('Pick a start date and time.');
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const days = Math.round((start - today) / 864e5);
  const latest = MAX_FORECAST_DAYS - 3; // the 48 h window reaches two days past the start date
  if (days < -1) throw new Error('That date has already passed. Pick today or later.');
  if (days > latest) throw new Error(`Forecasts only reach about two weeks ahead. Pick a start within the next ${latest} days.`);
}

/** Before you go: 48 hours starting at a chosen local date and hour (up to about two weeks ahead). */
export async function fetchPlan({ place, lat, lon }, startIso) {
  checkPlanStart(startIso);
  const date = startIso.slice(0, 10);
  const end = new Date(`${date}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 2);
  const json = await getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=${HOURLY}&start_date=${date}&end_date=${end.toISOString().slice(0, 10)}${BASE}`);
  return sliceFrom(parseHourly(json, `${place} · forecast for ${startIso.replace('T', ' ')}`), startIso, PLAN_HOURS);
}

/** The 2021 Texas freeze replay, for the demo. */
export async function fetchReplay() {
  const json = await getJSON(`https://archive-api.open-meteo.com/v1/archive?latitude=${REPLAY.lat}&longitude=${REPLAY.lon}&start_date=${REPLAY.startDate}&end_date=${REPLAY.endDate}&hourly=${HOURLY}${BASE}`);
  const all = parseHourly(json, REPLAY.place);
  return sliceFrom(all, all.times[REPLAY.fromHour], NOW_HOURS);
}
