# Heat Half-Life: spec

> **How long until the cold gets dangerous, and what buys you more time.**
> *Your place. Your gear. Your people.*

Hackstead: Winterfest, theme **Winter Emergency Services**. Deadline **Dec 20, 2026, 4:00 PM CST** (Dec 21, 3:00 AM PKT).

## The idea in one breath
Other winter-safety apps use averages. Heat Half-Life uses **your** house, **your** gear and **your** people to show a countdown: how long until it gets dangerous, and which moves buy more time. Check it **before you go** (a trip or a forecast storm) or **right when it happens**.

**It is not an SOS tool.** Your phone's built-in SOS is the right way to call for help. This app never sends your location, alerts contacts or calls anyone. It's a planning and decision clock.

## Theme fit
- **Individuals:** a personal countdown and moves.
- **Communities:** the group view ("who's at risk first") for a household or a trip party.
- **First responders:** the same group view ranks who needs help first.
- **Verbs:** prepare (before you go), manage (moves), respond (right now).

## Same clock, different shell
One idea: heat in minus heat out gives the time to a danger line. Only the shell changes.

| Situation | What cools | Model | Danger lines |
|---|---|---|---|
| **Home, power out** | indoor air | Shelter model (below) | Indoor air bands: WHO 18 °C; UK Cold Weather Plan 16 / 12 / 5 °C |
| **Car, stranded** | cabin air, then you | Shelter model → body model (sitting, cabin air, no wind) | ISO 11079 exposure limits |
| **Tent** | tent air vs. your sleeping bag | Shelter model → sleeping-bag label ratings (ISO 23537) + pad R-value check | Bag comfort and limit ratings |
| **Outdoors** | you | Body model (ISO 11079) + frostbite (wind chill) | ISO 11079 limits; Environment Canada frostbite times |

### Shelter model (home, car, tent)
- **Physics:** `C·dT/dt = −UA·(T − T_out) + body heat`, with `tau = C/UA`. Each hour is solved exactly (exponential step).
- **Body heat:** about 100 W per adult and 50 W per child, at rest.
- **Your place (twist 1):** two thermometer readings some minutes apart give **your** shelter's own `tau`, using `tau = −Δt / ln((T₂ − T_eq)/(T₁ − T_eq))`. Half a thermometer step of uncertainty gives an honest range. The presets (drafty / average / tight; car; tent) are **rough guesses** and are labeled that way.
- **Output is a range:** worst to best case. Never a single exact minute.

### Body model (car, outdoors)
- A JS port of the **ISO 11079 duration-limited exposure (DLE)** heat-balance solver, ported from **pythermalcomfort** (MIT-licensed; the source is credited in the README).
- **Inputs:**
  - air temperature (radiant = air)
  - wind at body height, taken as ⅔ of the 10 m wind (a rough guess, labeled)
  - humidity
  - activity (ASHRAE metabolic rates)
  - clothing (ASHRAE 55 garment clo values, summed)
  - air permeability 50 l/m²s (the pythermalcomfort example value)
