# Build log

A running record of each phase: what was built, how it was checked, and what broke and got fixed. The design and its sources are in [SPEC.md](../SPEC.md). The plan has phases 0–6.

All times are PKT (UTC+5). Deadline: Dec 21, 2026, 3:00 AM PKT (Dec 20, 4:00 PM CST).

## Phase 0: setup (Dec 17)
- **Spec:** rewrote `SPEC.md` with the final pitch: four situations, two modes, and the model for each situation, with its sources.
- **Clean slate:** moved the earlier house-only prototype to the Trash (the user chose to start fresh).
- **Sources checked before any code**, so no number is invented:
  - **ISO 11079 DLE solver:** read the source of pythermalcomfort's `ireq.py` (MIT): skin temperature `33.34 − 0.0354·M`, the 40 Wh/m² limit, and the air-insulation and wind corrections. Installed pythermalcomfort in a scratch environment as a **test oracle** for the JS port.
  - **Environment Canada wind-chill risk bands:** read from canada.ca (10–30, 5–10, 2–5, and under 2 minutes).
  - **CDC:** run the engine 10 min each hour and keep the exhaust clear. **AMC:** pad R ≥ 5 in winter. **ISO 23537:** comfort and limit definitions.
  - **Clothing:** the US Army clothing reports were blocked (HTTP 403), so clothing uses **ASHRAE 55** garment values. The UI states that outdoor times are conservative.
- **Repo:** git, `.gitignore`, a skeleton page, `package.json` (`npm test` runs `node --test test/`).
- **Repo and hosting:** public repo https://github.com/Abrar5510/heat-half-life; Vercel project `heat-half-life` is connected to it, so every push to `main` deploys. Production URL: https://heat-half-life.vercel.app.
- **Check:** `curl` returns HTTP 200 and the skeleton page. (Per-deployment URLs redirect to Vercel sign-in; only the production alias is public.)

## Phase 1: the engine (Dec 17–18)
- **Built:** `iso11079.js`, `body.js`, `shelter.js`, `windchill.js`, `gear.js`, `scenario.js` and `weather.js`. See [ENGINE.md](ENGINE.md).
- **Check:** `npm test` runs 42 tests, all passing.
  - The ISO 11079 port matches the reference solver (pythermalcomfort) on all 144 oracle cases × 2 criteria.
  - Live weather verified against the real Open-Meteo API: replay, geocoding, right-now (72 h), before-you-go (48 h), a bad city name and a date too far ahead.
- **Problems found and fixed:**
  1. *The docs example failed:* when the body gains heat (storage > 0) my `durationLimitedHours` returned a negative number where the reference says "more than 8 hours". Now returns Infinity.
  2. *Plausibility check failed, "danger in about an hour at 8 °C".* The ISO port was right; my inputs were off. I (a) found measured clothing values to confirm the ASHRAE total of about 1.7 clo is realistic (Jussila et al. 2017: 1.2–2.3 clo), (b) changed the outdoor default from standing to walking, and (c) renamed the body levels from "Danger" to "Past the safe limit", because ISO's limit is a conservative exposure limit, not hypothermia.
  3. *Frostbite band lookup was too lenient:* now rounds the wind chill to a whole number first, as Environment Canada does.
  4. *Confusing error for dates too far ahead* (a raw HTTP 400): now validated up front with a plain message.
- **Source note:** the US Army clothing reports (DTIC) returned HTTP 403, so clothing uses the ASHRAE table, cross-checked against Jussila et al.
- **Finding:** at very low temperatures (−25 °C), no move buys more than a few minutes. That's honest; the demo should use milder conditions where the moves visibly matter.

