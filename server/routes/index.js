// The API router: resolves routes, blocks cross-site mutations, parses JSON bodies, and dispatches to route groups.
'use strict';
const { TRUST_PROXY } = require('../config');
const { send, fail, readBody } = require('../http');
const { currentUser } = require('../session');

const groups = [
  require('./accounts'),
  require('./users'),
  require('./tiles'),
  require('./games'),
  require('./pool'),
  require('./squares'),
  require('./archive'),
  require('./friends'),
  require('./invites'),
];

const answer = (...args) => (send(...args), true);

async function api(req, res, url) {
  const method = req.method;
  const parts = url.pathname.split('/').filter(Boolean).slice(1); // drop "api"
  const hasId = ['users', 'tiles', 'games', 'friends', 'invites'].includes(parts[0]) && parts[1] && parts[1] !== 'join';
  const route = `${method} /${parts.map((p, i) => (i === 1 && hasId ? ':id' : p)).join('/')}`;

  if (method !== 'GET' && method !== 'HEAD') {
    const site = req.headers['sec-fetch-site'];
    const origin = req.headers.origin;
    let crossSite;
    if (site) crossSite = site !== 'same-origin' && site !== 'none';
    else if (origin) {
      const host = (TRUST_PROXY && req.headers['x-forwarded-host']) || req.headers.host;
      try { crossSite = new URL(origin).host !== host; } catch { crossSite = true; }
    }
    if (crossSite) fail(403, 'Cross-site request blocked');
  }

  const body = ['POST', 'PUT', 'DELETE'].includes(method) ? await readBody(req) : {};
  const me = currentUser(req);
  const need = () => me || fail(401, 'Please sign in');
  const needGM = () => (need().role !== 'player' ? me : fail(403, 'Game Masters only'));
  const needMaster = () => (need().role === 'master' ? me : fail(403, 'Master account only'));

  const ctx = { req, res, url, method, parts, route, body, me, need, needGM, needMaster, send: answer };
  for (const group of groups) if (await group(ctx)) return;

  fail(404, 'Not found');
}

module.exports = { api };
