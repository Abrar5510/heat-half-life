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
