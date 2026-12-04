const base = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '');
const assert = require('node:assert');

async function call(path, options) {
  const res = await fetch(base + '/api/' + path, Object.assign({ headers: { 'Content-Type': 'application/json' } }, options || {}));
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

(async () => {
  const health = await call('health');
  assert.equal(health.data.ok, true);

  const meta = (await call('meta')).data;
  assert.equal(meta.exercises, 876, 'the whole catalogue must be loaded');
  assert.ok(meta.muscles >= 15, 'muscle groups');
  assert.equal(meta.goals.length, 4);

  const built = await call('plans', { method: 'POST', body: JSON.stringify({ goal: 'muscle', level: 'beginner', days: 3, equipment: ['body only'], per_day: 6, body_kg: 82 }) });
  assert.equal(built.status, 201, JSON.stringify(built.data));
  const { code, plan } = built.data;
  assert.match(code, /^[0-9A-F]{6}$/);
  assert.equal(plan.sessions.length, 3);
  assert.equal(plan.body_kg, 82);
  for (const s of plan.sessions) {
    assert.ok(s.items.length >= 4);
    assert.ok(s.minutes > 5);
  }
  assert.ok(plan.weekly_minutes === plan.sessions.reduce((n, s) => n + s.minutes, 0));

  const reopened = await call('plans?code=' + code);
  assert.equal(reopened.status, 200);
  assert.equal(reopened.data.plan.sessions.length, 3);
  assert.equal((await call('plans?code=ZZZZZZ')).status, 404);

  // a plan that cannot be filled at this equipment is refused, not silently short
  const impossible = await call('plans', { method: 'POST', body: JSON.stringify({ goal: 'strength', level: 'beginner', days: 6, equipment: ['foam roll'], per_day: 6 }) });
  assert.equal(impossible.status, 400, 'expected a refusal for an impossible equipment set');

  assert.equal((await call('plans', { method: 'POST', body: JSON.stringify({ goal: 'bulk', days: 3 }) })).status, 400);
  assert.equal((await call('plans', { method: 'POST', body: JSON.stringify({ goal: 'muscle', days: 9 }) })).status, 400);
  assert.equal((await call('plans', { method: 'POST', body: JSON.stringify({ goal: 'muscle', days: 3, body_kg: 10 }) })).status, 400);

  const ex = await call('exercise?name=' + encodeURIComponent(plan.sessions[0].items[0].name));
  assert.equal(ex.status, 200);
  assert.ok(ex.data.exercise.instructions.length > 0, 'instructions come from the catalogue');

  const bad = await call('signups', { method: 'POST', body: JSON.stringify({ email: 'not-an-email' }) });
  assert.equal(bad.status, 400);
  const ok = await call('signups', { method: 'POST', body: JSON.stringify({ email: 'verify+' + Date.now() + '@example.com', goal: 'muscle' }) });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.saved, true);

  console.log('OK', base, '| exercises', meta.exercises, '| plan', code, '| weekly', plan.weekly_minutes, 'min', '| cals', plan.weekly_calories);
})().catch(e => { console.error('VERIFY FAILED:', e.message); process.exit(1); });
