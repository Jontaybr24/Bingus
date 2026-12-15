// API routes: player list, promoting/demoting GMs, Master-only password resets, and removing accounts.
'use strict';
const { fail } = require('../http');
const { sessionKey } = require('../session');
const { db, save, dumpData } = require('../store');
const { backup } = require('../backup');
const { hashPassword } = require('../util');
const { publicUser } = require('../game');

module.exports = async function users(ctx) {
  const { req, res, route, parts, body, me, needGM, needMaster, send } = ctx;

  if (route === 'GET /users') {
    needGM();
    return send(res, 200, {
      users: Object.values(db.users).map(publicUser).sort((a, b) => a.username.localeCompare(b.username)),
    });
  }
  if (route === 'POST /users/:id/promote') {
    needGM();
    const u = db.users[parts[1]] || fail(404, 'No such account');
    if (u.role === 'player') { u.role = 'gamemaster'; save(); }
    return send(res, 200, { user: publicUser(u) });
  }
  // Only the Master account can reset passwords.
  if (route === 'POST /users/:id/password') {
    needMaster();
    const u = db.users[parts[1]] || fail(404, 'No such account');
    const password = typeof body.password === 'string' ? body.password : '';
    if (password.length < 6) fail(400, 'Passwords need at least 6 characters');
    Object.assign(u, await hashPassword(password));
    const keep = u.id === me.id ? sessionKey(req) : null;
    for (const [t, s] of Object.entries(db.sessions)) if (s.userId === u.id && t !== keep) delete db.sessions[t];
    save();
    return send(res, 200, { ok: true });
  }
  // Demote GM back to player. Master only.
  if (route === 'POST /users/:id/demote') {
    needMaster();
    const u = db.users[parts[1]] || fail(404, 'No such account');
    if (u.role === 'gamemaster') { u.role = 'player'; save(); }
    return send(res, 200, { user: publicUser(u) });
  }
  if (route === 'DELETE /users/:id') {
    needMaster();
    const u = db.users[parts[1]] || fail(404, 'No such account');
    if (u.role === 'master') fail(400, 'The master account cannot be removed');
    backup('pre-delete', dumpData());
    delete db.users[u.id];
    for (const [t, s] of Object.entries(db.sessions)) if (s.userId === u.id) delete db.sessions[t];
    for (const g of Object.values(db.games)) {
      delete g.players[u.id];
      if (g.votes) delete g.votes[u.id];
    }
    for (const other of Object.values(db.users)) other.friends = other.friends.filter((id) => id !== u.id);
    db.friendRequests = db.friendRequests.filter((r) => r.from !== u.id && r.to !== u.id);
    db.invites = db.invites.filter((i) => i.from !== u.id && i.to !== u.id);
    save();
    return send(res, 200, { ok: true });
  }
};
