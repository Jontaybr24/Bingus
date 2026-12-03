// API routes: setting or clearing one of your own squares.
'use strict';
const { fail } = require('../http');
const { db, save } = require('../store');
const { cleanStr } = require('../util');
const { isMember, gameView, gameStatus } = require('../game');

// Returns true once it has answered the request (see index.js), nothing if the request is not one of its routes.
module.exports = async function squares(ctx) {
  const { res, method, parts, body, me, need, send } = ctx;
  // Set or clear one of your own squares. status: "read" (only while the game is active), "planned", or null to clear.
  // Clearing has to be asked for outright: a request with no status at all is turned away, not taken as a clear.
  if (method === 'POST' && parts[0] === 'games' && parts[2] === 'squares' && parts.length === 4) {
    need();
    const g = db.games[parts[1]];
    if (!g || !isMember(g, me)) fail(404, 'Game not found');
    const tileId = Number(parts[3]);
    if (!Number.isInteger(tileId) || tileId < 0 || tileId >= g.tiles.length) fail(400, 'Bad tile');
    const player = g.players[me.id];
    const status = gameStatus(g);
    if (status === 'ended') fail(400, 'This game has ended');
    if (body.status === null) {
      delete player.squares[tileId];
    } else {
      if (!['read', 'planned'].includes(body.status)) fail(400, 'Bad status');
      if (body.status === 'read' && status !== 'active') fail(400, `You can log finished books once the game starts on ${g.start}. Plan it for now!`);
      const b = body.book || {};
      const book = {
        key: cleanStr(b.key, 40), title: cleanStr(b.title, 200) || fail(400, 'Pick a book'), author: cleanStr(b.author, 120),
        year: Number.isInteger(b.year) ? b.year : null, description: cleanStr(b.description, 700),
        cover: /^https:\/\/covers\.openlibrary\.org\/b\/id\/\d+-[SML]\.jpg$/.test(b.cover || '') ? b.cover : null,
      };
      player.squares[tileId] = { status: body.status, book, updatedAt: Date.now() };
    }
    save();
    return send(res, 200, { game: gameView(g, me) });
  }
};
