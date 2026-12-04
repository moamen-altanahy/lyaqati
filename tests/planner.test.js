const test = require('node:test');
const assert = require('node:assert');
const P = require('../lib/planner');
const raw = require('../data/exercises.json');
const exercises = raw.map(e => ({ ...e, equipment: e.equipment || 'other' }));

test('the catalogue is the real free-exercise-db set', () => {
  assert.equal(exercises.length, 876);
  assert.ok(exercises.every(e => e.name && e.level && Array.isArray(e.primaryMuscles)));
});

test('a 3-day plan gives three sessions with real exercises', () => {
  const plan = P.buildPlan({ exercises, goal: 'muscle', level: 'intermediate', days: 3, equipment: ['dumbbell', 'body only'], seed: 'a' });
  assert.equal(plan.sessions.length, 3);
  assert.deepEqual(plan.sessions.map(s => s.focus), ['push', 'pull', 'legs']);
  for (const s of plan.sessions) assert.ok(s.items.length >= 4);
  assert.deepEqual(P.validatePlan(plan), []);
});

test('every picked exercise matches the chosen equipment and level', () => {
  const plan = P.buildPlan({ exercises, goal: 'fitness', level: 'beginner', days: 4, equipment: ['body only'], seed: 'b' });
  const names = new Set(exercises.map(e => e.name));
  for (const s of plan.sessions) {
    for (const it of s.items) {
      const e = exercises.find(x => x.name === it.name);
      assert.ok(names.has(it.name), 'exercise must come from the catalogue');
      assert.equal(e.equipment, 'body only');
      assert.equal(e.level, 'beginner');
    }
  }
});

test('a beginner plan never uses intermediate or expert exercises', () => {
  const plan = P.buildPlan({ exercises, goal: 'fitness', level: 'beginner', days: 2, seed: 'c' });
  for (const s of plan.sessions) for (const it of s.items) {
    assert.equal(exercises.find(x => x.name === it.name).level, 'beginner');
  }
});

test('goals change sets, reps and rest', () => {
  const strength = P.buildPlan({ exercises, goal: 'strength', level: 'intermediate', days: 3, equipment: ['barbell'], seed: 'd' });
  const fat = P.buildPlan({ exercises, goal: 'fatloss', level: 'intermediate', days: 3, equipment: ['barbell'], seed: 'd' });
  assert.equal(strength.sessions[0].items[0].sets, 5);
  assert.equal(strength.sessions[0].items[0].reps, 5);
  assert.equal(fat.sessions[0].items[0].sets, 3);
  assert.equal(fat.sessions[0].items[0].reps, 15);
  assert.ok(strength.sessions[0].minutes > fat.sessions[0].minutes);
});

test('session length is computed from sets, reps and rest plus a warm-up', () => {
  const s = P.sessionFor([{ name: 'X', primaryMuscles: ['chest'], equipment: 'body only' }], 'push', 'muscle');
  // 4 sets x (10 reps x 3s + 90s rest) = 480s = 8 min, + 5 warm-up = 13
  assert.equal(s.minutes, 13);
});

test('calories follow the MET formula', () => {
  assert.equal(P.calories(60, 80, 3.5), 294);   // 3.5 * 3.5 * 80 / 200 * 60
  assert.equal(P.calories(0, 80, 3.5), 0);
  assert.throws(() => P.calories(30, 0, 3.5));
});

test('days out of range and unknown goals are refused', () => {
  assert.throws(() => P.buildPlan({ exercises, days: 1 }));
  assert.throws(() => P.buildPlan({ exercises, days: 7 }));
  assert.throws(() => P.buildPlan({ exercises, goal: 'bulk' }));
});

test('the same seed gives the same plan, a different seed gives a different one', () => {
  const a = P.buildPlan({ exercises, goal: 'muscle', level: 'intermediate', days: 4, seed: 'x1' });
  const b = P.buildPlan({ exercises, goal: 'muscle', level: 'intermediate', days: 4, seed: 'x1' });
  const c = P.buildPlan({ exercises, goal: 'muscle', level: 'intermediate', days: 4, seed: 'x2' });
  assert.deepEqual(a.sessions.map(s => s.items.map(i => i.name)), b.sessions.map(s => s.items.map(i => i.name)));
  assert.notDeepEqual(a.sessions.map(s => s.items.map(i => i.name)), c.sessions.map(s => s.items.map(i => i.name)));
});

test('six days is push/pull/legs twice and no two sessions in a row are identical', () => {
  const plan = P.buildPlan({ exercises, goal: 'muscle', level: 'advanced', days: 6, equipment: ['barbell', 'dumbbell', 'body only'], seed: 'six' });
  assert.equal(plan.sessions.length, 6);
  assert.deepEqual(plan.sessions.map(s => s.focus), ['push', 'pull', 'legs', 'push', 'pull', 'legs']);
  assert.deepEqual(P.validatePlan(plan), []);
});
