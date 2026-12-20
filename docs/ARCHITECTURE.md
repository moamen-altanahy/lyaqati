# Architecture — Lyaqati (لياقتي) workout planner

**What it is.** A landing page for a fitness app whose planner actually builds a week: pick a goal, a level, two to six days, the
equipment you own and your body weight, and it returns a full plan — real exercises, sets, reps, rest, session length and energy
burned. Every number is computed from those inputs; nothing is a mock-up.

**Live.** https://moamen-altanahy.github.io/lyaqati/ · **API.** https://lyaqati.vercel.app/api/meta ·
**Code.** https://github.com/moamen-altanahy/lyaqati

## Components

| Layer | Technology | Why |
| --- | --- | --- |
| Planner | `lib/` pure functions | the split, the exercise choice and the arithmetic are the product and are testable without a browser |
| API | Node 22 serverless functions (`api/`) plus `server.js` locally | saving and reopening a plan, and the exercise catalogue |
| Data | PostgreSQL for saved plans | a plan code has to survive a reload and a different device |
| Frontend | static page on GitHub Pages | no build step, works on a phone |
| Hardening | request id, security headers, budgets, JSON logs, error sink, status page | once, for every route |

## Planner rules

```
split by days   2 = full body twice, 3 = push/pull/legs, 4 = upper/lower twice,
                5 = push/pull/legs + upper/lower, 6 = push/pull/legs twice
sets and reps   by goal (strength, muscle, fat loss, general fitness)
rest            by goal
session length  5 min warm-up + sum over sets of (reps x seconds per rep + rest)
calories        the MET formula with the chosen body weight
no repeats      two sessions in a row are never identical
refusal         a plan that cannot be filled with the equipment chosen is refused, not padded
plan code       six characters, e.g. ?code=2B75F3, stored in Postgres
```

## Data model

| Table | Carries |
| --- | --- |
| `exercises` | name, muscle, equipment, level, instructions |
| `plans` | the six-character code, the inputs, the generated plan |
| `audit_log` | writes, with the request id |
| `error_events` | browser and server errors |

Invariants: a generated plan only uses exercises that match the chosen muscles, equipment and level; the session length equals the
formula, not an estimate; a plan that cannot be filled is refused with the reason; a saved plan reopens identical to what was
generated.

## Routes

- `GET /api/meta` (catalogue counts and planner options), `POST /api/plans`, `GET /api/plans?code=`
- `GET /health`, `GET /status`, `POST /api/errors`, `GET /api/errors/summary`

## Where the numbers on the status page come from

CI runs the planner and API tests with coverage, starts the app, runs the end-to-end script and the load test (200 requests), then
writes `status.json`, which `/status` renders. The committed run records 37 tests passed, 0 failed, coverage of 74.06% statements
(68.92% branches, 72.72% functions) and a p95 of 41.7 ms over 200 requests with 0 errors.

## Known limits

- Coverage is 74.1% on statements; the page's rendering code is not covered by the suite.
- No restore drill recorded for the database.
- The exercise catalogue is a curated set, not a licensed training programme; the plan is arithmetic over it, and the page says it
  is not medical advice.
- No staging deployment with its own database.
