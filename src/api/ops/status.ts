import handler = require('../index');

// The ops status answers at /api/ops/status as well as /api/index/ops/status: the docs, the
// status report and the CI step all name /api/ops/status, and without this file the host answers
// 404 before the function ever runs.
export = handler;
