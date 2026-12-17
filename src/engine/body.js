// Body model: how long until a person's body has lost the heat ISO 11079 allows.
// Each hour has a steady heat-storage rate S (W/m², from iso11079.js). Losses pile up as a "heat debt"
// in Wh/m²; when conditions ease (S > 0) the debt shrinks again. ISO's limit is 40 Wh/m².
//
//   neutral criterion = no thermal strain  → "getting cold"
//   minimal criterion = ISO's maximum exposure → "danger"
//   vulnerable people (older, child, chronic illness): our conservative reading, labeled as such:
//   caution at half the neutral limit, danger at the full neutral limit.

import { heatStorage } from './iso11079.js';

const LIMIT_WH_M2 = 40;
const BODY_HEIGHT_WIND = 2 / 3; // wind at body height ≈ ⅔ of the 10 m wind (rough guess)
const MIN_WIND_MS = 0.4; // ISO 11079 range is 0.4 to 18 m/s
const MAX_WIND_MS = 18;
const MAX_ISO_AIR_C = 10; // ISO 11079 covers air up to 10 °C
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Hours until the running debt reaches `limit`, or null. Debt can't go below zero. */
function debtCrossing(lossPerHour, limit) {
  let debt = 0;
  for (let hour = 0; hour < lossPerHour.length; hour++) {
    const loss = lossPerHour[hour];
    if (debt + loss >= limit) return loss > 0 ? hour + (limit - debt) / loss : null;
    debt = Math.max(0, debt + loss);
  }
  return null;
}

/** Wh/m² lost in each hour for one criterion (0 when the air is too warm for cold stress). */
function hourlyLoss({ airC, windMs, rh, met, walkSp, clo, criterion }) {
  return airC.map((tdb, h) => {
    if (tdb > MAX_ISO_AIR_C) return 0;
    const vr = clamp(windMs[h] * BODY_HEIGHT_WIND, MIN_WIND_MS, MAX_WIND_MS);
    const s = heatStorage({ tdb, vr, rh: clamp(rh[h], 5, 100), met, clo, criterion, walkSp });
    return -s; // Wh/m² over one hour
  });
}

/**
 * Times (hours from the start, or null if not within the window) when this person reaches
 * caution and danger. airC / windMs / rh are hourly arrays; windMs is the 10 m wind.
 */
export function bodyTimes({ airC, windMs, rh, met, walkSp = 0, clo, vulnerable = false }) {
  const input = { airC, windMs, rh, met, walkSp, clo };
  const neutral = hourlyLoss({ ...input, criterion: 'neutral' });
  if (vulnerable) {
    return { caution: debtCrossing(neutral, LIMIT_WH_M2 / 2), danger: debtCrossing(neutral, LIMIT_WH_M2) };
  }
  const minimal = hourlyLoss({ ...input, criterion: 'min' });
  return { caution: debtCrossing(neutral, LIMIT_WH_M2), danger: debtCrossing(minimal, LIMIT_WH_M2) };
}