## Phase 2: the app (in progress, Dec 17)
- **Written, not yet run in a browser:** `src/app.js` (state and events), `src/ui/format.js`, `src/ui/chart.js`, `src/ui/views.js`, `src/ui/setup.js`.
- **Still to do:** `index.html` and `style.css` (the live site is still the skeleton), then verify in the browser (four situations, three modes, bad inputs, 375 px mobile, no console errors), then commit and push.
- **To check when wiring:** `app.js` was written against the engine from memory. Check the element ids it expects (`#hero`, `#moves`, `#group`, `#extra`, `#safety`, `#legend`, `#chart`, `#chart-title`, `#wx-summary`, `#status`, `#place`, `#unit`, `#people`, `#clothing`, `#add`, `#start`, `#preset`, `#preset-row`, `#activity`, `#calibrate`, `#cal-*`, `#city`, `#city-form`, `#locate`, `#plan-start`) and the `data-situations` / `data-mode` attributes.

### Phase 2 result (Dec 18)
- **Built:** `index.html`, `style.css`, wired to `src/app.js`. One page, no framework or build step.
- **Checked in the browser** (local server, then desktop and 375 px):
  - All four situations give a result and sensible moves; unit toggle works; no console errors.
  - "Right now" and "Before you go" with a real place (Denver), a bad city name, a date too far ahead, and no place chosen: each shows a plain message.
  - Calibration: good readings change the answer (6 h 26 m → 6 h 4 m worst case); readings where the temperature rose give a clear error; reset works.
  - No sideways scroll on a phone.
- **Found and fixed while testing:**
  1. The tent result said "between 1:00 AM and 1:00 AM" when the answer was already "now". It now says "Already".
  2. "Keep moving" was offered to someone already walking. It's now hidden then.
  3. Switching to "Right now" with no place left the old replay numbers on screen. It now clears them and asks for a place.
  4. The start-temperature box was set in °C even when showing °F.
  5. Phone chart time labels ran together; spaced out.
- **Wrong "finding", corrected in the review below:** I first reported that "run the engine" buys only about 2 minutes and called it honest. It was partly a bug (see *Code review*).

## Phase 3: Devpost draft (Dec 18)
- **Written:** `docs/DEVPOST.md`, the four-part description (what it does, how it was built, what I made vs. what AI did, what I learned), links, honest limits, and the under-18 domain reminder. Built from the SPEC.md decisions log.
- **Not done by me, by design:** opening the Devpost form, uploading the video and clicking submit are the team member's; the form's exact fields (and whether a video is required for an early submit) are unverified because that needs their sign-in.

## Phase 4: offline, README, review (Dec 18)
- **Built:** `manifest.webmanifest`, `icon.svg`, `sw.js` (app shell cached, stale-while-revalidate), a "Save this plan for offline" button (localStorage), and a fallback that opens the saved plan when the weather service can't be reached.
- **Checked in the browser:** the service worker registers, all 17 shell files are cached, saving works, and with `fetch` forced to fail the app shows the saved plan with a clear message. No console errors.
- **Review pass (done by hand, no review agent run):** every HTML-building function escapes user text (names, labels) with `esc()`; the other interpolations are numbers or constants. `localStorage` access is wrapped so private browsing can't crash the app.
- **README.md** written, with credits (pythermalcomfort MIT, Open-Meteo CC BY 4.0, the sources) and the made-vs-AI statement.
- **Skipped for now:** a separate visual polish pass. The page was checked at desktop and 375 px widths.

