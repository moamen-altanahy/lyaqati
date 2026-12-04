const { getPool } = require('../lib/db');

const SQL = `
CREATE TABLE IF NOT EXISTS exercises (
  id text PRIMARY KEY,
  name text NOT NULL,
  level text NOT NULL,
  equipment text NOT NULL,
  force text,
  mechanic text,
  category text,
  primary_muscles text[] NOT NULL DEFAULT '{}',
  secondary_muscles text[] NOT NULL DEFAULT '{}',
  instructions text[] NOT NULL DEFAULT '{}',
  images text[] NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS plans (
  code text PRIMARY KEY,
  goal text NOT NULL,
  level text NOT NULL,
  days integer NOT NULL,
  equipment text[] NOT NULL DEFAULT '{}',
  body_kg numeric(5,1) NOT NULL,
  plan jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS signups (
  id serial PRIMARY KEY,
  email text NOT NULL UNIQUE,
  goal text,
  source text DEFAULT 'landing',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS exercises_muscle_idx ON exercises USING gin (primary_muscles);
`;

(async () => {
  const db = getPool();
  await db.query(SQL);
  console.log('schema ready: exercises, plans, signups');
  await db.end();
})().catch(e => { console.error(e.message); process.exit(1); });
