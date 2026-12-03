// API routes: inviting friends to a game, answering invitations, and leaving a game.
'use strict';
const { fail } = require('../http');
const { db, save, dumpData } = require('../store');
const { backup } = require('../backup');
const { isMember, gameView, gameStatus, addPlayer, nameOf } = require('../game');

// Returns true once it has answered the request (see index.js), nothing if the request is not one of its routes.
module.exports = async function invites(ctx) {
  const { res, route, parts, body, me, need, send } = ctx;
  // --- game invitations (to friends only) ---
  if (route === 'POST /games/:id/invite') {
    need();
    const g = db.games[parts[1]];
    if (!g || !isMember(g, me)) fail(404, 'Game not found');
    if (gameStatus(g) === 'ended') fail(400, 'This game has ended');
    const ids = (Array.isArray(body.userIds) ? body.userIds : []).filter((id) => me.friends.includes(id) && !g.players[id]);
    let sent = 0;
    for (const to of ids) {
      if (db.invites.some((i) => i.gameId === g.id && i.to === to)) continue;
      db.invites.push({ gameId: g.id, from: me.id, to, at: Date.now() }); sent++;
    }
    save();
    return send(res, 200, { sent });
  }
  if (route === 'GET /invites') {
    need();
    db.invites = db.invites.filter((i) => db.games[i.gameId]); // drop invites to deleted games
    const mine = db.invites.filter((i) => i.to === me.id && gameStatus(db.games[i.gameId]) !== 'ended' && !db.games[i.gameId].players[me.id]);
    return send(res, 200, { invites: mine.map((i) => {
      const g = db.games[i.gameId];
      return { gameId: g.id, name: g.name, start: g.start, end: g.end, status: gameStatus(g), from: nameOf(i.from).username, playerCount: Object.keys(g.players).length };
    }) });
  }
  if (route === 'POST /invites/:id/accept') {
    need();
    const inv = db.invites.find((i) => i.gameId === parts[1] && i.to === me.id) || fail(404, 'No such invitation');
    const g = db.games[inv.gameId] || fail(404, 'That game no longer exists');
    if (gameStatus(g) === 'ended') fail(400, 'That game has already ended');
    addPlayer(g, me.id);
    db.invites = db.invites.filter((i) => !(i.gameId === g.id && i.to === me.id));
    save();
    return send(res, 200, { game: gameView(g, me) });
  }
  if (route === 'DELETE /invites/:id') {
    need();
    db.invites = db.invites.filter((i) => !(i.gameId === parts[1] && i.to === me.id));
    save();
    return send(res, 200, { ok: true });
  }
  if (route === 'POST /games/:id/leave') {
    need();
    const g = db.games[parts[1]];
    if (!g || !isMember(g, me)) fail(404, 'Game not found');
    backup('pre-delete', dumpData());
    delete g.players[me.id]; save();
    return send(res, 200, { ok: true });
  }
};
