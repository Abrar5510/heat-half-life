// Stay or leave: the window to leave safely can close before the house gets dangerous.
// The house gives a deadline (the danger line minus the trip). The forecast says which hours are bad
// for driving. The answer is the latest good time to set off, and whether you have to wait for one.
// Bad for driving (a rough guess, labeled in the app): snow falling, freezing rain or drizzle, or
// dark and below freezing (black ice, and hard to see). NWS and CDC: avoid travel during winter storms.

const FREEZING_RAIN = new Set([56, 57, 66, 67]); // WMO weather codes: freezing drizzle, freezing rain
const SNOW = new Set([71, 73, 75, 77, 85, 86]); // snowfall, snow grains, snow showers
const SNOW_CM_PER_H = 0.1;

/** For each forecast hour: 'ice' | 'snow' | 'dark' (dark and freezing) | null (fine to drive).
 *  A weather object without these fields (a typed-in temperature) gives null for every hour. */
export function roadHazards(weather) {
  return weather.tempC.map((t, i) => {
    const code = weather.code?.[i];
    if (FREEZING_RAIN.has(code)) return 'ice';
    if ((weather.snowCm?.[i] ?? 0) >= SNOW_CM_PER_H || SNOW.has(code)) return 'snow';
    if (weather.isDay?.[i] === 0 && t <= 0) return 'dark';
    return null;
  });
}

/**
 * dangerH: hours until the first person reaches the danger line (null = not in the window).
 * travelH: the trip to somewhere warm. roads: roadHazards() of the same window.
 * Returns one of:
 *   { kind: 'stay' }                          nobody reaches the line
 *   { kind: 'now', latest, cause }            no time left to wait (cause: the road hazard that forces it, or null)
 *   { kind: 'roadsBad', latest, cause }       roads are bad from now until past the deadline
 *   { kind: 'leave', at, latest, from, cause, causeAt, waitFor }
 *      at: leave by this hour. cause/causeAt: the road hazard that makes it earlier than the house would (null if none).
 *      from/waitFor: the good stretch only starts at `from` (0 = now); waitFor is the hazard until then.
 *   'leave' and 'now' carry dark: true when the only way out is in the dark (drive slowly).
 * ponytail: hour resolution, and only the hour you set off in is checked; fine for a trip under an hour.
 */
export function leavePlan(args) {
  const plan = planWith(args);
  if (plan.kind !== 'roadsBad') return plan;
  // Darkness alone doesn't stop a trip, or every winter night would say "buy time": go, carefully.
  // Snow and freezing rain still do. Darkness still moves the time earlier when there's daylight to use.
  const anyway = planWith({ ...args, roads: args.roads.map(r => (r === 'dark' ? null : r)) });
  return anyway.kind === 'roadsBad' ? plan : { ...anyway, dark: true };
}

function planWith({ dangerH, travelH, roads }) {
  if (dangerH === null) return { kind: 'stay' };
  const latest = dangerH - travelH;
  if (latest <= 0) return { kind: 'now', latest, cause: null };
  const bad = h => roads[Math.floor(h)] ?? null;

  let at = latest;
  let cause = null;
  let causeAt = null;
  if (bad(latest)) {
    let h = Math.floor(latest) - 1;
    while (h >= 0 && bad(h)) h--;
    if (h < 0) return { kind: 'roadsBad', latest, cause: bad(0) };
    [cause, causeAt] = [bad(h + 1), h + 1];
    at = h + 1 - travelH; // arrive before the bad stretch starts
    if (at <= 0) return { kind: 'now', latest, cause };
  }

  let from = Math.floor(at);
  while (from > 0 && !bad(from - 1)) from--;
  return { kind: 'leave', at, latest, from, cause, causeAt, waitFor: from > 0 ? bad(from - 1) : null };
}
