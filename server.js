// Bingus server: serves the page, manages accounts, weekly/daily Bingus games, anonymous tile reports, and archives.
// No dependencies. Everything lives in DATA_DIR/data.json with automatic backups in DATA_DIR/backups/.
//
// Roles, lowest to highest: player < gamemaster < master.
//   gamemaster: manages the shared tile pool, promotes players to Gamemaster, and moderates games.
//   master:     everything; the only account that can reset passwords, demote GMs, or remove accounts.
//               The first account registered (or MASTER_USERNAME, if set) is the master.
'use strict';
const http = require('http');
const { PORT, HOST, DATA_FILE } = require('./server/config');
require('./server/store');
require('./server/ratelimit');
const { send, HttpError, serveStatic } = require('./server/http');
const { api } = require('./server/routes');

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://local');
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'Method not allowed' });
    serveStatic(req, res, url.pathname);
  } catch (e) {
    if (!(e instanceof HttpError)) console.error(e);
    if (!res.headersSent) send(res, e.status || 500, { error: e instanceof HttpError ? e.message : 'Something went wrong' });
  }
}).listen(PORT, HOST, () => console.log(`Bingus listening on http://${HOST}:${PORT} (data: ${DATA_FILE})`));
