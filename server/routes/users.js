// API routes: the readers list, promoting and demoting, resetting passwords, and removing accounts.
'use strict';
const { fail } = require('../http');
const { sessionKey } = require('../session');
const { db, save, dumpData } = require('../store');
const { backup } = require('../backup');
const { hashPassword } = require('../util');
const { publicUser } = require('../game');

// Returns true once it has answered the request (see index.js), nothing if the request is not one of its routes.
module.exports = async function users(ctx) {
  const { req, res, route, parts, body, me, needGM, needKeeper, needMaster, send } = ctx;
  // --- users (Gamemasters see the list and can promote; only the master can demote or remove) ---
  if (route === 'GET /users') {
    needGM();
    return send(res, 200, { users: Object.values(db.users).map(publicUser).sort((a, b) => a.username.localeCompare(b.username)) });
  }
  if (route === 'POST /users/:id/promote') {
    needGM();
    const u = db.users[parts[1]] || fail(404, 'No such account');
    if (u.role === 'player') { u.role = 'gamemaster'; save(); }
    return send(res, 200, { user: publicUser(u) });
  }
  // A Keeper sets a new password for a player or Gamemaster; only the master may reset a Keeper's or the master's.
  // The account is signed out everywhere.
  if (route === 'POST /users/:id/password') {
    needKeeper();
    const u = db.users[parts[1]] || fail(404, 'No such account');
    if ((u.role === 'keeper' || u.role === 'master') && me.role !== 'master') fail(403, "Only the master can reset a Keeper's password");
    const password = typeof body.password === 'string' ? body.password : '';
    if (password.length < 6) fail(400, 'Passwords need at least 6 characters');
    Object.assign(u, await hashPassword(password));
    const keep = u.id === me.id ? sessionKey(req) : null;
    for (const [t, s] of Object.entries(db.sessions)) if (s.userId === u.id && t !== keep) delete db.sessions[t];
    save();
    return send(res, 200, { ok: true });
  }
  // Demote steps one rank down: Keeper -> Gamemaster -> player. Master only.
  if (route === 'POST /users/:id/demote') {
    needMaster();
    const u = db.users[parts[1]] || fail(404, 'No such account');
    const down = { keeper: 'gamemaster', gamemaster: 'player' }[u.role];
    if (down) { u.role = down; save(); }
    return send(res, 200, { user: publicUser(u) });
  }
  if (route === 'POST /users/:id/keeper') {
    needMaster();
    const u = db.users[parts[1]] || fail(404, 'No such account');
    if (u.role === 'player' || u.role === 'gamemaster') { u.role = 'keeper'; save(); }
    return send(res, 200, { user: publicUser(u) });
  }
  if (route === 'DELETE /users/:id') {
    needMaster();
    const u = db.users[parts[1]] || fail(404, 'No such account');
    if (u.role === 'master') fail(400, 'The master account cannot be removed');
    backup('pre-delete', dumpData());
    delete db.users[u.id];
    for (const [t, s] of Object.entries(db.sessions)) if (s.userId === u.id) delete db.sessions[t];
    for (const g of Object.values(db.games)) delete g.players[u.id];
    for (const other of Object.values(db.users)) other.friends = other.friends.filter((id) => id !== u.id);
    db.friendRequests = db.friendRequests.filter((r) => r.from !== u.id && r.to !== u.id);
    db.invites = db.invites.filter((i) => i.from !== u.id && i.to !== u.id);
    save();
    return send(res, 200, { ok: true });
  }
};
