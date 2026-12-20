# Technical decisions — Lyaqati

## D-001 — The plan is computed, not templated

**Chosen.** The split, the exercise choice, sets, reps, rest, session length and calories are computed from the inputs by `lib/`
functions.
**Rejected.** A fixed programme per goal, padded to fill the week.
**Why.** A template shows the same week to a beginner with two dumbbells and an athlete in a gym, which is worse than no plan.
**Cost.** Every rule has to be tested, and a plan can be refused when the equipment cannot fill it.

## D-002 — A plan that cannot be filled is refused

**Chosen.** If the chosen muscles, equipment and level cannot fill the sessions, the planner says so and refuses.
**Rejected.** Padding with exercises the user cannot do.
**Why.** A padded plan is a plan that gets abandoned in week one, and the user never learns why.
**Cost.** Some combinations return nothing, which feels unhelpful until the equipment is changed.

## D-003 — Session length is a formula, not an estimate

**Chosen.** `5 min warm-up + sum over sets of (reps x seconds per rep + rest)`, per session and summed per week.
**Rejected.** An "about 45 minutes" label.
**Why.** A number a user can check against their own clock builds trust in the rest of the plan.
**Cost.** The formula has to be explained on the page, and it is only as good as the seconds-per-rep assumption.

## D-004 — Saved plans behind a six-character code

**Chosen.** A saved plan is a row with a six-character code (`?code=2B75F3`); opening the link regenerates the same plan.
**Rejected.** Storing plans in the browser only.
**Why.** A plan is worth sharing with a friend or opening on a phone in the gym.
**Cost.** Six characters is a small space, so the code has to be checked for collisions on insert.

## D-005 — Numbers on the status page come from the run

**Chosen.** `status.json` is written from the test, e2e and load outputs.
**Rejected.** Typed numbers.
**Why.** The page must describe the deployed code, including 74.1% statement coverage that is not flattering.
**Cost.** CI needs write permission, and the commit carrying the numbers deploys.

## Limits of the free tier

- No restore drill recorded.
- No staging deployment with its own database.
- The page's rendering code is not covered by the suite.
