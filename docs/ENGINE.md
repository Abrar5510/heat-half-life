# The engine

Everything the app computes lives in `src/engine/` as pure functions (no DOM, no network), so it can be tested with `npm test`. Weather loading is separate, in `src/weather.js`.

Units inside the engine: °C, hours, watts, m/s. The UI converts to °F for display.

## Data flow

```
weather (hourly) ─┐
people + gear ────┼─► scenario.runScenario() ─► per-person caution/danger ranges, who's first,
situation, moves ─┘                              frostbite outlook, warnings
                                  └─► moveGains(): reruns the scenario with each move toggled

home only:
thermostat readings ─► shelter.tauFromReadings() ─► the house's own time constant (replaces the preset)
first danger time ───┐
forecast ─► leave.roadHazards() ─┴─► leave.leavePlan() ─► stay / leave by / leave now / buy time
```

## Modules

| File | What it does | Source |
|---|---|---|
| `iso11079.js` | Heat loss of a clothed body in cold air: ISO 11079 Annex A, the duration-limited-exposure half. Ported to JS from pythermalcomfort's `ireq.py`. | [ISO 11079:2007](https://www.iso.org/standard/38425.html); [pythermalcomfort](https://github.com/CenterForTheBuiltEnvironment/pythermalcomfort) (MIT) |
| `body.js` | Turns hourly heat loss into a running "heat debt" (Wh/m²) and finds when it reaches ISO's 40 Wh/m² limit. | ISO 11079 |
| `shelter.js` | Cooling of a home, car cabin or tent: `C·dT/dt = −UA·(T − T_out) + body heat`, solved exactly each hour. Calibration from two thermometer readings, or from a log of readings (earliest and latest). The moves that change the shelter. | Newton's law of cooling; body heat from ASHRAE 55 met values |
| `windchill.js` | NWS/Environment Canada wind chill and the frostbite-time bands. | [Environment Canada](https://www.canada.ca/en/services/environment/weather/severeweather/wind-chill-index.html); NWS |
| `gear.js` | Clothing insulation (clo) by garment, sleeping-bag example ratings, pad R-values and the pad warnings. | ASHRAE 55 garment table; [Jussila et al. 2017](https://pmc.ncbi.nlm.nih.gov/articles/PMC5718774/); ISO 23537; AMC pad guidance |
| `scenario.js` | Combines everything for each situation, ranks people, and computes each move's effect. | (glue) |
| `leave.js` | Home: which forecast hours are bad for driving, and the stay-or-leave verdict (the latest good time to set off before the first danger line). | NWS/CDC: avoid travel in winter storms; the rule itself is a rough guess |
| `../weather.js` | Open-Meteo forecast, archive and geocoding; parsing; date checks. | [Open-Meteo](https://open-meteo.com/) (CC BY 4.0) |

## The four situations

| Situation | Air temperature comes from | Danger lines come from |
|---|---|---|
| **Home** | shelter model | Indoor air: WHO 2018 (18 °C; higher for vulnerable people), UK Cold Weather Plan (16, 9–12, 5 °C). Healthy adult: caution 16 °C, danger 5 °C. Older adult, child, chronic illness: caution 18 °C, danger 12 °C (our reading of those sources). |
| **Tent** | shelter model | The person's own sleeping-bag label ratings (ISO 23537): below *comfort* = caution, below *limit* = danger. For vulnerable people the comfort rating is the danger line. |
| **Car** | shelter model, then the body model | ISO 11079 on the person's clothing, seated, no wind. |
| **Outdoors** | the weather | ISO 11079 on the person's clothing, activity and the wind; plus the frostbite outlook. |

### What the levels mean
- **Indoors** the two levels are health lines (*Getting too cold*, *Danger*).
- **On the body** (car, outdoors) they are ISO 11079's limits: *Getting cold* = the *neutral* criterion (no thermal strain) and *Past the safe limit* = the *minimal* criterion (ISO's maximum exposure). These are conservative engineering limits, well before hypothermia. For vulnerable people we use half the neutral limit and the full neutral limit (our conservative reading).

## Every output is a range
- **Shelter:** worst case = the faster time constant, best case = the slower one (presets, or the calibration's range).
- **Body:** worst case = clothing 20% less insulating, best case = 20% more (fit, compression and wetness; `CLO_UNCERTAINTY`).
- The UI never shows a single exact minute.

## Moves are parameter changes
Each move changes a model input; the scenario is rerun and the effect is the difference in the first person's worst-case time. Nothing like "+2 hours" is typed in.

| Move | Situation | What changes |
|---|---|---|
| One room, doors shut | home | UA × 0.25 (¼ of the walls), time constant unchanged, so body heat warms less air |
| Blankets over the windows | home | UA × 0.9 (rough guess) |
| Run the engine 10 min/h | car | cabin reheated to 20 °C each hour (CDC advice; rough model). The car's body model uses each hour's exact average temperature. |
| Add one more layer | car, outdoors | +0.36 clo (ASHRAE: thick long-sleeve shirt) |
| Get out of the wind | outdoors | wind → 0 (body model clamps to ISO's 0.4 m/s minimum) |
| Keep moving | outdoors | 2.0 met, 0.9 m/s walking (ASHRAE) |

## Home: measure, then decide
- **Readings:** every thermostat reading (with the heat off) is stored with its time. With two or more, the earliest and latest give the house's own time constant (`tauFromReadings`), with a range from half a thermometer step each way, so a longer gap gives a narrower range. The outdoor temperature for that stretch is the forecast's mean over it. The latest reading is the starting temperature, and in live mode a new reading restarts the model at that minute.
- **Bad roads** (`roadHazards`, a rough guess): an hour with snow falling (≥ 0.1 cm or a snow weather code), freezing rain or drizzle (WMO codes 56, 57, 66, 67), or dark and at or below 0 °C (black ice and visibility). Open-Meteo's `is_day`, `snowfall` and `weather_code`. A typed-in temperature has no forecast, so no hour is marked and the app says so.
- **The verdict** (`leavePlan`): the house's deadline is the first person's worst-case danger time minus the trip. If that hour is fine for driving, leave by then. If not, leave before the bad stretch that covers it starts, and if that stretch starts later than now, not before it. If the roads are bad from now until past the deadline, the verdict is "Buy time": the moves, and calling for help early. Darkness alone never forces "Buy time" (that would be every winter night): if only darkness is in the way, the verdict is to go anyway and drive slowly. It still moves the time earlier when there is daylight left to use. Nobody reaching the line means "Stay".
- **Live clock times** count from the minute the answer appeared (`weather.origin`), not the top of the forecast hour, so "Leave by 4:30 PM" matches "6h 30m from now".

## How it was checked
- **ISO 11079 port:** 144 cases from the real pythermalcomfort solver (`test/oracle/`, regenerate with `generate_iso11079_oracle.py`) × two criteria; the JS matches every one within 1%.
- **Physics:** exponential decay after one time constant, equilibrium at `T_out + gain/UA`, calibration recovers a known time constant.
- **Wind chill:** the NWS chart's known answer (0 °F at 15 mph = −19 °F), and the Environment Canada band boundaries.
- **Plausibility:** standing still at −15 °C in typical winter layers is not sustainable for long, matching Jussila et al. 2017.
- **Safety:** no move label ever mentions a combustion heat source.
- **Stay or leave:** tests for each verdict (stay; clear roads; snow that starts before the house deadline; dark now and light later; bad roads past the deadline; no time left) and for the road rule, including a forecast with no road fields.
- **Readings:** any order works, one reading isn't enough, and a longer gap narrows the range.

## Rough guesses (labeled as such in the UI)
These have no published source and are marked "rough guess" wherever the user sees them:
- House presets (drafty / average / tight time constants: 10–20, 20–40, 40–80 h), car cabin (0.4–1.2 h, UA 60 W/K) and tent (0.1–0.4 h, UA 40 W/K). Calibrating with two readings replaces them.
- What counts as bad for driving (snow, freezing rain, or dark below freezing), and checking only the hour you set off in.
- Blankets over windows (−10% heat loss); engine-on reheat model; wind at body height = ⅔ of the 10 m wind; a child's body surface area (1.0 m²).
- Sleeping-bag example ratings are typical label values; the user should enter their own bag's numbers.

## Known limits
- Clothing uses the ASHRAE garment table (warmest item: a thick coat, 0.48 clo). Real expedition parkas insulate more, so outdoor times are conservative. Hands, head and wet clothing aren't modeled. Shivering isn't modeled.
- ISO 11079 covers air up to 10 °C and wind 0.4–18 m/s. Warmer air is treated as no cold stress.
- Weather is a forecast: Open-Meteo corrects for the place's elevation but not for a sheltered valley or an exposed ridge.
