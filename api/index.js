// Lyaqati API: plans are built from the exercise table by lib/planner.js and stored so a
// plan can be reopened or shared by its code.
const crypto = require('node:crypto');
const P = require('../lib/planner');
const { getPool } = require('../lib/db');

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};
function send(res, status, body) {
  res.statusCode = status;
  for (const [k, v] of Object.entries(CORS)) res.setHeader(k, v);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', c => { raw += c; if (raw.length > 100000) reject(new Error('too large')); });
    req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch (e) { reject(new Error('bad json')); } });
    req.on('error', reject);
  });
}

async function loadExercises(db) {
  const { rows } = await db.query('SELECT id,name,level,equipment,primary_muscles,secondary_muscles,instructions,images,category FROM exercises');
  return rows.map(r => ({
    id: r.id, name: r.name, level: r.level, equipment: r.equipment,
    primaryMuscles: r.primary_muscles, secondaryMuscles: r.secondary_muscles,
    instructions: r.instructions, images: r.images, category: r.category
  }));
}

function code6() {
  return crypto.randomBytes(4).toString('hex').slice(0, 6).toUpperCase();
}

module.exports = async function handler(req, res) {
  if (req.method === 'OPTIONS') return send(res, 204, {});
  const url = new URL(req.url, 'http://localhost');
  const path = url.pathname.replace(/^\/api/, '').replace(/\/+$/, '') || '/';
  let db;
  try {
    db = getPool();
    if (path === '/health') return send(res, 200, { ok: true, app: 'lyaqati' });

    if (path === '/meta' && req.method === 'GET') {
      const stats = await db.query('SELECT count(*)::int AS exercises, count(DISTINCT equipment)::int AS equipment_kinds FROM exercises');
      const muscleCount = await db.query('SELECT count(DISTINCT m)::int AS muscles FROM exercises, unnest(primary_muscles) AS m');
      const equipment = await db.query('SELECT equipment, count(*)::int AS n FROM exercises GROUP BY equipment ORDER BY n DESC');
      const levels = await db.query('SELECT level, count(*)::int AS n FROM exercises GROUP BY level');
      const plans = await db.query('SELECT count(*)::int AS n FROM plans');
      const signups = await db.query('SELECT count(*)::int AS n FROM signups');
      return send(res, 200, {
        source: 'free-exercise-db (github.com/yuhonas/free-exercise-db), 876 exercises, public domain',
        exercises: stats.rows[0].exercises,
        muscles: muscleCount.rows[0].muscles,
        equipment: equipment.rows,
        levels: levels.rows,
        goals: Object.entries(P.GOALS).map(([id, g]) => ({ id, label: g.label, sets: g.sets, reps: g.reps, rest: g.rest })),
        plans: plans.rows[0].n,
        signups: signups.rows[0].n
      });
    }

    if (path === '/exercise' && req.method === 'GET') {
      const name = url.searchParams.get('name');
      const { rows } = await db.query('SELECT * FROM exercises WHERE name = $1', [name]);
      if (!rows[0]) return send(res, 404, { error: 'تمرين غير موجود' });
      const e = rows[0];
      const same = await db.query('SELECT name FROM exercises WHERE $1 = ANY(primary_muscles) AND name <> $2 LIMIT 4', [e.primary_muscles[0], e.name]);
      return send(res, 200, {
        exercise: {
          name: e.name, level: e.level, equipment: e.equipment, force: e.force, mechanic: e.mechanic,
          muscles: e.primary_muscles, secondary: e.secondary_muscles, instructions: e.instructions, images: e.images
        },
        same_muscle: same.rows.map(r => r.name)
      });
    }

    if (path === '/plans' && req.method === 'POST') {
      const body = await readBody(req);
      const exercises = await loadExercises(db);
      const days = Number(body.days || 3);
      const bodyKg = Number(body.body_kg || 80);
      if (!(bodyKg >= 35 && bodyKg <= 220)) return send(res, 400, { error: 'الوزن لازم يكون بين 35 و 220 كجم' });
      const equipment = Array.isArray(body.equipment) && body.equipment.length ? body.equipment : ['body only'];
      let plan;
      try {
        plan = P.buildPlan({ exercises, goal: body.goal, level: body.level, days, equipment, perDay: Number(body.per_day || 6), seed: String(body.seed || 'lyaqati'), bodyKg });
      } catch (e) {
        return send(res, 400, { error: e.message });
      }
      const problems = P.validatePlan(plan);
      if (problems.length) return send(res, 500, { error: 'خطأ في بناء الخطة', problems });
      const code = code6();
      await db.query('INSERT INTO plans (code,goal,level,days,equipment,body_kg,plan) VALUES ($1,$2,$3,$4,$5,$6,$7)',
        [code, plan.goal, plan.level, plan.days, equipment, bodyKg, JSON.stringify(plan)]);
      return send(res, 201, { code, plan });
    }

    if (path === '/plans' && req.method === 'GET') {
      const code = String(url.searchParams.get('code') || '').toUpperCase();
      const { rows } = await db.query('SELECT code, plan, created_at FROM plans WHERE code = $1', [code]);
      if (!rows[0]) return send(res, 404, { error: 'مفيش خطة بالكود ده' });
      return send(res, 200, { code: rows[0].code, created_at: rows[0].created_at, plan: rows[0].plan });
    }

    if (path === '/signups' && req.method === 'POST') {
      const body = await readBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) return send(res, 400, { error: 'اكتب إيميل صحيح' });
      const r = await db.query('INSERT INTO signups (email, goal) VALUES ($1,$2) ON CONFLICT (email) DO NOTHING RETURNING id', [email, body.goal || null]);
      const count = await db.query('SELECT count(*)::int AS n FROM signups');
      return send(res, 200, { saved: r.rowCount > 0, total: count.rows[0].n });
    }

    return send(res, 404, { error: 'not found' });
  } catch (e) {
    return send(res, 500, { error: e.message || 'server error' });
  }
};
