// GET /status - the status page, rendered here so it answers as a page on the deployed host.
import type { ApiRequest, ApiResponse } from '../lib/http';
import { render, type RenderConfig } from '../lib/status-page';

const CFG: RenderConfig = {
  nameEn: 'Lyaqati',
  nameAr: 'ليّاقتي',
  repo: 'https://github.com/moamen-altanahy/lyaqati',
  live: 'https://lyaqati.vercel.app',
  staging: process.env.STAGING_URL || '',
  dataPath: '/api/meta',
  cacheText: 'cache: HTTP 60 s with stale-while-revalidate on the read endpoints',
  auditText: 'staff key on the audit route, write rate limit on plans and a tighter one on signups',
  seedQuery: 'select count(*)::int as n from exercises',
};

async function statusPage(req: ApiRequest, res: ApiResponse): Promise<void> {
  try {
    const html = await render(CFG);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(html);
  } catch (e) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('status page failed: ' + String(((e as Error) && (e as Error).message) || e));
  }
}

export = statusPage;
