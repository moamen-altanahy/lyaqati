# لياقتي — Lyaqati

A landing page for a fitness app whose planner actually builds a weekly workout. Pick a goal, level, number of days, the equipment you own and your body weight, and the app returns a full week: real exercises, sets, reps, rest, session length, and energy burned. Every number is computed; nothing is a mock-up.

- **Live:** https://moamen-altanahy.github.io/lyaqati/
- **API:** https://lyaqati.vercel.app/api/meta

[![CI](https://github.com/moamen-altanahy/lyaqati/actions/workflows/ci.yml/badge.svg)](https://github.com/moamen-altanahy/lyaqati/actions/workflows/ci.yml)

**Stack:** TypeScript (strict) · Node 22 · PostgreSQL 16 · Jest · Playwright
**Tests:** 34 unit tests under Jest, 16 API end-to-end checks and 8 Playwright browser tests run on every push. The badge is the latest CI run; the app's own [/status](https://lyaqati.vercel.app/status) page prints the counts from that run.

## Layout

- `src/` — the TypeScript source: `src/lib/` (planner maths, hardening, logging, status page), `src/api/` (the routes the host deploys), `src/server.ts`, `src/ui.ts`.
- `npm run build` compiles `src/` to the paths the app and the host already use (`lib/`, `api/`, `ui.js`, `server.js`), so the routing and the static output do not change.
- `tests/` — Jest unit suites (`*.test.ts`), the API end-to-end suite (`api.e2e.mjs`) and the browser suite (`e2e/web.spec.ts`).

## What it does

1. **Planner** — goal (strength, muscle, fat loss, general fitness), level, 2–6 days, equipment chips, exercises per session, body weight.
2. **Plan** — a split chosen by day count (2 = full body twice, 3 = push/pull/legs, 4 = upper/lower twice, 5 = push/pull/legs + upper/lower, 6 = push/pull/legs twice), each session filled from real exercises that match the chosen muscles, equipment and level. No two sessions in a row are identical, and a plan that cannot be filled at your equipment is refused rather than padded.
3. **Numbers on the plan** — sets and reps by goal, rest by goal, session length from `5 min warm-up + Σ sets × (reps × seconds-per-rep + rest)`, weekly minutes, and calories from the MET formula.
4. **Saved plans** — a plan can be saved to Postgres and reopened by its six-character code (`?code=2B75F3`).
5. **Exercise sheet** — tap any exercise for its real instructions from the catalogue and alternatives for the same muscle.
6. **Waitlist** — a real signup stored in the database, with the count shown on the page.

## Data

- **Exercises:** [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (`dist/exercises.json`, public domain) — **876 exercises**, each with level, equipment, primary and secondary muscles, force, mechanic, category and step-by-step instructions. Loaded into Postgres: 525 beginner, 17 muscle groups, 13 equipment kinds.
- **Energy:** MET values from the **Compendium of Physical Activities** — strength exercise 3.5, vigorous strength 6.0, calisthenics 3.8. Calories = `MET × 3.5 × kg / 200 × minutes`. It is an estimate, and the page says so.

## Core logic

`lib/planner.js` (pure, no I/O):

- `buildPlan` — split by day count, exercise selection per focus with a seeded deterministic pick, sessions built per goal.
- `pickForFocus` — respects level (a beginner never gets intermediate or expert movements) and the chosen equipment, and covers each muscle group of the focus before filling.
- `sessionFor` — sets, reps and rest per goal; minutes from work plus warm-up.
- `calories` — the MET formula, refusing a non-positive weight.
- `validatePlan` — session count, minimum exercises per session, sane sets/reps, no two identical sessions in a row.

10 unit tests: `node --test tests/planner.test.js`.

`scripts/verify-live.js` against the deployed API: catalogue count 876, four goals, a beginner body-weight plan (3 sessions, at least 4 exercises each, weekly minutes equal to the sum of sessions), reopening the saved plan by code, 404 for an unknown code, an impossible equipment set refused with 400, unknown goal / out-of-range days / impossible weight refused, real instructions returned for an exercise, and a bad email refused while a good one is stored.

## Run it locally

```bash
git clone https://github.com/moamen-altanahy/lyaqati
cd lyaqati
npm install
export DATABASE_URL="postgresql://user:pass@host/db?sslmode=require"
node scripts/init-db.js
node scripts/seed.js
node --test tests/planner.test.js
node server.js                     # http://localhost:3000
node scripts/verify-live.js http://localhost:3000
```

## Screenshot

`docs/planner.png` — the landing page and a saved plan at 390 px.

## Stack

Static page (RTL Arabic, no framework) on GitHub Pages · Node serverless functions on Vercel · PostgreSQL on Neon.

## Note

This is the web version of the app concept: the plan, the numbers and the saved plan are real; there is no native app yet, which is what the waitlist is for. Exercise names and instructions are in English because that is how the open catalogue publishes them.
