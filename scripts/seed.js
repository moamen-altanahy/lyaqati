const fs = require('node:fs');
const path = require('node:path');
const { getPool } = require('../lib/db');

const raw = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'exercises.json'), 'utf8'));

(async () => {
  const db = getPool();
  let n = 0;
  for (const e of raw) {
    await db.query(
      `INSERT INTO exercises (id,name,level,equipment,force,mechanic,category,primary_muscles,secondary_muscles,instructions,images)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, level=EXCLUDED.level, equipment=EXCLUDED.equipment,
         primary_muscles=EXCLUDED.primary_muscles, instructions=EXCLUDED.instructions`,
      [e.id, e.name, e.level, e.equipment || 'other', e.force, e.mechanic, e.category,
       e.primaryMuscles || [], e.secondaryMuscles || [], e.instructions || [], e.images || []]
    );
    n++;
  }
  const stats = await db.query("SELECT count(*)::int AS n, count(*) FILTER (WHERE level='beginner')::int AS beginner FROM exercises");
  console.log('exercises', n, stats.rows[0]);
  await db.end();
})().catch(e => { console.error(e.message); process.exit(1); });
