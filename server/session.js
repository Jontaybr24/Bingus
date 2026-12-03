// Sessions: the cookie that keeps a reader signed in, and who is signed in on a request.
'use strict';
const crypto = require('crypto');
const { COOKIE, SESSION_DAYS } = require('./config');
const { isHttps, cookies } = require('./http');
const { tokenKey } = require('./util');
const { db, save } = require('./store');

function sessionCookie(req, token, maxAge) {
  return `${COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${isHttps(req) ? '; Secure' : ''}`;
}
function sessionKey(req) {
  const token = cookies(req)[COOKIE];
  return token && /^[0-9a-f]{64}$/.test(token) ? tokenKey(token) : null;
}
function currentUser(req) {
  const key = sessionKey(req);
  const s = key && db.sessions[key];
  if (!s) return null;
  if (s.expires < Date.now()) { delete db.sessions[key]; save(); return null; }
  return db.users[s.userId] || null;
}
function startSession(req, user) {
  const token = crypto.randomBytes(32).toString('hex');
  db.sessions[tokenKey(token)] = { userId: user.id, expires: Date.now() + SESSION_DAYS * 864e5 };
  save();
  return sessionCookie(req, token, SESSION_DAYS * 86400);
}

module.exports = { sessionCookie, sessionKey, currentUser, startSession };
