"use strict";
const demo_page_1 = require("../lib/demo-page");
async function demoPage(req, res) {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end((0, demo_page_1.page)({
        name: 'Lyaqati',
        nameAr: 'ليّاقتي - عرض تجريبي موجّه',
        repo: 'https://github.com/moamen-altanahy/lyaqati'
    }));
}
module.exports = demoPage;
