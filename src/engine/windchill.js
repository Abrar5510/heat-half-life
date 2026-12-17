// Wind chill and frostbite time for exposed skin.
//
// Wind chill: the NWS / Environment Canada formula (identical in either unit system).
//   °C & km/h:  WC = 13.12 + 0.6215·T − 11.37·V^0.16 + 0.3965·T·V^0.16     (valid T ≤ 10 °C, V ≥ 4.8 km/h)
// Frostbite times: Environment Canada's risk table, which uses the same wind chill values:
//   https://www.canada.ca/en/services/environment/weather/severeweather/wind-chill-index.html
// Frostbite needs the air itself to be below freezing (NWS), not just a low wind chill.

const MIN_WIND_KMH = 4.8;
const MAX_AIR_C = 10;

export function windChillC(tC, windKmh) {
  if (tC > MAX_AIR_C || windKmh < MIN_WIND_KMH) return tC;
  const v = windKmh ** 0.16;
  return 13.12 + 0.6215 * tC - 11.37 * v + 0.3965 * tC * v;
}

/** NWS version (°F, mph) for cross-checking against the NWS chart. */
export function windChillF(tF, mph) {
  if (tF > 50 || mph < 3) return tF;
  const v = mph ** 0.16;
  return 35.74 + 0.6215 * tF - 35.75 * v + 0.4275 * tF * v;
}

/** Environment Canada bands, coldest first. minutes = [fastest, slowest] to freeze exposed skin. */
export const FROSTBITE_BANDS = [
  { maxWc: -55, minutes: [0, 2], label: 'under 2 minutes', level: 4 },
  { maxWc: -48, minutes: [2, 5], label: '2 to 5 minutes', level: 3 },
  { maxWc: -40, minutes: [5, 10], label: '5 to 10 minutes', level: 2 },
  { maxWc: -28, minutes: [10, 30], label: '10 to 30 minutes', level: 1 },
];

/** Frostbite band for this air temperature and wind, or null when exposed skin isn't at that risk. */
export function frostbiteBand(tC, windKmh) {
  if (tC >= 0) return null;
  const wc = Math.round(windChillC(tC, windKmh)); // Environment Canada rounds to a whole number first
  return FROSTBITE_BANDS.find(b => wc <= b.maxWc) ?? null;
}

/**
 * Scan an hourly forecast: the first hour exposed skin is at risk, and the worst hour.
 * tempC and windKmh are arrays (one value per hour).
 */
export function frostbiteOutlook(tempC, windKmh) {
  let first = null;
  let worst = null;
  tempC.forEach((t, hour) => {
    const band = frostbiteBand(t, windKmh[hour]);
    if (!band) return;
    const entry = { hour, band, windChillC: windChillC(t, windKmh[hour]) };
    first ??= entry;
    if (!worst || band.level > worst.band.level) worst = entry;
  });
  return first && { first, worst };
}
