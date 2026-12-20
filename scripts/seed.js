const fs = require('node:fs');
const path = require('node:path');
const { getPool } = require('../lib/db');

const raw = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'exercises.json'), 'utf8'));

(async () => {
  const db = getPool();
  // Batched, not one INSERT per row: the catalogue is 876 rows, and a remote staging database
  // pays a round trip for every statement, which turns a row-by-row seed into half an hour.
  const CHUNK = 200;
  let n = 0;
  for (let i = 0; i < raw.length; i += CHUNK) {
    const rows = raw.slice(i, i + CHUNK);
    const tuples = [];
    const params = [];
    rows.forEach((e, j) => {
      const o = j * 11;
      tuples.push(`($${o + 1},$${o + 2},$${o + 3},$${o + 4},$${o + 5},$${o + 6},$${o + 7},$${o + 8},$${o + 9},$${o + 10},$${o + 11})`);
      params.push(e.id, e.name, e.level, e.equipment || 'other', e.force, e.mechanic, e.category,
        e.primaryMuscles || [], e.secondaryMuscles || [], e.instructions || [], e.images || []);
    });
    await db.query(
      `INSERT INTO exercises (id,name,level,equipment,force,mechanic,category,primary_muscles,secondary_muscles,instructions,images)
       VALUES ${tuples.join(',')}
       ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, level=EXCLUDED.level, equipment=EXCLUDED.equipment,
         primary_muscles=EXCLUDED.primary_muscles, instructions=EXCLUDED.instructions`,
      params
    );
    n += rows.length;
  }
  // The limits the planner enforces, in the database so a visitor can read them and try them.
  const LIMITS = [
    ['days_min', 2, 'أقل عدد أيام في الخطة', 'minimum plan length in days'],
    ['days_max', 6, 'أكبر عدد أيام في الخطة', 'maximum plan length in days'],
    ['per_session_max', 6, 'أقصى عدد تمارين في الجلسة', 'maximum exercises per session'],
    ['body_kg_min', 30, 'أقل وزن الجسم المقبول', 'lowest body weight accepted'],
    ['body_kg_max', 200, 'أكبر وزن الجسم المقبول', 'highest body weight accepted']
  ];
  for (const [key, value, noteAr, noteEn] of LIMITS) {
    await db.query(
      `INSERT INTO company_limits (key, value, note_ar, note_en) VALUES ($1,$2,$3,$4)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, note_ar = EXCLUDED.note_ar, note_en = EXCLUDED.note_en`,
      [key, value, noteAr, noteEn]);
  }

  // The ugly rows: a catalogue entry with no equipment recorded, one with an empty instruction list,
  // and signups at the edge of what the form accepts.
  const edgeExercises = [
    { id: 'edge-no-equipment', name: 'Boundary: exercise with no equipment recorded', level: 'beginner', equipment: 'other', force: null, mechanic: null, category: 'strength', primaryMuscles: ['full body'], secondaryMuscles: [], instructions: [], images: [] },
    { id: 'edge-empty-instructions', name: 'Boundary: exercise with no instructions', level: 'expert', equipment: 'barbell', force: 'push', mechanic: 'compound', category: 'strength', primaryMuscles: ['chest'], secondaryMuscles: [], instructions: [], images: [] }
  ];
  for (const e of edgeExercises) {
    await db.query(
      `INSERT INTO exercises (id,name,level,equipment,force,mechanic,category,primary_muscles,secondary_muscles,instructions,images)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name`,
      [e.id, e.name, e.level, e.equipment, e.force, e.mechanic, e.category, e.primaryMuscles, e.secondaryMuscles, e.instructions, e.images]);
  }
  for (const email of ['edge+plus@example.com', 'edge.long.' + 'x'.repeat(40) + '@example.com']) {
    await db.query("INSERT INTO signups (email, goal) VALUES ($1,'muscle') ON CONFLICT (email) DO NOTHING", [email]);
  }

  for (const table of ['exercises', 'signups', 'plans', 'company_limits']) {
    try {
      const { rows } = await db.query(`SELECT count(*)::int AS n FROM ${table}`);
      console.log(`SEED table=${table} rows=${rows[0].n}`);
    } catch (e) {
      console.log(`SEED table=${table} rows=0 (table not created yet)`);
    }
  }
  const stats = await db.query("SELECT count(*)::int AS n, count(*) FILTER (WHERE level='beginner')::int AS beginner FROM exercises");
  console.log('exercises', n, stats.rows[0]);
  console.log('SEED OK');
  await db.end();
})().catch(e => { console.error(e.message); process.exit(1); });
