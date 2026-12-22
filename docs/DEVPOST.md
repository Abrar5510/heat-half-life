# Devpost submission draft

Fill the Devpost form from this file. **Only the submit click, the video upload and the .xyz domain are yours to do.**

## Links
- **Live site:** https://heat-half-life.vercel.app
- **Code:** https://github.com/Abrar5510/heat-half-life
- **Video:** *(upload `video/out/heat-half-life-demo.mp4` to YouTube or Vimeo, then paste the link here)*. Re-recorded Dec 18 on the new screens, 3:06 long.
- **Gallery images (3:2):** `video/out/gallery/01-cover.jpg` (also the thumbnail) to `06-car.jpg`, made by `video/gallery.mjs` from the same screenshots as the video.

## Name
Heat Half-Life

## Tagline (one line)
How long until the cold gets dangerous, and what buys you more time.

## Elevator pitch (Devpost, 200 characters max)
Power out in a winter storm? Read your thermometer and it measures how fast your house is cooling, then gives one verdict for your family: stay, leave by a set time, or buy time.

## Description (paste into Devpost)

### Inspiration
The theme was Winter Emergency Services. When I looked at winter-safety advice, it was the same tips everywhere: layers, blankets, stay inside. None of it answers what a family actually has to decide when the power goes out in a storm: do we stay, and if not, when do we have to go? The 2021 Texas freeze, when millions of homes lost power for days, showed how much that decision matters.

### What it does
Heat Half-Life is a website that answers one question: **how long until the cold gets dangerous for the people I'm with, and what buys more time?**

Most winter-safety tools give averages and tips everybody already knows. This one uses **your place, your gear and your people**, and it doesn't hand you tips: it **measures and decides**. It is built to be used in a hurry, in the dark: three taps, one question per screen (what is happening, who is with you, how cold it is outside; a tapped temperature works with no signal).

**When the power goes out at home, your house becomes the sensor.** Read any indoor thermometer (or a battery-powered thermostat) now, add what the heating was set to when the power went out, and it works out how fast *your* house is losing heat ("dropping 2.7°F an hour, measured from your readings"). Every 30 minutes it asks for another reading and gets more exact.

**Then it gives one verdict:** *Stay*, *Leave by 4:47 PM*, *Leave now*, or *Buy time*. The surprising part is that **the window to leave safely often closes before the house gets dangerous.** With the live Minneapolis forecast on Dec 18, 2026 (two people, house guessed), the house holds until about 7:10 PM, but it's dark and below freezing from 5:17 PM, so it says leave by 4:47 PM, before the roads turn bad. In the 2021 Texas freeze replay (with the house's insulation still guessed), it's snowing until 6 AM and the grandmother reaches her danger line at 7:26, so the window is under an hour: *leave by 6:56 AM, not before 6:00*, in the dark, driving slowly. Tick "everyone in one room" and the window moves into daylight: *leave by 8:37 AM, not before 8:00*. Add readings that show a drafty house (68°F to 62°F in two hours) and her line arrives while it's still snowing: the verdict becomes *Buy time*. It only shows steps the model can put a number on.

In a car, outdoors or in a tent, a **live clock** counts down to the danger line for whoever is at risk first, with the steps that buy time. An Emergency call button and first aid for danger signs are in the top bar on every screen.

