"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
// Lyaqati API: plans are built from the exercise table by lib/planner.js and stored so a
// plan can be reopened or shared by its code.
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const P = __importStar(require("../lib/planner"));
const db_1 = require("../lib/db");
const paths_1 = require("../lib/paths");
// The error sink. The monitoring row asks how many errors this service saw in the last 24 hours, and
// that number has to come from somewhere the service itself writes. The table is created on first
// use, so it exists in a database that was provisioned before the sink did.
let _errorsTableReady = false;
async function ensureErrorTable() {
    if (_errorsTableReady)
        return;
    await (0, db_1.query)(`CREATE TABLE IF NOT EXISTS error_events (
    id bigserial PRIMARY KEY,
    ts timestamptz NOT NULL DEFAULT now(),
    kind text,
    message text,
    url text,
    request_id text
  )`);
    await (0, db_1.query)('CREATE INDEX IF NOT EXISTS error_events_ts_idx ON error_events (ts DESC)');
    _errorsTableReady = true;
}
async function recordError(kind, message, url, rid) {
    try {
        await ensureErrorTable();
        await (0, db_1.query)('INSERT INTO error_events (kind, message, url, request_id) VALUES ($1,$2,$3,$4)', [kind, String(message || '').slice(0, 500), String(url || '').slice(0, 300), rid || null]);
    }
    catch (e) { /* the sink never breaks the answer it describes */ }
}
const H = __importStar(require("../lib/hardening"));
const O = __importStar(require("../lib/observability"));
const APP_NAME = 'lyaqati';
const APP_VERSION = process.env.APP_VERSION || '1.2.0';
const STARTED_AT = Date.now();
// The staging project's framework preset serves no static files, so the function answers the page
// and its two assets itself. Without this the site root is a 404 while the API looks healthy.
const STATIC = {
    '/': ['index.html', 'text/html; charset=utf-8'],
    '/index.html': ['index.html', 'text/html; charset=utf-8'],
    '/styles.css': ['styles.css', 'text/css; charset=utf-8'],
    '/ui.js': ['ui.js', 'application/javascript; charset=utf-8'],
    '/favicon.ico': ['favicon.ico', 'image/x-icon'],
    // the walkthrough recording that already sits in the repo: a finished asset that was doing nothing
    '/demo/video': ['docs/walkthrough-video.mp4', 'video/mp4'],
};
const staticCache = {};
function serveStatic(pathname, res) {
    const entry = STATIC[pathname];
    if (!entry)
        return false;
    const [file, type] = entry;
    let body;
    try {
        if (!staticCache[file]) {
            staticCache[file] = node_fs_1.default.readFileSync(node_path_1.default.join(__dirname, '..', file));
        }
        body = staticCache[file];
    }
    catch (e) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end('static file missing: ' + file);
        return true;
    }
    res.statusCode = 200;
    res.setHeader('Content-Type', type);
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.end(body);
    return true;
}
function send(res, status, body, extra) {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    if (extra)
        for (const [k, v] of Object.entries(extra))
            res.setHeader(k, v);
    res.end(JSON.stringify(body));
}
// Counts and the exercise list barely change between visits, so a returning visitor
// revalidates them instead of downloading them again.
const CACHEABLE = 'public, max-age=60, stale-while-revalidate=300';
function cachedJson(req, res, payload) {
    const body = JSON.stringify(payload);
    const tag = H.etag(body);
    const inm = String((req.headers && (req.headers['if-none-match'] || req.headers['If-None-Match'])) || '');
    if (inm && inm.split(',').map((x) => x.trim()).includes(tag)) {
        res.statusCode = 304;
        res.setHeader('ETag', tag);
        res.setHeader('Cache-Control', CACHEABLE);
        res.end();
        return;
    }
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('ETag', tag);
    res.setHeader('Cache-Control', CACHEABLE);
    res.end(body);
}
async function readBody(req) {
    if (req.body && typeof req.body === 'object')
        return req.body;
    const type = String((req.headers && (req.headers['content-type'] || req.headers['Content-Type'])) || '');
    if (!/^application\/json\b/i.test(type)) {
        const err = new Error('لازم الطلب يتبعت JSON');
        err.status = 415;
        throw err;
    }
    const raw = await H.readBodyLimited(req, H.MAX_BODY_BYTES);
    if (!raw)
        return {};
    try {
        return JSON.parse(raw);
    }
    catch (e) {
        const err = new Error('JSON غير صحيح');
        err.status = 400;
        throw err;
    }
}
// The exercise table only changes when it is reseeded, so a warm function keeps the
// list for a few minutes instead of pulling 876 rows on every plan it builds.
let exerciseCache = null;
const EXERCISE_TTL_MS = 5 * 60 * 1000;
async function loadExercises(db) {
    if (exerciseCache && Date.now() - exerciseCache.at < EXERCISE_TTL_MS)
        return exerciseCache.rows.slice();
    const { rows } = await db.query('SELECT id,name,level,equipment,primary_muscles,secondary_muscles,instructions,images,category FROM exercises');
    const mapped = rows.map((r) => ({
        id: r.id, name: r.name, level: r.level, equipment: r.equipment,
        primaryMuscles: r.primary_muscles, secondaryMuscles: r.secondary_muscles,
        instructions: r.instructions, images: r.images, category: r.category
    }));
    exerciseCache = { at: Date.now(), rows: mapped };
    return mapped.slice();
}
function code6() {
    return node_crypto_1.default.randomBytes(4).toString('hex').slice(0, 6).toUpperCase();
}
const writeLimiter = new H.WindowLimiter(Number(process.env.THROTTLE_LIMIT || 12), Number(process.env.THROTTLE_TTL_MS || 60 * 1000));
const signupLimiter = new H.WindowLimiter(Number(process.env.SIGNUP_THROTTLE_LIMIT || 5), Number(process.env.THROTTLE_TTL_MS || 60 * 1000));
// Readiness: the database is checked on every call, so a green dot means the dependency answers.
async function health(res, rid) {
    const checks = {};
    const t = Date.now();
    try {
        const db = (0, db_1.getPool)();
        await db.query('select 1');
        checks.db = { ok: true, ms: Date.now() - t };
    }
    catch (e) {
        checks.db = { ok: false, ms: Date.now() - t, error: String((e && e.message) || e).slice(0, 160) };
    }
    const ok = Object.values(checks).every((c) => c.ok);
    return send(res, ok ? 200 : 503, {
        ok, status: ok ? 'ok' : 'degraded', app: APP_NAME, version: APP_VERSION,
        commit: process.env.VERCEL_GIT_COMMIT_SHA || process.env.RENDER_GIT_COMMIT || process.env.GIT_COMMIT || 'dev',
        uptimeSeconds: Math.round((Date.now() - STARTED_AT) / 1000),
        checks, request_id: rid,
    });
}
// The numbers on /status come from status.json, which CI writes from the run's own output.
// The status record, bundled with the function at build time: the host traces this require and
// ships the file. Reading it from disk is the fallback for a checkout that has not been built.
const ROOT = (0, paths_1.repoRoot)();
function ciStatus() {
    try {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        return require('../status.json');
    }
    catch (e) {
        try {
            return JSON.parse(node_fs_1.default.readFileSync(node_path_1.default.join(ROOT, 'status.json'), 'utf8'));
        }
        catch (e2) {
            return { generated: false, note: 'written by CI, never by hand' };
        }
    }
}
async function opsStatus(res, rid) {
    const t = Date.now();
    let db = { ok: true, ms: null };
    try {
        const pool = (0, db_1.getPool)();
        await pool.query('select 1');
        db = { ok: true, ms: Date.now() - t };
    }
    catch (e) {
        db = { ok: false, ms: Date.now() - t, error: String((e && e.message) || e).slice(0, 160) };
    }
    // The 24-hour error count, from the table the app writes: published so anything can read it.
    let errors24h = null;
    let errors24hNote = null;
    await ensureErrorTable().catch((e) => { errors24hNote = 'the sink table could not be created: ' + String((e && e.message) || e).slice(0, 140); });
    try {
        const pool = (0, db_1.getPool)();
        const r = await pool.query("select count(*)::int as n from error_events where ts > now() - interval '24 hours'");
        errors24h = r.rows[0] ? Number(r.rows[0].n) : null;
    }
    catch (e) {
        errors24h = null;
        // A null with no explanation is the same as a number nobody can check: say why.
        errors24hNote = 'the count could not be read: ' + String((e && e.message) || e).slice(0, 140);
    }
    return send(res, 200, {
        ci: ciStatus(),
        live: {
            checkedAt: new Date().toISOString(),
            health: db.ok ? 'ok' : 'degraded',
            dbMs: db.ms,
            uptimeSeconds: Math.round((Date.now() - STARTED_AT) / 1000),
            commit: process.env.VERCEL_GIT_COMMIT_SHA || process.env.RENDER_GIT_COMMIT || process.env.GIT_COMMIT || 'dev',
            region: process.env.VERCEL_REGION || null,
            latency: O.latencySummary(),
            errors24h: errors24h,
            errors24hNote: errors24hNote,
            request_id: rid,
        },
    });
}
// Every create and update of a stored object writes one row here: who, what, which record,
// when, from where and with which request id. Only the admin key can read it, and the table
// itself refuses updates and deletes.
async function audit(db, actor, action, entity, entityId, req, rid, detail) {
    try {
        await db.query('INSERT INTO audit_log (actor, action, entity, entity_id, ip, request_id, detail) VALUES ($1,$2,$3,$4,$5,$6,$7)', [actor, action, entity, String(entityId), H.clientKey(req), rid, detail ? JSON.stringify(detail) : null]);
    }
    catch (e) {
        O.log('error', 'audit_write_failed', { requestId: rid, action, entity, error: String((e && e.message) || e) });
    }
}
function isAdmin(req) {
    const key = process.env.ADMIN_KEY;
    if (!key)
        return false;
    const got = String((req.headers && (req.headers['x-admin-key'] || req.headers['X-Admin-Key'])) || '');
    if (got.length !== key.length)
        return false;
    return node_crypto_1.default.timingSafeEqual(Buffer.from(got), Buffer.from(key));
}
async function handle(req, res) {
    {
        const url0 = new URL(String(req.url || '/'), 'http://localhost');
        if ((req.method === 'GET' || req.method === 'HEAD') && serveStatic(url0.pathname, res))
            return;
    }
    const rid = H.requestId(req);
    H.applyHeaders(res, req, rid);
    if (req.method === 'OPTIONS')
        return send(res, 204, {});
    const url = new URL(String(req.url || '/'), 'http://localhost');
    const path = url.pathname.replace(/^\/api/, '').replace(/\/+$/, '') || '/';
    let db;
    try {
        // Health answers even when the database settings are missing, so an uptime check
        // reports on the function rather than on its pool.
        if (path === '/')
            return send(res, 200, { ok: true, app: APP_NAME, version: APP_VERSION, request_id: rid });
        if (path === '/health')
            return health(res, rid);
        if (path === '/ops/status')
            return opsStatus(res, rid);
        db = (0, db_1.getPool)();
        if (req.method === 'POST') {
            const gate = writeLimiter.check(H.clientKey(req));
            if (!gate.ok) {
                res.setHeader('Retry-After', String(gate.retryAfter));
                return send(res, 429, { error: 'عدد المحاولات كبير، استنى ' + gate.retryAfter + ' ثانية وجرب تاني' });
            }
        }
        if (path === '/limits' && req.method === 'GET') {
            // The limits the planner enforces, read from the database the seed fills.
            let rows = [];
            try {
                ({ rows } = await db.query('SELECT key, value, note_ar, note_en FROM company_limits ORDER BY key'));
            }
            catch (e) {
                rows = [];
            }
            if (rows.length)
                return send(res, 200, { source: 'database', limits: rows });
            return send(res, 200, { source: 'configuration', limits: [
                    { key: 'days_min', value: 2, note_en: 'minimum plan length in days' },
                    { key: 'days_max', value: 6, note_en: 'maximum plan length in days' },
                    { key: 'per_session_max', value: 6, note_en: 'maximum exercises per session' }
                ] });
        }
        if (path === '/audit' && req.method === 'GET') {
            if (!isAdmin(req))
                return send(res, 401, { error: 'سجل التدقيق للمسؤولين بس (X-Admin-Key)' });
            const { rows } = await db.query('SELECT at, actor, action, entity, entity_id, ip, request_id, detail FROM audit_log ORDER BY at DESC LIMIT 50');
            return send(res, 200, { entries: rows });
        }
        if (path === '/meta' && req.method === 'GET') {
            // Six independent counts go out together instead of one after another.
            const [stats, muscleCount, equipment, levels, plans, signups] = await Promise.all([
                db.query('SELECT count(*)::int AS exercises, count(DISTINCT equipment)::int AS equipment_kinds FROM exercises'),
                db.query('SELECT count(DISTINCT m)::int AS muscles FROM exercises, unnest(primary_muscles) AS m'),
                db.query('SELECT equipment, count(*)::int AS n FROM exercises GROUP BY equipment ORDER BY n DESC'),
                db.query('SELECT level, count(*)::int AS n FROM exercises GROUP BY level'),
                db.query('SELECT count(*)::int AS n FROM plans'),
                db.query('SELECT count(*)::int AS n FROM signups'),
            ]);
            return cachedJson(req, res, H.pickSection({
                source: 'free-exercise-db (github.com/yuhonas/free-exercise-db), 876 exercises, public domain',
                exercises: stats.rows[0].exercises,
                muscles: muscleCount.rows[0].muscles,
                equipment: equipment.rows,
                levels: levels.rows,
                goals: Object.entries(P.GOALS).map(([id, g]) => ({ id, label: g.label, sets: g.sets, reps: g.reps, rest: g.rest })),
                plans: plans.rows[0].n,
                signups: signups.rows[0].n
            }, url.searchParams.get('section')));
        }
        if (path === '/exercise' && req.method === 'GET') {
            const name = url.searchParams.get('name');
            const { rows } = await db.query('SELECT name, level, equipment, force, mechanic, primary_muscles, secondary_muscles, instructions, images FROM exercises WHERE name = $1', [name]);
            if (!rows[0])
                return send(res, 404, { error: 'تمرين غير موجود' });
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
            if (!(bodyKg >= 35 && bodyKg <= 220))
                return send(res, 400, { error: 'الوزن لازم يكون بين 35 و 220 كجم' });
            const equipment = Array.isArray(body.equipment) && body.equipment.length ? body.equipment : ['body only'];
            let plan;
            try {
                plan = P.buildPlan({ exercises, goal: body.goal, level: body.level, days, equipment, perDay: Number(body.per_day || 6), seed: String(body.seed || 'lyaqati'), bodyKg });
            }
            catch (e) {
                return send(res, 400, { error: e.message });
            }
            const problems = P.validatePlan(plan);
            if (problems.length)
                return send(res, 500, { error: 'خطأ في بناء الخطة', problems });
            const code = code6();
            await db.query('INSERT INTO plans (code,goal,level,days,equipment,body_kg,plan) VALUES ($1,$2,$3,$4,$5,$6,$7)', [code, plan.goal, plan.level, plan.days, equipment, bodyKg, JSON.stringify(plan)]);
            await audit(db, 'visitor', 'create', 'plan', code, req, rid, { goal: plan.goal, level: plan.level, days: plan.days });
            return send(res, 201, { code, plan });
        }
        if (path === '/plans' && req.method === 'GET') {
            const code = String(url.searchParams.get('code') || '').toUpperCase();
            const { rows } = await db.query('SELECT code, plan, created_at FROM plans WHERE code = $1', [code]);
            if (!rows[0])
                return send(res, 404, { error: 'مفيش خطة بالكود ده' });
            return send(res, 200, { code: rows[0].code, created_at: rows[0].created_at, plan: rows[0].plan });
        }
        if (path === '/signups' && req.method === 'POST') {
            const gate = signupLimiter.check(H.clientKey(req));
            if (!gate.ok) {
                res.setHeader('Retry-After', String(gate.retryAfter));
                return send(res, 429, { error: 'عدد المحاولات كبير، استنى ' + gate.retryAfter + ' ثانية وجرب تاني' });
            }
            const body = await readBody(req);
            // A field nobody can see filled in is a bot, not a person.
            if (String(body.website || '').trim())
                return send(res, 400, { error: 'مش قادرين نحفظ الطلب ده' });
            const email = String(body.email || '').trim().toLowerCase();
            if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email))
                return send(res, 400, { error: 'اكتب إيميل صحيح' });
            const r = await db.query('INSERT INTO signups (email, goal) VALUES ($1,$2) ON CONFLICT (email) DO NOTHING RETURNING id', [email, body.goal || null]);
            if ((r.rowCount || 0) > 0)
                await audit(db, 'visitor', 'create', 'signup', email, req, rid, { goal: body.goal || null });
            const count = await db.query('SELECT count(*)::int AS n FROM signups');
            return send(res, 200, { saved: (r.rowCount || 0) > 0, total: count.rows[0].n });
        }
        return send(res, 404, { error: 'not found' });
    }
    catch (e) {
        const err = e;
        const status = err.status || 500;
        if (status === 500) {
            console.error('[' + rid + '] ' + req.method + ' ' + (req.url || '') + ' ' + (err.stack || err));
            await recordError('server', err.message || err, req.url, rid);
            return send(res, 500, { error: 'حصل خطأ في السيرفر، جرب تاني (رقم الطلب: ' + rid + ')' });
        }
        return send(res, status, { error: err.message });
    }
}
// One place that opens and closes every request: the access log line carries the same
// request id the response returns, so a slow call and a user's error report join up.
async function handler(req, res) {
    const startedAt = process.hrtime.bigint();
    const rid = H.requestId(req);
    if (!req.headers['x-request-id'])
        req.headers['x-request-id'] = rid;
    if (typeof res.on === 'function')
        res.on('finish', () => O.accessLog(req, res, rid, startedAt));
    return handle(req, res);
}
module.exports = handler;
