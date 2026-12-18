# Devpost submission draft

Fill the Devpost form from this file. **Only the submit click, the video upload and the .xyz domain are yours to do.**

## Links
- **Live site:** https://heat-half-life.vercel.app
- **Code:** https://github.com/Abrar5510/heat-half-life
- **Video:** *(upload `video/out/heat-half-life-demo.mp4` to YouTube or Vimeo, then paste the link here)*

## Name
Heat Half-Life

## Tagline (one line)
How long until the cold gets dangerous, and what buys you more time.

## Description (paste into Devpost)

### What it does
Heat Half-Life is a website that answers one question: **how long until the cold gets dangerous for the people I'm with, and what buys more time?**

Most winter-safety tools give averages and tips. This one uses **your place, your gear and your people**. It is built to be used in a hurry, in the dark: three taps, one question per screen (what is happening, who is with you, how cold it is outside; a tapped temperature works with no signal). Then a **live clock** counts down to the danger line for whoever is at risk first. It shows the worst case in big type, because that's the safe number to plan on, with the best case beside it. A **Do this now** list shows how much time each step buys, and ticking one makes the clock jump. Every person gets a card showing who is at risk first. An Emergency call button and first aid for danger signs are in the top bar on every screen.

You can use it **before you go** (check a trip's forecast: will this sleeping bag be enough at 3 AM?) or **right now** (a live forecast for your city). A checklist step that buys time shows how many minutes or hours it adds, and that number is recomputed from the model, not typed in. A built-in replay of the 2021 Texas freeze shows it on a real disaster.

It is **not** an SOS tool. It never calls on its own, alerts anyone or tracks you. A "Call emergency services" button opens your dialer (911 in the Americas, 112 elsewhere); you still have to press call.

### How we built it
- Plain HTML, CSS and JavaScript (ES modules). No framework and no build step. Hosted on Vercel from a public GitHub repo.
- **Shelter model:** Newton's law of cooling for a home, car or tent, solved exactly each hour. Two thermometer readings let you measure *your* shelter's cooling rate instead of guessing.
- **Body model:** a JavaScript port of the ISO 11079 cold-exposure heat balance (from the MIT-licensed pythermalcomfort library), checked against 144 reference results from the original.
- **Frostbite:** NWS/Environment Canada wind chill and frostbite-time bands. **Sleeping bags:** ISO 23537 comfort and limit ratings, and pad R-values.
- **Indoor danger lines:** WHO 2018 and the UK Cold Weather Plan.
- **Weather:** Open-Meteo (free, no key): live forecasts, up to 16 days ahead, and the 2021 archive.
- 44 automated tests (`npm test`). Every number is a range, and anything that is a guess is labeled "rough guess".

### What I made vs. what AI and tools did
**My decisions:**
- I chose the idea (a countdown that uses your own place, gear and people) over five other ideas.
- I widened it from "home only" to any situation: home, car, tent and outdoors.
- I decided it must **not** be an SOS tool: it never calls on its own, alerts anyone or tracks you. I kept one button that opens the dialer for emergency services, labelled so it makes sense outside the US.
- I wanted both moments, before you go and right now, and the pitch "Your place. Your gear. Your people."
- I chose the demo story (a whole household in the 2021 Texas freeze), °F with a °C toggle, the group view, Vercel, and the AI voiceover.

**What AI did:** Claude (Anthropic's AI) wrote most of the code and the tests while I directed, reviewed and tested. I did not hand-write the code. Claude also found and read the sources for the numbers. The voiceover in the video is AI-generated (HyperFrames).

**Tools and sources:** Claude Code, Node.js, Vercel, Open-Meteo, pythermalcomfort (ISO 11079 constants, MIT), a snow photo from Poly Haven (CC0), the Barlow typeface (SIL OFL), and the WHO, UK Cold Weather Plan, Environment Canada, CDC, ISO 23537 and Jussila et al. 2017 sources listed in the README.

### What I learned
- A single exact number would be a lie. Real homes and clothes vary, so a range with honest labels is better than a precise-looking guess.
- Testing against a reference solver shows the maths is right, but the answers also have to make sense. My first version said you'd be in danger in about an hour on a mild day. The physics was right, and my inputs and labels were not.
- Cold safety is mostly about the next few hours, so an app should show that clock and what changes it.
- The strongest move changes with the situation: one room for a house, getting out of the wind outdoors.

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
| Demo video, 3–5 minutes | ⬜ the rendered file shows the **old screens** (before Dec 18); re-record, then upload and check the link |
| Link to code | ✅ public GitHub repo |
| Working live link | ✅ checked after the last push |
| Description: does / built with / learned / tools and what you wrote | ✅ sections above |
| Submitted before **Dec 20, 4:00 PM CST** (**Dec 21, 3:00 AM PKT**) | ⬜ **you** |
| Eligibility: age 13–18, team of 1–4, built after the hackathon began | ⬜ **you** confirm |
| No address, school, phone or passwords in anything public | ⬜ **you** skim the video and repo |

## Your steps, in order
1. Watch `video/out/heat-half-life-demo.mp4` all the way through. You're the one presenting it, so change anything that doesn't sound like you (edit `video/script.json`, then ask Claude to re-render).
2. Upload it to YouTube (unlisted is fine) or Vimeo.
3. Read the description above and make sure every "I" statement is true for you.
4. Submit on Devpost.
5. When the .xyz code arrives by email, ask a parent or guardian to register the domain.