You can use it **before you go** (check a trip's forecast: will this sleeping bag be enough at 3 AM?) or **right now** (a live forecast for your city). A checklist step that buys time shows how many minutes or hours it adds, and that number is recomputed from the model, not typed in. A built-in replay of the 2021 Texas freeze shows it on a real disaster.

It is **not** an SOS tool. It never calls on its own, alerts anyone or tracks you. A "Call emergency services" button opens your dialer (911 in the Americas, 112 elsewhere); you still have to press call.

### How I built it
- Plain HTML, CSS and JavaScript (ES modules). No framework and no build step. Hosted on Vercel from a public GitHub repo.
- **Shelter model:** Newton's law of cooling for a home, car or tent, solved exactly each hour. Your own thermostat readings measure *your* house's cooling rate instead of guessing, and each new reading narrows the range.
- **Stay or leave:** the first danger time minus the trip, moved earlier when the forecast says the roads are bad then (snow, freezing rain, or dark below freezing, from Open-Meteo's daylight, snowfall and weather codes; a labeled rough guess).
- **Body model:** a JavaScript port of the ISO 11079 cold-exposure heat balance (from the MIT-licensed pythermalcomfort library), checked against 144 reference results from the original.
- **Frostbite:** NWS/Environment Canada wind chill and frostbite-time bands. **Sleeping bags:** ISO 23537 comfort and limit ratings, and pad R-values.
- **Indoor danger lines:** WHO 2018 and the UK Cold Weather Plan.
- **Weather:** Open-Meteo (free, no key): live forecasts, up to 16 days ahead, and the 2021 archive.
- 56 automated tests (`npm test`). Every number is a range, and anything that is a guess is labeled "rough guess".

### Challenges
- **Useful, not just correct.** My first working version gave tips everybody already knows. I rebuilt it twice: first as one question per screen with a live clock, then around the house as the sensor and one verdict.
- **Answers that make sense.** An early version said you'd be in danger in about an hour on a mild day. The physics was right; my inputs and labels were not.
- **Bugs the tests missed.** A code review found that someone stuck in a car was being modelled as walking, so the times were 2 to 4 times too long. Live clock times were up to 59 minutes off the countdown. Darkness alone turned every winter night into "Buy time". All fixed.
- **Honest numbers.** Every answer is a range, and anything guessed is labelled as a guess.

### What I made vs. what AI and tools did
**My decisions:**
- I chose the idea (a countdown that uses your own place, gear and people) over five other ideas.
- I widened it from "home only" to any situation: home, car, tent and outdoors.
- I decided it must **not** be an SOS tool: it never calls on its own, alerts anyone or tracks you. I kept one button that opens the dialer for emergency services, labelled so it makes sense outside the US.
- After the first working version, I judged it generic: it gave tips everybody knows. From three directions Claude proposed, I picked making the house the sensor (your own readings), one stay-or-leave verdict that knows the roads can close before the house does, and making the power outage at home the main story.
- I wanted both moments, before you go and right now, and the pitch "Your place. Your gear. Your people."
- I chose the demo story (a whole household in the 2021 Texas freeze), °F with a °C toggle, the group view, Vercel, and the AI voiceover.

**What AI did:** Claude (Anthropic's AI) wrote most of the code and the tests while I directed, reviewed and tested. I did not hand-write the code. Claude also found and read the sources for the numbers. The voiceover in the video is AI-generated (HyperFrames).

**Tools and sources:** Claude Code, Node.js, Vercel, Open-Meteo, pythermalcomfort (ISO 11079 constants, MIT), a snow photo from Poly Haven (CC0), the Barlow typeface (SIL OFL), and the WHO, UK Cold Weather Plan, Environment Canada, CDC, ISO 23537 and Jussila et al. 2017 sources listed in the README.

### What I learned
- A single exact number would be a lie. Real homes and clothes vary, so a range with honest labels is better than a precise-looking guess.
- Testing against a reference solver shows the maths is right, but the answers also have to make sense. My first version said you'd be in danger in about an hour on a mild day. The physics was right, and my inputs and labels were not.
- Cold safety is mostly about the next few hours, so an app should show that clock and what changes it.
- The strongest move changes with the situation: one room for a house, getting out of the wind outdoors.
- The real decision isn't "how long do I have", it's "when do I have to leave". The roads can close (dark, ice, snow) hours before the house gets dangerous, so waiting for the house to get cold is the trap.

## Built with
html, css, javascript, vercel, open-meteo, iso-11079, claude-code

## Honest limits (also in the app)
- ISO 11079 limits are conservative exposure limits, not "you will get hypothermia."
- House, car and tent cooling presets are rough guesses until you measure. The "run the engine" move is a rough model.
- Hands, head, wet clothing and shivering are not modeled. Not medical advice.

## Under-18 reminder
The free .xyz domain code arrives by email after you submit. A parent or guardian must register it.

## Before you press submit (checklist from CHALLENGE.md)
| Requirement | State |
|---|---|
| Working project | ✅ live site above |
| Demo video | ✅ re-recorded Dec 18 on the new screens, **3:06**. ⬜ upload it and paste the link. Note: the overview asks for **3–5 minutes**, but the Devpost submit page says **3 minutes or less**, so 3:06 is a compromise; ask the organizers if it matters |
| Link to code | ✅ public GitHub repo |
| Working live link | ✅ checked after the last push |
| Description: does / built with / learned / tools and what you wrote | ✅ sections above |
| Submitted before **Dec 20, 4:00 PM CST** (**Dec 21, 3:00 AM PKT**) | ⬜ **you** |
| Eligibility: age 13–18, team of 1–4, built after the hackathon began | ⬜ **you** confirm |
| No address, school, phone or passwords in anything public | ⬜ **you** skim the video and repo |

## Devpost draft state (Dec 19)
The draft at devpost.com (project "Heat Half-Life", 2/4 steps) has the name, pitch, thumbnail, story, tags, both links and six captioned images saved. **Not done:** the video link (required), the terms checkbox, and Submit.

## Your steps, in order
1. Watch `video/out/heat-half-life-demo.mp4` all the way through. You're the one presenting it, so change anything that doesn't sound like you (edit `video/script.json`, then ask Claude to re-render).
2. Upload it to YouTube (unlisted is fine) or Vimeo.
3. Read the description above and make sure every "I" statement is true for you.
4. Submit on Devpost.
5. When the .xyz code arrives by email, ask a parent or guardian to register the domain.
