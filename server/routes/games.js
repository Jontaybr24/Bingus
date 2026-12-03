// API routes: listing, creating, joining, viewing and deleting games.
'use strict';
const { fail } = require('../http');
const { limit } = require('../ratelimit');
const { db, save, dumpData } = require('../store');
const { backup } = require('../backup');
const { cleanStr, validDate, shuffle, dict, newId } = require('../util');
const { canView, gameSummary, gameView, gameStatus, CARD_TILES, addPlayer, newCode } = require('../game');

// Returns true once it has answered the request (see index.js), nothing if the request is not one of its routes.
module.exports = async function games(ctx) {
  const { res, route, parts, body, me, need, send } = ctx;
  // --- games ---
  if (route === 'GET /games') {
    need();
    const list = Object.values(db.games).filter((g) => canView(g, me)).sort((a, b) => b.createdAt - a.createdAt);
    return send(res, 200, { games: list.map((g) => gameSummary(g, me)) });
  }
  if (route === 'POST /games') {
    need();
    limit('newgame|' + me.id, 20, 3600e3, 'You have made a lot of games — try again in a while');
    const name = cleanStr(body.name, 60) || fail(400, 'Give the game a name');
    if (!validDate(body.start) || !validDate(body.end)) fail(400, 'Pick a start and end date');
    if (body.end < body.start) fail(400, 'The end date must be on or after the start date');
    const chosen = (Array.isArray(body.tileIds) ? body.tileIds : []).map((id) => db.tiles.find((t) => t.id === id)).filter(Boolean);
    const custom = (Array.isArray(body.custom) ? body.custom : []).map((t) => cleanStr(t, 80)).filter(Boolean);
    const picked = [...new Map([...chosen.map((t) => t.text), ...custom].map((t) => [t.toLowerCase(), t])).values()];
    if (picked.length > CARD_TILES) fail(400, `That's ${picked.length} tiles — a card has ${CARD_TILES} plus the free space`);
    const rest = shuffle(db.tiles.map((t) => t.text).filter((t) => !picked.some((p) => p.toLowerCase() === t.toLowerCase())));
    while (picked.length < CARD_TILES && rest.length) picked.push(rest.pop());
    if (picked.length < CARD_TILES) fail(400, 'Not enough tiles to fill a card — add some custom tiles');
    const g = {
      id: newId(), code: newCode(), name, start: body.start, end: body.end, creatorId: me.id, createdAt: Date.now(), freeCenter: true,
      tiles: picked.map((text, i) => ({ id: i, text, custom: custom.some((c) => c.toLowerCase() === text.toLowerCase()) })),
      players: dict(),
    };
    addPlayer(g, me.id);
    db.games[g.id] = g; save();
    return send(res, 200, { game: gameView(g, me) });
  }
  if (route === 'POST /games/join') {
    need();
    const code = cleanStr(body.code, 12).toUpperCase().replace(/[^A-Z0-9]/g, '');
    const g = Object.values(db.games).find((x) => x.code === code);
    if (!g) { limit('join|' + me.id, 20, 15 * 60e3, 'Too many wrong codes — please wait a few minutes'); fail(404, 'No game has that code'); }
    if (gameStatus(g) === 'ended') fail(400, 'That game has already ended');
    addPlayer(g, me.id); save();
    return send(res, 200, { game: gameView(g, me) });
  }
  if (route === 'GET /games/:id') {
    need();
    const g = db.games[parts[1]];
    if (!g || !canView(g, me)) fail(404, 'Game not found');
    return send(res, 200, { game: gameView(g, me) });
  }
  if (route === 'DELETE /games/:id') {
    need();
    const g = db.games[parts[1]];
    if (!g || !canView(g, me)) fail(404, 'Game not found');
    if (g.creatorId !== me.id && me.role !== 'master') fail(403, 'Only the creator or the master can delete a game');
    backup('pre-delete', dumpData());
    delete db.games[g.id];
    db.invites = db.invites.filter((i) => i.gameId !== g.id);
    save();
    return send(res, 200, { ok: true });
  }
};
