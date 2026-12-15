// API routes: inviting friends to a game, answering invitations, and leaving a game.
'use strict';
const { fail } = require('../http');
const { db, save, dumpData } = require('../store');
const { backup } = require('../backup');
const { isMember, gameView, addPlayer, nameOf, syncGame } = require('../game');

module.exports = async function invites(ctx) {
  const { res, route, parts, body, me, need, send } = ctx;

  if (route === 'POST /games/:id/invite') {
    need();
    const g = db.games[parts[1]];
    if (!g || !isMember(g, me)) fail(404, 'Game not found');
    syncGame(g);
    if (g.phase === 'ended' && !g.settings.continueGame) fail(400, 'This game has ended');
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
    db.invites = db.invites.filter((i) => db.games[i.gameId]);
    const mine = db.invites.filter((i) => {
      const g = db.games[i.gameId];
      if (!g) return false;
      return i.to === me.id && (g.phase !== 'ended' || g.settings.continueGame) && !g.players[me.id];
    });
    return send(res, 200, {
      invites: mine.map((i) => {
        const g = db.games[i.gameId];
        return {
          gameId: g.id,
          name: g.name,
          weekNumber: g.weekNumber || 1,
          start: g.start,
          end: g.end,
          phase: g.phase,
          from: nameOf(i.from).username,
          playerCount: Object.keys(g.players).length,
        };
      }),
    });
  }
  if (route === 'POST /invites/:id/accept') {
    need();
    const inv = db.invites.find((i) => i.gameId === parts[1] && i.to === me.id) || fail(404, 'No such invitation');
    const g = db.games[inv.gameId] || fail(404, 'That game no longer exists');
    syncGame(g);
    if (g.phase === 'ended' && !g.settings.continueGame) fail(400, 'That game has already ended');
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
    if (g.creatorId === me.id) fail(400, 'The Game Master cannot leave their own game (you can delete it instead)');
    backup('pre-delete', dumpData());
    delete g.players[me.id];
    if (g.votes) delete g.votes[me.id];
    save();
    return send(res, 200, { ok: true });
  }
};