- **How it runs:** each hour gives the heat storage S (W/m²) for the **neutral** and **minimal** criteria. Heat debt accumulates (and recovers to 0 when S > 0). ISO's limit is 40 Wh/m².
  - **Getting cold** = debt reaches 40 Wh/m² under the neutral criterion.
  - **Danger** = debt reaches 40 Wh/m² under the minimal criterion (ISO's maximum exposure).
  - For vulnerable people (older adult, child, chronic illness), danger = the neutral limit. That's our conservative reading.
- **Validity:** ISO covers air ≤ 10 °C and wind 0.4–18 m/s. Below 0.4 m/s, the wind is clamped to 0.4. Above 10 °C, there's no cold stress.
- **Range:** clothing insulation ±20% (fit, compression, wetness).
- **Conservative by design:**
  - The ASHRAE garment table has nothing warmer than a thick coat, so "all layers" is about 1.7 clo. That is realistic: [Jussila et al. 2017](https://pmc.ncbi.nlm.nih.gov/articles/PMC5718774/) measured full Arctic work clothing at 1.9–2.3 clo and workers' own clothing at 1.2–1.5 clo, and found it insufficient below −10 °C.
  - Shivering, hands, head and wet clothing aren't modeled.
  - All of this is stated in the UI.
- **Level names:** indoors the levels are health lines (*Getting too cold*, *Danger*). On the body they are ISO's limits, so they're called *Getting cold* and *Past the safe limit*, because ISO's limit is a conservative exposure limit, not hypothermia.
- **Default activity outdoors is standing still** (changed Dec 18: the screen is for someone stuck, and assuming walking overstates the time left). Walking is a step to tick.

### Frostbite (outdoors)
- **NWS wind chill:** `WC = 35.74 + 0.6215T − 35.75V^0.16 + 0.4275TV^0.16` (°F, mph; for T ≤ 50 °F and V ≥ 3 mph). Known answer: 0 °F at 15 mph = −19 °F.
- **Environment Canada risk bands** (wind chill in °C):

  | Wind chill (°C) | Exposed skin can freeze in |
  |---|---|
  | −28 to −39 | 10–30 min |
  | −40 to −47 | 5–10 min |
  | −48 to −54 | 2–5 min |
  | −55 or colder | under 2 min |

### Gear check (tent)
- **Sleeping bag:** ISO 23537 label ratings.
  - **Comfort** = the standard woman, relaxed. **Limit** = the standard man, curled.
  - Caution = tent air below comfort. Danger = tent air below limit; for vulnerable people, below comfort.
  - Bag ratings assume one base layer and an insulated pad.
- **Pad:** R ≥ 5 for winter or nights below freezing, R ≥ 2 for three-season (AMC). R-values add when pads are stacked.

### Home: readings and the verdict
- **Readings:** thermostat readings with the heat off, each with a time ("now" or up to 8 h ago, so the setting when the power went out counts). The earliest and latest measure the house (the calibration above). A new one is due every 30 min in live mode.
- **Verdict:** the first danger time minus the trip, moved earlier if the roads are bad then (snow, freezing rain, or dark below freezing, from Open-Meteo's `is_day`, `snowfall`, `weather_code`; a rough guess). Stay / Leave by / Leave now / Buy time. Details in `docs/ENGINE.md`.

### Moves (always recomputed by the model, never hardcoded)
- **Home:**
  - everyone in one room, doors shut (¼ of UA and C, so tau is unchanged and body heat is concentrated)
  - blankets over the windows (UA −10%, a rough guess)
- **Car:** run the engine 10 min each hour with the exhaust pipe cleared (CDC). Modeled as a reheat to 20 °C each hour (a rough guess).
- **Outdoors and car:**
  - add a layer (+0.36 clo: a thick long-sleeve shirt, ASHRAE)
  - get out of the wind (wind → 0.4 m/s)
  - keep moving (outdoors only: 2.0 met walking at 0.9 m/s, ASHRAE)
- **Tent:** gear suggestions ("a bag rated ≤ X", "pad R ≥ 5"), shown as swaps.

### Safety (hard rules)
- **Never suggest** heating with a gas oven, grill, camp stove or generator indoors, a stove or heater inside a tent, or idling a car with a blocked exhaust. Each situation shows a carbon monoxide warning (CDC: generators at least 20 ft from windows and doors).
- Show "Estimates only, not medical advice."

## Modes
- **Right now:** your city's live forecast, starting this hour, 72 h.
- **Before you go:** a place, a date (up to 16 days ahead) and a start time, 48 h from there.
- **Replay:** the 2021 Texas freeze (Austin, Feb 15, 2021, Open-Meteo archive), for the demo.

## Demo story (video, 3–5 min)
1. **Hook:** "Your place. Your gear. Your people."
2. **Act 1, before you go:** a family camping trip. The gear check shows the kid's bag fails at 3 AM. Swap the bag and add a pad, and the clock turns green.
3. **Act 2, right now:** the 2021 Texas freeze at home. Nani reaches the danger line in hours. One room buys time. Who's at risk first.
4. A quick look at how it works, then what was learned.

## Decisions (the user's own calls, for the "what I made" section)
- Picked Heat Half-Life over five other ideas, for its originality.
- Widened it from "home only" to **any situation**: home, car, tent, outdoors.
- **Not an SOS tool.** The phone's SOS covers that.
- **One "Call emergency services" button** (Dec 18): opens the dialer only; the label names no country's number.
- **Reworked the execution** (Dec 18): the idea held up but the app was hard to use in a hurry. Now one question per screen (where → who → how cold), then a **live clock** that counts down in real time, with the worst case shown big and the best case beside it, person cards, and a "+time" pop when a step is ticked. Night (dark) theme; less text.
- **Second rework** (Dec 18): still too generic, "static instructions everybody knows". Picked from three directions Claude proposed: **the house is the sensor** (a log of thermostat readings measures your own house) and **one verdict** (stay, leave by, leave now, buy time) that knows the roads can close before the house gets dangerous. Home is the flagship; the tips with no number are gone, and the cards are flattened.
- Wanted **both moments:** before you go and right now.
- Pitch focus: "Your place. Your gear. Your people."
- Demo: the **whole-household** persona; the **2021 Texas freeze replay**.
- **°F by default with a °C toggle.**
- The responder view became a **group view**.
- Hosting on **Vercel**; **AI voiceover** for the video; started fresh after the first prototype.

## Stack
- Static HTML/CSS/JS (ES modules), no framework and no build step.
- Tests: `node --test`.
- Weather: Open-Meteo forecast, archive and geocoding (free, no API key, CC BY 4.0).
- Hosting: Vercel, from the public GitHub repo.
