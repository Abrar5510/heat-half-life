// Shelter model: a home, a car cabin or a tent is one lump of air that cools toward the outdoor
// temperature and is warmed by the people inside.   C·dT/dt = −UA·(T − T_out) + body heat,  tau = C/UA.
// Units: °C, hours, watts. Presets are rough guesses; calibrateTau() replaces them with a measurement.

const MET_W_M2 = 58.15;
const BODY_AREA_M2 = { adult: 1.8, older: 1.8, chronic: 1.8, child: 1.0 }; // standard 1.8 m²; child is a rough guess
const MAX_TAU_H = 200; // cap for "barely cooled at all" calibrations

/** Activity inside the shelter, in met (ASHRAE 55: sleeping 0.7, seated quiet 1.0). */
export const SHELTER_ACTIVITY_MET = { home: 1.0, car: 1.0, tent: 0.7 };

/** Heat one person gives off in a shelter, in watts (met × 58.15 W/m² × body area). */
export const bodyHeatW = (type, met) => met * MET_W_M2 * BODY_AREA_M2[type];

/** ua = heat loss per degree (W/K). presets = [worst, best] time constant in hours. All rough guesses. */
export const SHELTERS = {
  home: { label: 'Home, power out', ua: 200, presets: { drafty: [10, 20], average: [20, 40], tight: [40, 80] } },
  car: { label: 'Car, stranded', ua: 60, presets: { average: [0.4, 1.2] } },
  tent: { label: 'Tent', ua: 40, presets: { average: [0.1, 0.4] } },
};

/** Moves are parameter changes on the model; the result is always recomputed, never hardcoded. */
export const SHELTER_MOVES = {
  // ponytail: one room has ~1/4 of the house's air and outside walls, so UA drops to 1/4 and tau is unchanged;
  // inside walls border rooms that cool just as slowly, so their leak is ignored.
  oneRoom: { shelter: 'home', apply: p => ({ ...p, ua: p.ua * 0.25 }) },
  // ponytail: windows are roughly a third of a house's heat loss; blankets cut that by about a third → UA −10%.
  blankets: { shelter: 'home', apply: p => ({ ...p, ua: p.ua * 0.9, tauScale: p.tauScale / 0.9 }) },
  // CDC: run the engine about 10 minutes each hour (exhaust clear). ponytail: modeled as a reheat to 20 °C each hour.
  engine: { shelter: 'car', apply: p => ({ ...p, reheatTo: 20 }) },
};

/** Model parameters for a shelter after applying the chosen moves. */
export function shelterParams(shelter, moveIds = []) {
  const base = { ua: SHELTERS[shelter].ua, tauScale: 1, reheatTo: null };
  return moveIds
    .filter(id => SHELTER_MOVES[id]?.shelter === shelter)
    .reduce((p, id) => SHELTER_MOVES[id].apply(p), base);
}

/** Air temperature at each hour boundary (length = outdoor.length + 1). Exact for constant outdoor temp within an hour. */
export function simulate({ start, outdoor, tau, ua, gainW, reheatTo = null }) {
  const temps = [start];
  let t = start;
  for (const tOut of outdoor) {
    if (reheatTo !== null) t = Math.max(t, reheatTo);
    const eq = tOut + gainW / ua;
    t = eq + (t - eq) * Math.exp(-1 / tau);
    temps.push(t);
  }
  return temps;
}

/** Exact average air temperature within each hour (length = outdoor.length). Unlike the end-of-hour values,
 *  this includes the warm part of the hour after a reheat (running a car engine). */
export function hourlyMeans({ start, outdoor, tau, ua, gainW, reheatTo = null }) {
  const temps = simulate({ start, outdoor, tau, ua, gainW, reheatTo });
  return outdoor.map((tOut, i) => {
    const eq = tOut + gainW / ua;
    const from = reheatTo === null ? temps[i] : Math.max(temps[i], reheatTo);
    return eq + tau * (from - temps[i + 1]);
  });
}

/** Hours until `temps` first drops below `threshold` (interpolated), 0 if already below, null if never. */
export function crossing(temps, threshold) {
  if (temps[0] < threshold) return 0;
  for (let i = 1; i < temps.length; i++) {
    if (temps[i] < threshold) return i - 1 + (temps[i - 1] - threshold) / (temps[i - 1] - temps[i]);
  }
  return null;
}

/**
 * Two thermometer readings `minutes` apart → this shelter's own time constant.
 * `resolution` is the thermometer step in °C; half of it each way sets the honest range.
 */
export function calibrateTau({ t1, t2, minutes, tOut, gainW, ua, resolution = 0.5 }) {
  const hours = minutes / 60;
  const eq = tOut + gainW / ua;
  if (!(hours > 0)) throw new Error('The time between readings must be more than 0 minutes.');
  if (!(t2 < t1)) throw new Error('The temperature did not drop between readings. Wait longer, or check the readings.');
  if (!(t2 > eq)) throw new Error('The second reading is already as cold as it can get. Start the readings when it is warmer.');
  const solve = reading => Math.min(-hours / Math.log((reading - eq) / (t1 - eq)), MAX_TAU_H);
  const half = resolution / 2;
  const tau = solve(t2);
  const lo = solve(Math.max(t2 - half, eq + 1e-6)); // reading was really colder → cools faster
  const hi = t2 + half < t1 ? solve(t2 + half) : MAX_TAU_H;
  return { tau, range: [Math.min(lo, tau), Math.max(hi, tau)] };
}

/** Readings [{ at (ms), c }] in any order, all taken with the heat off → calibrateTau() on the earliest and latest.
 *  null with fewer than two. ponytail: the endpoints only, since the longest gap sets the precision;
 *  a least-squares fit over every reading if people's readings turn out noisy. */
export function tauFromReadings(readings, { tOut, gainW, ua, resolution }) {
  if (readings.length < 2) return null;
  const sorted = [...readings].sort((a, b) => a.at - b.at);
  const [first, last] = [sorted[0], sorted.at(-1)];
  return calibrateTau({ t1: first.c, t2: last.c, minutes: (last.at - first.at) / 60000, tOut, gainW, ua, resolution });
}
