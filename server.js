"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
// Local dev server: it routes the pages and the API exactly like the deployed host does, so the
// browser suite and a person see the same thing.
const node_http_1 = __importDefault(require("node:http"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const handler = require("./api/index");
const statusPage = require("./api/status-page");
const demoPage = require("./api/demo-page");
const STATIC = { '/': 'index.html', '/ui.js': 'ui.js', '/styles.css': 'styles.css', '/favicon.ico': 'favicon.ico',
    // the deployed function answers /status.json; the dev server has to answer it too, or the page's own
    // chip cannot read the run it publishes
    '/status.json': 'status.json' };
const PAGES = { '/status': statusPage, '/demo': demoPage };
const PORT = process.env.PORT || 3000;
node_http_1.default.createServer((req, res) => {
    const url = String(req.url || '/');
    if (url.startsWith('/api/'))
        return handler(req, res);
    const page = PAGES[url.split('?')[0].replace(/\/$/, '')];
    if (page)
        return page(req, res);
    const file = STATIC[url.split('?')[0]];
    if (!file) {
        res.statusCode = 404;
        return res.end('not found');
    }
    const type = file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css'
        : file.endsWith('.ico') ? 'image/x-icon'
            : file.endsWith('.json') ? 'application/json' : 'text/html';
    res.setHeader('Content-Type', type + '; charset=utf-8');
    node_fs_1.default.createReadStream(node_path_1.default.join(__dirname, file)).pipe(res);
}).listen(PORT, () => console.log('lyaqati on http://localhost:' + PORT));
