// ISO 11079 (cold stress) heat balance, ported from pythermalcomfort's `ireq.py`
// (MIT licence, https://github.com/pythermalcomfort/pythermalcomfort), which implements
// ISO 11079:2007 Annex A. Only the "duration limited exposure" half is ported:
// given the clothing you have, how fast does your body lose heat?
//
// Units: air temperature °C, air speed m/s, metabolic rate in met, clothing in clo,
// result in W/m² (negative = the body is losing heat it can't replace).

const MET_W_M2 = 58.15; // 1 met in W/m²
const CLO_TO_M2K_W = 0.155; // 1 clo in m²·K/W
const AR_ADU = 0.77; // radiating fraction of the body surface
const MAX_ITER = 150;
const TOLERANCE = 0.01;

/** The two ISO criteria: skin temperature and skin wetness for a given metabolic rate. */
const CRITERIA = {
  // minimal: the least cooling still safe (ISO's "maximum exposure")
  min: met => ({ skinC: 33.34 - 0.0354 * met, wetness: 0.06 }),
  // neutral: no thermal strain, the "keep comfortable" line
  neutral: met => ({ skinC: 35.7 - 0.0285 * met, wetness: 0.001 * met }),
};

const satPressure = tC => 0.1333 * Math.exp(18.6686 - 4030.183 / (tC + 235));

/** ISO's lowest walking speed for a metabolic rate (a person standing still still sways). */
export const minWalkSpeed = metWm2 => Math.max(0, Math.min(0.0052 * (metWm2 - 58), 1.2));

/**
 * Steady heat storage rate S (W/m²) for one hour of conditions.
 * S < 0: the body loses heat faster than it makes it. 40 Wh/m² of accumulated loss is ISO's limit.
 */
export function heatStorage({ tdb, vr, rh, met, clo, criterion, walkSp = 0, p = 50, wme = 0 }) {
  if (!CRITERIA[criterion]) throw new Error(`Unknown ISO criterion: ${criterion}`);
  const metWm2 = met * MET_W_M2;
  const walk = Math.max(walkSp, minWalkSpeed(metWm2));
  const { skinC, wetness } = CRITERIA[criterion](metWm2);
  const cloM2kW = clo * CLO_TO_M2K_W;

  const airIns = 0.092 * Math.exp(-0.15 * vr - 0.22 * walk) - 0.0045;
  const windFactor = 0.54 * Math.exp(-0.15 * vr - 0.22 * walk) * p ** 0.075 - 0.06 * Math.log(p) + 0.5;
  const expiredC = 29 + 0.2 * tdb;
  const expiredPa = satPressure(expiredC);
  const ambientPa = (rh / 100) * satPressure(tdb);
  const skinPa = satPressure(skinC);
  const respiratory = 1.73e-2 * metWm2 * (expiredPa - ambientPa) + 1.4e-3 * metWm2 * (expiredC - tdb);

  let storage = -40;
  let step = 500;
  let rcl = cloM2kW;
  let balance = 1;
  for (let i = 0; i < MAX_ITER && Math.abs(balance) > TOLERANCE; i++) {
    const fcl = 1 + 1.197 * rcl;
    rcl = (cloM2kW + 0.085 / fcl) * windFactor - airIns / fcl;
    const evaporative = (wetness * (skinPa - ambientPa)) / ((0.06 / 0.38) * (airIns + rcl));
    const clothesC = skinC - rcl * (metWm2 - wme - evaporative - respiratory - storage);
    const deltaT = clothesC - tdb; // radiant temperature = air temperature
    const hRad = Math.abs(deltaT) < 1e-4
      ? 5.67e-8 * 0.95 * AR_ADU * 4 * (273 + (clothesC + tdb) / 2) ** 3
      : (5.67e-8 * 0.95 * AR_ADU * ((273 + clothesC) ** 4 - (273 + tdb) ** 4)) / deltaT;
    const hConv = 1 / airIns - hRad;
    const dry = fcl * (hRad + hConv) * deltaT;
    balance = metWm2 - wme - evaporative - respiratory - dry - storage;
    if (balance > 0) {
      storage += step;
      step /= 2;
    } else {
      storage -= step;
    }
  }
  return storage;
}

/** Hours until accumulated loss reaches 40 Wh/m² at a constant rate (the ISO "DLE"); Infinity if no net loss. */
export const durationLimitedHours = storage => (storage >= 0 ? Infinity : -40 / storage);
