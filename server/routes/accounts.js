// API routes: registering, signing in and out, who you are, and changing your own password.
'use strict';
const crypto = require('crypto');
const { MASTER_USERNAME } = require('../config');
const { fail } = require('../http');
const { limit, clientIp, clearLimit } = require('../ratelimit');
const { startSession, sessionKey, sessionCookie } = require('../session');
const { db, save } = require('../store');
const { cleanStr, newId, hashPassword } = require('../util');
const { publicUser } = require('../game');

// Returns true once it has answered the request (see index.js), nothing if the request is not one of its routes.
module.exports = async function accounts(ctx) {
  const { req, res, route, body, me, need, send } = ctx;
  // --- accounts ---
  if (route === 'POST /register') {
    limit('reg|' + clientIp(req), 10, 3600e3, 'Too many new accounts from here — try again later');
    const username = cleanStr(body.username, 24);
    const password = typeof body.password === 'string' ? body.password : '';
    if (!/^[A-Za-z0-9_.-]{3,24}$/.test(username)) fail(400, 'Usernames are 3–24 letters, numbers, _ . or -');
    if (password.length < 6) fail(400, 'Passwords need at least 6 characters');
    // Hash before checking: there's no await between the checks and saving the account, so two sign-ups at the
    // same moment can't both take one name (or both become the master).
    const pw = await hashPassword(password);
    if (Object.values(db.users).some((u) => u.username.toLowerCase() === username.toLowerCase())) fail(409, 'That username is taken');
    const first = MASTER_USERNAME
      ? username.toLowerCase() === MASTER_USERNAME && !Object.values(db.users).some((u) => u.role === 'master')
      : Object.keys(db.users).length === 0;
    const user = { id: newId(), username, role: first ? 'master' : 'player', friends: [], createdAt: Date.now(), ...pw };
    db.users[user.id] = user;
    save();
    return send(res, 200, { user: publicUser(user) }, { 'Set-Cookie': startSession(req, user) });
  }
  if (route === 'POST /login') {
    const username = cleanStr(body.username, 24).toLowerCase();
    // Guessing one account is capped per address (8) and overall (50), so someone elsewhere can't lock you out with
    // a few wrong tries, but a spread-out attack on one account still stalls.
    const ip = clientIp(req), userKey = 'login-user|' + username + '|' + ip;
    limit('login-ip|' + ip, 30, 15 * 60e3); limit(userKey, 8, 15 * 60e3); limit('login-any|' + username, 50, 15 * 60e3);
    const user = Object.values(db.users).find((u) => u.username.toLowerCase() === username);
    const { hash } = await hashPassword(String(body.password || ''), user ? user.salt : 'x');
    if (!user || !crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(user.hash, 'hex'))) fail(401, 'Wrong username or password');
    clearLimit(userKey);
    return send(res, 200, { user: publicUser(user) }, { 'Set-Cookie': startSession(req, user) });
  }
  if (route === 'POST /logout') {
    const key = sessionKey(req);
    if (key) { delete db.sessions[key]; save(); }
    return send(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(req, '', 0) });
  }
  if (route === 'GET /me') return send(res, 200, { user: publicUser(me) });
  // Change your own password (needs the current one). Your other sessions are signed out; this one stays.
  if (route === 'POST /me/password') {
    need();
    limit('pw|' + me.id, 8, 15 * 60e3);
    const { hash } = await hashPassword(String(body.current || ''), me.salt);
    if (!crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(me.hash, 'hex'))) fail(400, 'Your current password is wrong');
    const password = typeof body.password === 'string' ? body.password : '';
    if (password.length < 6) fail(400, 'Passwords need at least 6 characters');
    Object.assign(me, await hashPassword(password));
    const keep = sessionKey(req);
    for (const [t, s] of Object.entries(db.sessions)) if (s.userId === me.id && t !== keep) delete db.sessions[t];
    save();
    return send(res, 200, { ok: true });
  }
};
