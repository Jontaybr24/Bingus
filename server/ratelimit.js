// Rate limits (in memory, reset on restart), and the two clean-up timers that start when this file loads:
// expired sessions once a day, and old rate-limit entries every ten minutes.
'use strict';
const { TRUST_PROXY } = require('./config');
const { fail } = require('./http');
const { pruneSessions, save } = require('./store');

// ---------- rate limits (in memory; reset on restart) ----------
const hits = new Map();
function clientIp(req) {
  // The proxy appends the address it saw to the end; anything before that came from the client and can be faked.
  if (TRUST_PROXY && req.headers['x-forwarded-for']) return String(req.headers['x-forwarded-for']).split(',').at(-1).trim() || '?';
  return req.socket.remoteAddress || '?';
}
// Counts an attempt under key; fails with 429 once there have been max attempts within the window.
function limit(key, max, windowMs, msg = 'Too many attempts — please wait a few minutes and try again') {
  const now = Date.now();
  const list = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (list.length >= max) { hits.set(key, list); fail(429, msg); }
  list.push(now); hits.set(key, list);
}
function clearLimit(key) { hits.delete(key); }
setInterval(() => { if (pruneSessions()) save(); }, 864e5).unref();
setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (!v.some((t) => now - t < 3600e3)) hits.delete(k); }, 600e3).unref();

module.exports = { hits, clientIp, limit, clearLimit };
