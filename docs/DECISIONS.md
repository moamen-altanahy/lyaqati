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

## D-006 - The pipeline deploys, not the host's git build

**Chosen.** The `deploy` job in CI runs `vercel deploy --prod` from the commit the tests just passed on,
after pulling in the `status.json` that the same run wrote. The project's Ignored Build Step is set to
`exit 0`, so the host no longer builds on push: there is one deployer and it has the numbers.

**Rejected.** Letting the host build on push and treating CI as a reporter only.

**Why.** The host's build starts the moment the push lands, minutes before CI can write `status.json`, so
the bundle it produces always carried the previous run's record: the deployed commit and the commit named
in `/status.json` disagreed. Worse, the `deploy` job had been silently doing nothing for weeks - the
`VERCEL_TOKEN` secret was empty, so it printed "the host deploys from the repository itself" and exited 0,
which is why every deployment on this project came from the git integration and the mismatch never went away.

**Cost.** A red CI run now means the site did not move. That is the intended reading: a stale page is
better than a page serving numbers nobody tested. Docs-only pushes are skipped by a gate so they do not
spend a deployment.
