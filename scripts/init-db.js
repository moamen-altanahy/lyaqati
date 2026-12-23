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
CREATE TABLE IF NOT EXISTS company_limits (
  key text PRIMARY KEY,
  value numeric NOT NULL,
  note_ar text,
  note_en text
);
CREATE TABLE IF NOT EXISTS audit_log (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  actor text NOT NULL,
  action text NOT NULL,
  entity text NOT NULL,
  entity_id text NOT NULL,
  ip text,
  request_id text,
  detail jsonb
);
CREATE INDEX IF NOT EXISTS audit_log_at_idx ON audit_log (at DESC);
CREATE INDEX IF NOT EXISTS audit_log_entity_idx ON audit_log (entity, entity_id);
CREATE TABLE IF NOT EXISTS error_events (
  id bigserial PRIMARY KEY,
  ts timestamptz NOT NULL DEFAULT now(),
  kind text,
  message text,
  url text,
  request_id text
);
CREATE INDEX IF NOT EXISTS error_events_ts_idx ON error_events (ts DESC);
-- The log is append-only: no role gets to rewrite history, not even the app that writes it.
CREATE OR REPLACE FUNCTION audit_log_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only';
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS audit_log_no_change ON audit_log;
CREATE TRIGGER audit_log_no_change BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION audit_log_append_only();
CREATE INDEX IF NOT EXISTS exercises_muscle_idx ON exercises USING gin (primary_muscles);
`;

(async () => {
  const db = getPool();
  await db.query(SQL);
  console.log('schema ready: exercises, plans, signups');
  await db.end();
})().catch(e => { console.error(e.message); process.exit(1); });
