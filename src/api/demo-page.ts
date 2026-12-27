// GET /demo - the guided demo, served from the app so it needs no static hosting.
import type { ApiRequest, ApiResponse } from '../lib/http';
import { page } from '../lib/demo-page';

async function demoPage(req: ApiRequest, res: ApiResponse): Promise<void> {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(page({
    name: 'Lyaqati',
    nameAr: 'ليّاقتي - عرض تجريبي موجّه',
    repo: 'https://github.com/moamen-altanahy/lyaqati'
  }));
}

export = demoPage;
