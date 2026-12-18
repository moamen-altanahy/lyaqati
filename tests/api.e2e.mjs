// End-to-end suite for the deployed shape of the app, against a real Postgres: the exercise
// catalogue, plan building and reopening, signups with their guard rails, and the write limiter.
const base = (process.argv[2] || process.env.E2E_BASE || 'http://127.0.0.1:3000').replace(/\/$/, '');
let passed = 0;
let failed = 0;

async function test(name, fn) {
  try { await fn(); passed++; console.log('PASS ' + name); }
  catch (e) { failed++; console.log('FAIL ' + name + ' :: ' + ((e && e.message) || e)); }
}
async function call(path, options = {}) {
  const headers = Object.assign({ 'Content-Type': 'application/json' }, options.headers || {});
  const res = await fetch(base + '/api/' + path, Object.assign({}, options, { headers }));
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body, headers: res.headers };
}

let code;
let exerciseName;

await test('health answers 200 with the database check', async () => {
  const r = await call('health');
  if (r.status !== 200) throw new Error('status ' + r.status + ' ' + JSON.stringify(r.body));
  if (r.body.checks.db.ok !== true) throw new Error('db check failing');
  if (!r.headers.get('x-request-id')) throw new Error('no request id');
});

await test('status endpoint carries the CI numbers and the live check', async () => {
  const r = await call('/api/ops/status');
  if (r.status !== 200 || !r.body.ci) throw new Error('shape');
  if (r.body.live.health !== 'ok') throw new Error('live ' + r.body.live.health);
});

await test('meta reports the catalogue and the goals', async () => {
  const r = await call('meta');
  if (r.status !== 200) throw new Error('status ' + r.status);
  if (r.body.exercises < 500) throw new Error('catalogue too small: ' + r.body.exercises);
  if (!Array.isArray(r.body.goals) || !r.body.goals.length) throw new Error('no goals');
});

await test('a plan is built and stored with a code', async () => {
  const r = await call('plans', {
    method: 'POST',
    body: JSON.stringify({ goal: 'muscle', level: 'beginner', days: 3, equipment: ['body only'], per_day: 6, body_kg: 82 }),
  });
  if (r.status !== 201) throw new Error('status ' + r.status + ' ' + JSON.stringify(r.body).slice(0, 200));
  code = r.body.code;
  if (!code || code.length < 4) throw new Error('no code');
  if (!r.body.plan || !r.body.plan.days) throw new Error('no plan days');
  // a plan carries one session per training day; each session lists its exercises
  if (!Array.isArray(r.body.plan.sessions) || r.body.plan.sessions.length !== 3) {
    throw new Error('expected 3 sessions, got ' + JSON.stringify((r.body.plan.sessions || []).length));
  }
  const names = r.body.plan.sessions[0].exercises || [];
  exerciseName = (names[0] && (names[0].name || names[0])) || null;
});

await test('the plan can be reopened by its code', async () => {
  const r = await call('plans?code=' + code);
  if (r.status !== 200) throw new Error('status ' + r.status);
  if (r.body.code !== code) throw new Error('wrong plan');
});

await test('an unknown plan code answers 404', async () => {
  const r = await call('plans?code=ZZZZZZ');
  if (r.status !== 404) throw new Error('status ' + r.status);
});

await test('a body weight outside the supported range is refused', async () => {
  const r = await call('plans', {
    method: 'POST',
    body: JSON.stringify({ goal: 'muscle', level: 'beginner', days: 3, body_kg: 500 }),
  });
  if (r.status !== 400) throw new Error('status ' + r.status);
});

if (exerciseName) {
  await test('an exercise can be read by name', async () => {
    const r = await call('exercise?name=' + encodeURIComponent(exerciseName));
    if (r.status !== 200) throw new Error('status ' + r.status);
    if (!r.body.exercise) throw new Error('no exercise');
  });
}

await test('a signup is stored once and not duplicated', async () => {
  const email = 'e2e-' + Date.now() + '@example.com';
  const first = await call('signups', { method: 'POST', body: JSON.stringify({ email, goal: 'muscle' }) });
  if (first.status !== 200 || first.body.saved !== true) throw new Error('first: ' + first.status + ' ' + JSON.stringify(first.body));
  const second = await call('signups', { method: 'POST', body: JSON.stringify({ email, goal: 'muscle' }) });
  if (second.body.saved !== false) throw new Error('duplicate was saved');
});

await test('a bad email is refused', async () => {
  const r = await call('signups', { method: 'POST', body: JSON.stringify({ email: 'not-an-email' }) });
  if (r.status !== 400) throw new Error('status ' + r.status);
});

await test('a filled honeypot is refused', async () => {
  const r = await call('signups', { method: 'POST', body: JSON.stringify({ email: 'e2e-bot@example.com', website: 'http://spam.example' }) });
  if (r.status !== 400) throw new Error('status ' + r.status);
});

await test('an unknown route answers 404', async () => {
  const r = await call('nothing-here');
  if (r.status !== 404) throw new Error('status ' + r.status);
});

await test('SECURITY: the audit log records the write and refuses an outsider', async () => {
  const created = await call('plans', { method: 'POST', body: JSON.stringify({ goal: 'muscle', level: 'beginner', days: 3, body_kg: 80 }) });
  if (created.status !== 201) throw new Error('create answered ' + created.status);
  const closed = await call('audit');
  if (closed.status !== 401) throw new Error('audit without the admin key answered ' + closed.status);
  const adminKey = process.env.ADMIN_KEY;
  if (!adminKey) throw new Error('ADMIN_KEY is not set for this run');
  const open = await call('audit', { headers: { 'X-Admin-Key': adminKey } });
  if (open.status !== 200) throw new Error('audit with the key answered ' + open.status);
  const row = (open.body.entries || []).find((e) => e.entity === 'plan' && e.entity_id === created.body.code);
  if (!row) throw new Error('no audit row for the plan just created');
  if (!row.request_id || !row.at) throw new Error('audit row without a request id or a timestamp');
  console.log('SECURITY: refusal proven and audit row present');
});

await test('the write limiter answers 429 once the budget is spent', async () => {
  for (let i = 0; i < 10; i++) {
    const r = await call('plans', { method: 'POST', body: JSON.stringify({ goal: 'muscle', level: 'beginner', days: 3, body_kg: 500 }) });
    if (r.status === 429) {
      if (!r.headers.get('retry-after')) throw new Error('429 without Retry-After');
      return;
    }
  }
  throw new Error('no 429 after the budget');
});

await test('the site root serves the page, not a 404', async () => {
  // a staging project on the node preset serves no static files, so the function answers the root
  const res = await fetch(base + '/');
  const body = await res.text();
  if (res.status !== 200) throw new Error('status ' + res.status);
  if (!/text\/html/.test(res.headers.get('content-type') || '')) throw new Error('content-type ' + res.headers.get('content-type'));
  if (!/<(!doctype|html)/i.test(body)) throw new Error('not a page');
});

await test('the audit route is reachable and refuses without the key', async () => {
  // a 404 here would mean the host's router never reached the function, which is not a refusal
  const r = await call('/api/audit');
  if (r.status !== 401) throw new Error('audit answered ' + r.status);
});

await test('the ops status route is reachable', async () => {
  const r = await call('/api/ops/status');
  if (r.status !== 200) throw new Error('ops/status answered ' + r.status);
});

console.log(`RESULT: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
