# Runbook — Lyaqati

## 1. Check the service

```bash
curl -s https://lyaqati.vercel.app/api/meta | jq .
curl -s https://lyaqati.vercel.app/status | head -20
```

`/api/meta` returns the catalogue counts and the planner options, the fastest proof that the data and the API agree. The page itself
is static: if it loads, the planner is in it.

## 2. Run it locally

```bash
npm ci
export DATABASE_URL="postgresql://user:pass@host/db"
node scripts/init-db.js && node scripts/seed.js
node server.js          # http://127.0.0.1:3000
```

## 3. Environment

| Variable | Meaning |
| --- | --- |
| `DATABASE_URL` | Postgres for saved plans; unset means saving is unavailable |
| `RATE_LIMIT` | request budget per client |
| `APP_VERSION` | reported on `/health` |

## 4. Tests, the way CI runs them

```bash
npm test                       # planner and API tests with coverage
node tests/api.e2e.mjs         # end-to-end against a running app
node scripts/load-test.mjs     # 200 requests
node scripts/status-report.mjs # writes status.json
```

## 5. Deploy

Push to `main`: the API deploys to Vercel and the page publishes to GitHub Pages from the same branch.

## 6. Rollback

Revert the commit and push. Saved plans live in Postgres; a code rollback does not delete them, so an old plan code keeps working only
if the regeneration rules did not change.

## 7. Backup and restore

```bash
pg_dump "$DATABASE_URL" -Fc > lyaqati-$(date +%F).dump
pg_restore -d "$DATABASE_URL" --clean --if-exists lyaqati-$(date +%F).dump
```

No drill result is recorded in `status.json` for this project; the export is the only backup that exists.

## 8. When something looks wrong

1. `GET /api/meta` — catalogue counts; a zero means the seed did not run.
2. `GET /api/plans/<code>` — the stored plan for a code.
3. If a plan looks wrong, check the inputs it was generated from: the split, the equipment and the days are in the plan row.
4. Take the request id from the response headers and grep the logs.

| Symptom | Likely cause | What to do |
| --- | --- | --- |
| Planner refuses | the equipment cannot fill the chosen split | change the equipment or the number of days |
| Plan code does not open | the code is wrong, or saving was unavailable without a database | check `DATABASE_URL`; re-save the plan |
| Session length seems long | the formula includes rest and a 5-minute warm-up | compare with the per-session breakdown |
| Two sessions identical | should not happen: the planner avoids repeats | capture the inputs; treat as a bug |
