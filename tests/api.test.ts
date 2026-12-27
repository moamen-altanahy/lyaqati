process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgres://user:pass@127.0.0.1:5432/lyaqati_test';
import * as H from '../src/lib/hardening';
import handlerModule = require('../src/api/index');
// The handler is typed against Node's real request and response; this suite passes hand-built
// stand-ins for the parts it touches, so the call sites are typed loosely on purpose.
const handler = handlerModule as unknown as (req: any, res: any) => Promise<void>;

// The fakes stand in for the parts of Node's request and response the handler touches.
function fakeRes(): any {
  const headers = {};
  return {
    headers,
    statusCode: 0,
    body: null,
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    end(b) { this.body = b ? JSON.parse(b) : null; },
  };
}

function fakeReq(over?: any): any {
  // the root now serves the page, so the header tests ask a JSON route instead
  return Object.assign({ method: 'GET', url: '/api/health', headers: {}, socket: { remoteAddress: '10.0.0.1' } }, over || {});
}

function streamReq(chunks: any, over?: any): any {
  const req = Object.assign({ method: 'POST', url: '/api/signups', headers: { 'content-type': 'application/json' }, socket: { remoteAddress: '10.0.0.2' } }, over || {});
  req[Symbol.asyncIterator] = async function* () { for (const c of chunks) yield Buffer.from(c); };
  return req;
}

test('every response carries the security headers and a request id', async () => {
  const res = fakeRes();
  await handler(fakeReq(), res);
  // health answers 200 with a database and 503 without one; either way the headers and the id are there
  expect(res.statusCode).toBe(res.body.ok ? 200 : 503);
  expect(res.headers['x-content-type-options']).toBe('nosniff');
  expect(res.headers['x-frame-options']).toBe('DENY');
  expect(res.headers['referrer-policy']).toBe('no-referrer');
  expect(res.headers['strict-transport-security']).toMatch(/max-age=/);
  expect(res.headers['content-security-policy']).toMatch(/frame-ancestors 'none'/);
  expect(res.headers['x-request-id']).toMatch(/^[0-9a-f]{32}$/);
  expect(res.body.request_id).toBe(res.headers['x-request-id']);
});

test('an incoming request id is echoed back and a malformed one is replaced', async () => {
  const echoed = fakeRes();
  await handler(fakeReq({ headers: { 'x-request-id': 'abc-123-XYZ' } }), echoed);
  expect(echoed.headers['x-request-id']).toBe('abc-123-XYZ');

  const replaced = fakeRes();
  await handler(fakeReq({ headers: { 'x-request-id': 'no way!' } }), replaced);
  expect(replaced.headers['x-request-id']).not.toBe('no way!');
  expect(replaced.headers['x-request-id']).toMatch(/^[0-9a-f]{32}$/);
});

test('its own origin is allowed and a foreign origin is not', async () => {
  const own = fakeRes();
  await handler(fakeReq({ headers: { origin: 'https://lyaqati.vercel.app' } }), own);
  expect(own.headers['access-control-allow-origin']).toBe('https://lyaqati.vercel.app');
  expect(own.headers.vary).toBe('Origin');

  const foreign = fakeRes();
  await handler(fakeReq({ headers: { origin: 'https://evil.example' } }), foreign);
  expect(foreign.headers['access-control-allow-origin']).toBe(undefined);
});

test('a write that is not JSON is refused', async () => {
  const res = fakeRes();
  await handler(streamReq(['{}'], { headers: { 'content-type': 'text/plain' } }), res);
  expect(res.statusCode).toBe(415);
  expect(res.body.error).toBeTruthy();
});

test('an oversized write is refused instead of buffered', async () => {
  const res = fakeRes();
  await handler(streamReq([JSON.stringify({ email: 'a@b.co', pad: 'x'.repeat(9000) })]), res);
  expect(res.statusCode).toBe(413);
});

test('repeated signups from one client are rate limited with a Retry-After', async () => {
  const codes = [];
  for (let i = 0; i < 13; i += 1) {
    const res = fakeRes();
    await handler(streamReq(['{}'], { headers: { 'content-type': 'application/json', 'x-forwarded-for': '198.51.100.9' } }), res);
    codes.push(res.statusCode);
    if (res.statusCode === 429) expect(Number(res.headers['retry-after']) > 0).toBeTruthy();
  }
  expect(codes[0]).toBe(400);
  expect(codes.includes(429)).toBeTruthy();
});

test('the hidden field catches a bot before anything is written', async () => {
  const res = fakeRes();
  await handler(streamReq([JSON.stringify({ email: 'a@b.co', website: 'http://spam.example' })], { headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.44' } }), res);
  expect(res.statusCode).toBe(400);
  expect(res.body.error).toBeTruthy();
});

test('?section= returns one part of a payload and refuses an unknown one', () => {
  const data = { exercises: 876, equipment: [], levels: [] };
  expect(H.pickSection(data, 'levels')).toEqual({ levels: [] });
  expect(H.pickSection(data, '')).toEqual(data);
  expect(() => H.pickSection(data, 'nope')).toThrow(/unknown section/);
});

test('the cache tag is stable for the same payload and changes with it', () => {
  expect(H.etag('a')).toMatch(/^"[0-9a-f]{16}"$/);
  expect(H.etag('{"a":1}')).toBe(H.etag('{"a":1}'));
  expect(H.etag('{"a":1}')).not.toBe(H.etag('{"a":2}'));
});

test('the health answer reports the database state instead of always claiming ok', async () => {
  const res = fakeRes();
  await handler(fakeReq({ url: '/api/health' }), res);
  // A unit run may or may not have a database; either way the answer must agree with the check.
  expect(res.body.checks && typeof res.body.checks.db === 'object').toBeTruthy();
  if (res.body.checks.db.ok) {
    expect(res.statusCode).toBe(200);
    expect(res.body.ok).toBe(true);
  } else {
    expect(res.statusCode).toBe(503);
    expect(res.body.ok).toBe(false);
  }
});

test('the status answer carries the CI block and the live check', async () => {
  const res = fakeRes();
  await handler(fakeReq({ url: '/api/ops/status' }), res);
  expect(res.statusCode).toBe(200);
  expect(res.body.ci && typeof res.body.ci === 'object').toBeTruthy();
  expect(['ok', 'degraded'].includes(res.body.live.health)).toBeTruthy();
});
