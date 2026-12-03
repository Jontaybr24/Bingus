// Bookworm server: serves the page, keeps accounts and games, and proxies book lookups to Open Library.
// No dependencies. Everything lives in one file: DATA_DIR/data.json (see load/save). The copies the server takes of it
// on its own (at every start, hourly, and before anything is removed) are in DATA_DIR/backups/ (see the backups section).
//
// Roles, lowest to highest: player < gamemaster < keeper < master.
//   gamemaster: manages the shared tile pool and can promote players to Gamemaster.
//   keeper:     everything a Gamemaster can do, plus resetting the passwords of players and Gamemasters.
//   master:     everything; the only one who can make or remove Keepers, demote, remove accounts, and reset
//               Keeper or master passwords. The first account registered (or MASTER_USERNAME, if set) is the master.
//
// Layout: this file only starts the server. The pieces are in server/: config (settings), store (the data), backup,
// game (rules and views), http, session, ratelimit, books, and routes/ (the API, one file per group of routes).
'use strict';
const http = require('http');
const { PORT, HOST, DATA_FILE } = require('./server/config');
// These two do work as they load, and in this order: the data (load, migrate, first save, hourly copy), then the clean-up timers.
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
}).listen(PORT, HOST, () => console.log(`Bookworm listening on http://${HOST}:${PORT} (data: ${DATA_FILE})`));
