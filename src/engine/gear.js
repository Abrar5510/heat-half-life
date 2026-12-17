// Gear: clothing insulation (clo), sleeping-bag ratings and sleeping pads.
//
// Clothing: ASHRAE 55 garment values (as published in pythermalcomfort's `clo_individual_garments`),
// summed. The US Army cold-weather clothing reports (measured parkas) could not be fetched, so the warmest
// garment here is a thick coat (0.48 clo), so "all layers on" is about 1.7 clo. That matches measurement:
// Jussila et al. 2017 (Ind Health 55:537, https://pmc.ncbi.nlm.nih.gov/articles/PMC5718774/) measured
// full Arctic work clothing on a thermal manikin at 1.9–2.3 clo, and found workers' own clothing averaged
// 1.2 clo in mild weather and 1.5 clo in dry cold. Heavier expedition parkas would insulate more.
//
// Sleeping bags: ISO 23537 / EN 13537 label ratings. Comfort = a standard woman sleeping relaxed;
// limit = a standard man curled up. Ratings assume a base layer, a hat and an insulated pad.
//
// Pads: R-value (resistance to heat loss, ASTM F3340). R values add when pads are stacked.
// AMC guidance: R ≥ 5 for winter camping, R ≥ 2 for three-season.

/** Garment groups the user can tick. clo = sum of the ASHRAE garments named. */
export const CLOTHING = [
  { id: 'base', label: 'Base layer (long underwear top and bottoms)', clo: 0.2 + 0.15, on: true },
  { id: 'mid', label: 'Fleece or thick sweatshirt', clo: 0.34, on: true },
  { id: 'trousers', label: 'Thick trousers', clo: 0.24, on: true },
  { id: 'coat', label: 'Insulated coat', clo: 0.48, on: true },
  { id: 'feet', label: 'Boots and thick socks', clo: 0.1 + 0.06, on: true },
];
/** Always worn: underwear and a T-shirt (ASHRAE: 0.04 + 0.08). */
export const BASE_CLO = 0.04 + 0.08;
/** The "add a layer" move: one more thick long-sleeve shirt (ASHRAE 0.36). */
export const EXTRA_LAYER_CLO = 0.36;
/** Real clothing varies with fit, compression and wetness: ±20%. */
export const CLO_UNCERTAINTY = 0.2;

export function cloOf(selectedIds) {
  const picked = new Set(selectedIds);
  return CLOTHING.filter(g => picked.has(g.id)).reduce((sum, g) => sum + g.clo, BASE_CLO);
}

/** Example bag ratings (typical label values). Users can enter their own bag's label numbers. */
export const BAG_EXAMPLES = [
  { id: 'summer', label: 'Summer bag (comfort 10 °C, limit 5 °C)', comfortC: 10, limitC: 5 },
  { id: 'three-season', label: 'Three-season bag (comfort 0 °C, limit −6 °C)', comfortC: 0, limitC: -6 },
  { id: 'winter', label: 'Winter bag (comfort −9 °C, limit −16 °C)', comfortC: -9, limitC: -16 },
  { id: 'none', label: 'Blankets only (rough guess: comfort 15 °C, limit 10 °C)', comfortC: 15, limitC: 10 },
];

export const PAD_EXAMPLES = [
  { id: 'none', label: 'No pad (R 0.5)', r: 0.5 },
  { id: 'thin', label: 'Thin foam pad (about R 1)', r: 1 },
  { id: 'foam', label: 'Closed-cell foam pad (about R 2)', r: 2 },
  { id: 'air', label: 'Insulated air pad (about R 4)', r: 4 },
  { id: 'winter', label: 'Winter pad (R 5 or more)', r: 5.5 },
];

const WINTER_PAD_R = 5;
const THREE_SEASON_PAD_R = 2;

/** Warnings about the pad, given the coldest night air in the window. These don't change the clock. */
export function padWarnings(padR, minAirC) {
  if (minAirC <= 0 && padR < WINTER_PAD_R) {
    return [`Below freezing, winter camping guidance (AMC) is a pad of R ${WINTER_PAD_R} or more. Yours is R ${padR}; the ground will pull heat out of you all night. You can stack pads: R values add.`];
  }
  if (padR < THREE_SEASON_PAD_R) {
    return [`Your pad (R ${padR}) is thinner than the R ${THREE_SEASON_PAD_R} that three-season camping needs. Bag ratings assume an insulated pad.`];
  }
  return [];
}