## Phase 5: demo video (Dec 18)
- **Built:** `video/` scripts. `capture.mjs` drives the live site in headless Chrome and screenshots it; `tts.mjs` makes the AI voiceover with HyperFrames TTS (Kokoro, never the macOS `say` voice); `gen.mjs` builds the HyperFrames composition; `npx hyperframes render` makes the MP4. Output: `video/out/heat-half-life-demo.mp4` (not committed).
- **To rebuild:** `uv venv -p 3.13 video/.venv && uv pip install -p video/.venv/bin/python kokoro-onnx soundfile`, then in `video/`: `npm i`, `npx hyperframes init hf --example blank --non-interactive --skip-skills`, `node capture.mjs`, `node tts.mjs`, `mkdir -p hf/assets && cp shots/*.png audio/*.wav ../icon.svg hf/assets/`, `node gen.mjs`, `cd hf && npx hyperframes render -o ../out/heat-half-life-demo.mp4`.
- **Checked:** HyperFrames check passes; sample frames reviewed; the file has an audio track (mean −23 dB) and runs about 3:54, inside the 3–5 minute rule; two narration clips transcribed to check pronunciation; every number the narration quotes was compared with the screenshot under it.
- **Found and fixed after a second-opinion review of the first cut:** Act 1's gear list was too small to read; bag ratings showed °C while the app was set to °F (a real app bug); one line said plausibility "caught a bug the tests missed", which overstated it; the gear check said "tonight" for the coldest point of the whole forecast.
- **Not included:** background music (the local music model isn't installed) and burned-in captions.
- **The screenshots use a live forecast** (Flagstaff, taken Dec 18 for the trip starting Dec 21), so a later re-capture will show different numbers and the narration must be re-checked.

## Code review before submission (Dec 18)
A review agent read the app code. It found 8 real problems that the tests had missed; all are fixed.
1. **Critical:** someone stuck in a car was modelled as *walking* (the outdoor setting leaked into the car), so times were about 2 to 4 times too long. They're now modelled sitting.
2. The "Already in danger" message at home didn't say to leave. It does now.
3. Restoring a saved plan didn't update the form, and any weather error (even a wrong date) triggered it. Now only a network failure does, and the form matches.
4. Old results stayed on screen after switching mode with no place chosen.
5. "Run the engine" was nearly invisible because only the cold end of each hour was recorded. The car now uses the true hourly average, and when a move only helps in the best case the app says so.
6. A slow weather request could overwrite a newer one.
7. The "Measured" note showed under other situations.
8. "Getting too cold in already".

Also: the service worker is now network-first, after a test showed old and new files could mix. 43 tests pass, and the fixes were checked in the browser.

## Phase 6: final submission prep (Dec 18)
- `docs/DEVPOST.md` holds the four-part description, links, and a checklist mapped to the rules in `CHALLENGE.md`, with what is done and what only the team member can do.
- **Left for the team member:** watch the video, rewrite any "I" line that isn't in their words, upload it, submit on Devpost, and have a parent or guardian register the .xyz domain.
- **Skipped from the plan:** the design-taste visual polish pass. The page was checked at desktop and phone widths only.

## Phase 7: reworking the execution (Dec 18)
- **Why:** the team member judged the idea strong but the app hard to use in an emergency. On a phone you scrolled past a call box, four buttons and a weather form before seeing any answer; the "countdown" was static text like "6h 26m to 13h 6m"; and the people setup, the core of the pitch, was hidden in a collapsed box. They chose a step-by-step flow with a live clock, and asked for less text, a less generic look and clearer numbers.
- **Built:** one question per screen (what is happening → who is with you → how cold), with the step in the URL hash so the phone's Back button works. The result screen has a live clock that counts down in real time (only for "right now"; a replay or a planned trip stays still), with the worst case in big type and the best case beside it; a "+1h 41m" pop when a ticked step buys time; a card per person ordered by who is at risk first; and an Emergency call button plus danger-sign first aid in the top bar on every screen. Night theme. The engine is unchanged: the Texas replay still gives 6h 26m to 13h 6m.
- **Found and fixed while checking:** the first version of the clock counted from the top of the forecast hour, which made anyone with under an hour left show "Now" (the model starts from the moment you open it); a planned trip that fails from the start told the planner to call emergency services, and now says to change the gear; iPhones had no minus key on the temperature box.
- **Checked** at phone width (375 px): all four situations, the replay, a tapped temperature, city search with a live forecast, a planned tent trip, save → reload → open saved, °C, Back, and the danger-signs sheet. 44 tests pass.
- **Not done yet:** the demo video shows the old screens and has to be re-recorded.

## Phase 8: from telling to measuring and deciding (Dec 18)
- **Why:** the team member judged the reworked app still generic. Most home steps were tips anyone knows (layers, a warm drink, save your battery) with no number from the model, the screen was a stack of cards, and the part nobody else does (measuring your own house) was hidden under "Make it more accurate". Claude proposed three directions; they chose the house as the sensor plus one verdict, with home as the flagship, and the leave window.
- **Built:**
  - **Your house, measured:** a log of thermostat readings (with a "when" so the setting at the moment the power went out counts). Two or more give the house's own cooling rate, shown as "dropping 2.7°F an hour, measured from your readings". In live mode a new reading is due every 30 minutes (the panel turns orange, the tab title changes and the phone vibrates).
  - **One verdict:** Stay, Leave by a time, Leave now, or Buy time. It comes from the first person's danger time and the forecast's bad-driving hours (snow, freezing rain, dark below freezing). In the Texas replay with a guessed house: leave by 6:56 AM, not before 6:00 (snowing until then), in the dark. Ticking "one room" moves it to daylight: "Leave by 8:37 AM, not before 8:00 AM". With readings showing a drafty house (68°F to 62°F in 2 h), Nani's line comes while it's still snowing: "Buy time". With a live Minneapolis forecast: the house holds until 2:45 AM, but it gets dark and below freezing at 5 PM, so leave by 4:30 PM.
  - **Less on screen:** home keeps only the two steps the model can price; people with the same time share one row (and the list hides for one person); sections are flat strips under one card.
- **Found and fixed while checking:** clock times in live mode counted from the top of the forecast hour while the countdown counted from the real minute (up to 59 minutes apart); "Leave by Mon" read badly; the big call button showed on "Buy time" six hours ahead (it now shows only once someone is past the line; Emergency is always in the top bar).
- **Checked** at phone width: the replay (guess, then readings, then a move), a tapped temperature with past and current readings (due state, restart at now), a live city forecast with road data, the car screen, and °C. 54 tests pass, no console errors.
- **Found and fixed after a second-opinion review:** readings were wiped whenever the weather source changed (a tapped temperature, then a city once signal came back); now only the replay clears them. Darkness alone turned every winter night into "Buy time"; now only snow and freezing rain do, and a trip in the dark gets "drive slowly". The copy no longer claims most thermostats still show the temperature without power (many go blank). The Devpost numbers now say which house and which date they come from.
- **Not changed:** car, tent and outdoors screens. Background reminders when the phone is locked (would need push notifications).

## Phase 9: new demo video and the Devpost form (Dec 18–19)
- **Video re-recorded** on the new screens: `video/capture.mjs` now drives the step-by-step app at phone size (390 px), with the Texas replay as the story (guessed house → one room → two readings → "Buy time"), then a live Minneapolis forecast and the car screen. The narration in `video/script.json` was checked against the captured screen text. The voiceover is HyperFrames TTS (Kokoro), never macOS `say`. Output: `video/out/heat-half-life-demo.mp4`, **3:06**, 1920×1080, with an audio track.
- **Length:** the hackathon overview asks for 3–5 minutes, but the Devpost submit page says "3 minutes or less". 3:06 sits between them.
- **Gallery:** `video/gallery.mjs` makes six 3:2 images (`video/out/gallery/`) from the same screenshots.
- **Devpost draft filled, not submitted:** name, elevator pitch, thumbnail, the story (from `docs/DEVPOST.md`, with Inspiration and Challenges added because Devpost asks for them), built-with tags, live and GitHub links, and the six images with captions. The required video link is empty until the video is on YouTube or Vimeo.
- **Found while doing it:** the render failed with 0.9 GB free on the system disk. It worked with `TMPDIR` set to a folder on the project drive. The Minneapolis numbers in the description were from earlier that day and now match the video.
- **Rebuild:** in `video/`: `node capture.mjs`, `node tts.mjs`, `cp shots/*.png audio/*.wav ../icon.svg ../assets/fonts/barlow-*.woff2 ../assets/texture/snow.jpg hf/assets/`, `node gen.mjs`, `cd hf && TMPDIR=<a folder with space> npx hyperframes render -o ../out/heat-half-life-demo.mp4`, then `node gallery.mjs`. A live forecast changes, so re-check the narration after any re-capture.
