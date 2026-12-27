import * as P from '../src/lib/planner';
const raw = require('../data/exercises.json');
const exercises = raw.map(e => ({ ...e, equipment: e.equipment || 'other' }));

test('the catalogue is the real free-exercise-db set', () => {
  expect(exercises.length).toBe(876);
  expect(exercises.every(e => e.name && e.level && Array.isArray(e.primaryMuscles))).toBeTruthy();
});

test('a 3-day plan gives three sessions with real exercises', () => {
  const plan = P.buildPlan({ exercises, goal: 'muscle', level: 'intermediate', days: 3, equipment: ['dumbbell', 'body only'], seed: 'a' });
  expect(plan.sessions.length).toBe(3);
  expect(plan.sessions.map(s => s.focus)).toEqual(['push', 'pull', 'legs']);
  for (const s of plan.sessions) expect(s.items.length >= 4).toBeTruthy();
  expect(P.validatePlan(plan)).toEqual([]);
});

test('every picked exercise matches the chosen equipment and level', () => {
  const plan = P.buildPlan({ exercises, goal: 'fitness', level: 'beginner', days: 4, equipment: ['body only'], seed: 'b' });
  const names = new Set(exercises.map(e => e.name));
  for (const s of plan.sessions) {
    for (const it of s.items) {
      const e = exercises.find(x => x.name === it.name);
      expect(names.has(it.name)).toBeTruthy();
      expect(e.equipment).toBe('body only');
      expect(e.level).toBe('beginner');
    }
  }
});

test('a beginner plan never uses intermediate or expert exercises', () => {
  const plan = P.buildPlan({ exercises, goal: 'fitness', level: 'beginner', days: 2, seed: 'c' });
  for (const s of plan.sessions) for (const it of s.items) {
    expect(exercises.find(x => x.name === it.name).level).toBe('beginner');
  }
});

test('goals change sets, reps and rest', () => {
  const strength = P.buildPlan({ exercises, goal: 'strength', level: 'intermediate', days: 3, equipment: ['barbell'], seed: 'd' });
  const fat = P.buildPlan({ exercises, goal: 'fatloss', level: 'intermediate', days: 3, equipment: ['barbell'], seed: 'd' });
  expect(strength.sessions[0].items[0].sets).toBe(5);
  expect(strength.sessions[0].items[0].reps).toBe(5);
  expect(fat.sessions[0].items[0].sets).toBe(3);
  expect(fat.sessions[0].items[0].reps).toBe(15);
  expect(strength.sessions[0].minutes > fat.sessions[0].minutes).toBeTruthy();
});

test('session length is computed from sets, reps and rest plus a warm-up', () => {
  const s = P.sessionFor([{ name: 'X', level: 'beginner', primaryMuscles: ['chest'], equipment: 'body only' }], 'push', 'muscle');
  // 4 sets x (10 reps x 3s + 90s rest) = 480s = 8 min, + 5 warm-up = 13
  expect(s.minutes).toBe(13);
});

test('calories follow the MET formula', () => {
  expect(P.calories(60, 80, 3.5)).toBe(294);   // 3.5 * 3.5 * 80 / 200 * 60
  expect(P.calories(0, 80, 3.5)).toBe(0);
  expect(() => P.calories(30, 0, 3.5)).toThrow();
});

test('days out of range and unknown goals are refused', () => {
  expect(() => P.buildPlan({ exercises, days: 1 })).toThrow();
  expect(() => P.buildPlan({ exercises, days: 7 })).toThrow();
  expect(() => P.buildPlan({ exercises, goal: 'bulk' })).toThrow();
});

test('the same seed gives the same plan, a different seed gives a different one', () => {
  const a = P.buildPlan({ exercises, goal: 'muscle', level: 'intermediate', days: 4, seed: 'x1' });
  const b = P.buildPlan({ exercises, goal: 'muscle', level: 'intermediate', days: 4, seed: 'x1' });
  const c = P.buildPlan({ exercises, goal: 'muscle', level: 'intermediate', days: 4, seed: 'x2' });
  expect(a.sessions.map(s => s.items.map(i => i.name))).toEqual(b.sessions.map(s => s.items.map(i => i.name)));
  expect(a.sessions.map(s => s.items.map(i => i.name))).not.toEqual(c.sessions.map(s => s.items.map(i => i.name)));
});

test('six days is push/pull/legs twice and no two sessions in a row are identical', () => {
  const plan = P.buildPlan({ exercises, goal: 'muscle', level: 'advanced', days: 6, equipment: ['barbell', 'dumbbell', 'body only'], seed: 'six' });
  expect(plan.sessions.length).toBe(6);
  expect(plan.sessions.map(s => s.focus)).toEqual(['push', 'pull', 'legs', 'push', 'pull', 'legs']);
  expect(P.validatePlan(plan)).toEqual([]);
});
