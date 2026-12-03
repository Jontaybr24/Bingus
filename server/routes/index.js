// The API router: works out which route a request is, turns away cross-site changes, reads the body and the signed-in
// reader, then offers the request to each group of routes in turn.
'use strict';
const { TRUST_PROXY } = require('../config');
const { send, fail, readBody } = require('../http');
const { currentUser } = require('../session');

// The groups, in the order their routes are tried. Each is `async function (ctx)`: it returns true once it has answered
// the request, and nothing when the request is not one of its routes.
const groups = [
  require('./accounts'), require('./users'), require('./tiles'), require('./games'), require('./library'),
  require('./friends'), require('./invites'), require('./squares'), require('./books'),
];
// Route code ends with `return send(...)`. The groups get this send as ctx.send: it sends the same way and returns true.
const answer = (...args) => (send(...args), true);

// ---------- routes ----------
async function api(req, res, url) {
  const method = req.method;
  const parts = url.pathname.split('/').filter(Boolean).slice(1); // drop "api"
  // "/games/abc123/leave" becomes "POST /games/:id/leave"; the real id stays in parts[1].
  const hasId = ['users', 'tiles', 'games', 'friends', 'invites'].includes(parts[0]) && parts[1] && parts[1] !== 'join';
  const route = `${method} /${parts.map((p, i) => (i === 1 && hasId ? ':id' : p)).join('/')}`;
  // Changes may only come from this site's own page. Browsers mark cross-site requests with Sec-Fetch-Site and Origin;
  // SameSite=Lax alone would still let a page on another port of the same host (a "same-site" page) act as the user.
  if (method !== 'GET' && method !== 'HEAD') {
    // Sec-Fetch-Site is set by the browser itself, so it's trusted first; Origin vs Host covers browsers without it.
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
  const needGM = () => (need().role !== 'player' ? me : fail(403, 'Gamemasters only'));
  const needKeeper = () => (['keeper', 'master'].includes(need().role) ? me : fail(403, 'Keepers only'));
  const needMaster = () => (need().role === 'master' ? me : fail(403, 'Master account only'));
  const ctx = { req, res, url, method, parts, route, body, me, need, needGM, needKeeper, needMaster, send: answer };
  for (const group of groups) if (await group(ctx)) return;

  fail(404, 'Not found');
}

module.exports = { api };
