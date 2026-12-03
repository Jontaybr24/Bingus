// API routes: the Library (finished games and the cards played in them).
'use strict';
const { fail } = require('../http');
const { db } = require('../store');
const { gameStatus, playerViews } = require('../game');

// Returns true once it has answered the request (see index.js), nothing if the request is not one of its routes.
module.exports = async function library(ctx) {
  const { res, url, route, me, need, send } = ctx;
  // --- library: finished games. Readers see the ones they played, with their own and their friends' cards;
  // Gamemasters can ask for scope=all to see every finished game with every card.
  if (route === 'GET /library') {
    need();
    const all = url.searchParams.get('scope') === 'all';
    if (all && me.role === 'player') fail(403, 'Gamemasters only');
    const ended = Object.values(db.games).filter((g) => gameStatus(g) === 'ended' && (all || g.players[me.id]))
      .sort((a, b) => b.end.localeCompare(a.end) || b.createdAt - a.createdAt);
    return send(res, 200, { games: ended.map((g) => {
      const everyone = playerViews(g);
      const players = all ? everyone : everyone.filter((p) => p.id === me.id || me.friends.includes(p.id));
      return { id: g.id, name: g.name, start: g.start, end: g.end, creator: db.users[g.creatorId]?.username || '(removed)',
        tiles: g.tiles, playerCount: everyone.length, players,
        topShelves: Math.max(0, ...everyone.map((p) => p.shelves)),
        leaders: everyone.filter((p) => p.shelves > 0 && p.shelves === Math.max(...everyone.map((q) => q.shelves))).map((p) => p.username) };
    }) });
  }
};
