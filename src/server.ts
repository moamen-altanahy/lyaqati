// Local dev server: it routes the pages and the API exactly like the deployed host does, so the
// browser suite and a person see the same thing.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import type { ApiRequest, ApiResponse } from './lib/http';
import handler = require('./api/index');
import statusPage = require('./api/status-page');
import demoPage = require('./api/demo-page');

const STATIC: Record<string, string> = { '/': 'index.html', '/ui.js': 'ui.js', '/styles.css': 'styles.css', '/favicon.ico': 'favicon.ico',
  // the deployed function answers /status.json; the dev server has to answer it too, or the page's own
  // chip cannot read the run it publishes
  '/status.json': 'status.json' };
const PAGES: Record<string, (req: ApiRequest, res: ApiResponse) => unknown> = { '/status': statusPage, '/demo': demoPage };
const PORT = process.env.PORT || 3000;

http.createServer((req, res) => {
  const url = String(req.url || '/');
  if (url.startsWith('/api/')) return handler(req as ApiRequest, res as ApiResponse);
  const page = PAGES[url.split('?')[0].replace(/\/$/, '')];
  if (page) return page(req as ApiRequest, res as ApiResponse);
  const file = STATIC[url.split('?')[0]];
  if (!file) { res.statusCode = 404; return res.end('not found'); }
  const type = file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css'
    : file.endsWith('.ico') ? 'image/x-icon'
    : file.endsWith('.json') ? 'application/json' : 'text/html';
  res.setHeader('Content-Type', type + '; charset=utf-8');
  fs.createReadStream(path.join(__dirname, file)).pipe(res);
}).listen(PORT, () => console.log('lyaqati on http://localhost:' + PORT));
