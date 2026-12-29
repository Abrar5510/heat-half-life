# Heat Half-Life

**How long until the cold gets dangerous, and what buys you more time.**
*Your place. Your gear. Your people.*

Built for [Hackstead: Winterfest](https://hackstead.devpost.com/) (theme: Winter Emergency Services).

- **Live:** https://heat-half-life.vercel.app
- **Submission text:** [docs/DEVPOST.md](docs/DEVPOST.md)

<p>
  <img src="docs/screenshots/1-what-is-happening.png" width="250" alt="First screen: what is happening? Home, car, outside or tent">
  <img src="docs/screenshots/2-verdict.png" width="250" alt="The verdict for the 2021 Texas freeze replay: leave by 6:56 AM">
  <img src="docs/screenshots/3-buy-time.png" width="250" alt="Steps that buy time, who is at risk first, and the temperature chart">
</p>

## What it is
Three taps, one question per screen: **what is happening** (home, car, outside, tent), **who is with you**, **how cold it is outside**.

**At home with the power out** it doesn't hand you tips. It **measures your house**: read an indoor thermometer or a battery-powered thermostat now (and add what the heating was set to when the power went out), and it works out how fast *your* house is losing heat ("dropping 2.7°F an hour"). Every 30 minutes it asks for another reading and gets more exact. Then it gives **one verdict**: *Stay*, *Leave by 4:30 PM*, *Leave now*, or *Buy time*. The twist: the window to leave safely often closes **before** the house gets dangerous. Your house might hold until 2 AM, but after dark the roads freeze, so it tells you to go at 4:30, not at 1:30 in the morning. It only shows the steps the model can price ("one room: +1h 41m").

In a car, outdoors or in a tent, a live clock counts down to the danger line, with the steps that buy time. An Emergency call button and first aid for danger signs sit in the top bar on every screen. With no signal, tap a temperature and it still works.

It is a website that gives a countdown (the worst case in big type, with the best case beside it) for how long until the cold becomes dangerous for the people with you. It works for:

| Where | What is modeled |
|---|---|
| 🏠 Home, power out | how fast the house cools, against WHO and UK health lines |
| 🚗 Stuck in a car | how fast the cabin cools, then how fast you lose heat |
| ⛺ In a tent | tent air against each person's sleeping-bag rating, plus a pad check |
| 🥾 Outdoors | how fast you lose heat in the wind, plus frostbite times |

Use it **right now** (a live forecast, or your own temperature reading) or **before you go** (a forecast for a trip). Ticking a step that buys time recomputes the clock. There's a replay of the real 2021 Texas freeze. It can be saved for offline use.

**It is not an SOS tool.** It never calls on its own, alerts contacts or tracks you; your location is only used to fetch the weather. A "Call emergency services" button opens your dialer with 911 in the Americas and 112 elsewhere.

## Run it
No build step, and no dependencies.

```bash
npm start      # serves http://localhost:8123
npm test       # 56 tests
```

## How it works
Read [docs/ENGINE.md](docs/ENGINE.md) for the models, the sources behind every number, the moves, and the list of rough guesses and known limits. The short version:

- **Shelter:** `C·dT/dt = −UA·(T − T_out) + body heat`. Your own thermostat readings measure your house instead of a guess.
- **Stay or leave:** the danger time minus the trip, moved earlier if the forecast says the roads are bad then (snow, freezing rain, or dark below freezing; a rough guess).
- **Body:** ISO 11079 heat balance, ported to JavaScript, and checked against 144 results from the reference solver.
- **Every answer is a range**, because real houses and clothing vary.

## Honest limits
- Presets for house, car and tent cooling are **rough guesses** until you measure them. They're labeled that way in the app.
- ISO 11079's limit is a conservative exposure limit, not "hypothermia."
- Hands, head, wet clothing and shivering are not modeled. Not medical advice.

## What I made vs. what AI did
I (the team member) chose the idea, the scope (home, car, tent and outdoors), the rule that it must **not** be an SOS tool, the two moments (before you go, right now), the demo story, and the design calls recorded in [SPEC.md](SPEC.md) under "Decisions". **Claude (Anthropic's AI) wrote most of the code and tests** under my direction, and read the sources behind the numbers. The build is documented step by step in [docs/BUILD_LOG.md](docs/BUILD_LOG.md), including the bugs it found and fixed. The video voiceover is AI-generated.

## Credits and sources
- **ISO 11079 heat balance:** constants and structure ported from [pythermalcomfort](https://github.com/CenterForTheBuiltEnvironment/pythermalcomfort) (MIT License, Copyright the Center for the Built Environment, UC Berkeley).
- **Weather:** [Open-Meteo](https://open-meteo.com/) (CC BY 4.0).
- **Look:** snow photo from [Poly Haven](https://polyhaven.com/a/snow_01) (CC0); Barlow Semi Condensed type (SIL OFL). See [assets/CREDITS.md](assets/CREDITS.md).
- WHO Housing and Health Guidelines (2018); UK Cold Weather Plan, "Making the case"; Environment Canada wind chill index; US National Weather Service wind chill; CDC winter weather safety (car engine, carbon monoxide); ISO 23537 / EN 13537 sleeping-bag ratings; Appalachian Mountain Club sleeping-pad guidance; ASHRAE 55 clothing and activity values; Jussila et al. 2017, *Industrial Health* 55:537 (measured winter clothing insulation).
