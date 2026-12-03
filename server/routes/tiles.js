// API routes: the shared pool of tiles.
'use strict';
const { fail } = require('../http');
const { db, save } = require('../store');
const { cleanStr, newId } = require('../util');

// Returns true once it has answered the request (see index.js), nothing if the request is not one of its routes.
module.exports = async function tiles(ctx) {
  const { res, route, parts, body, need, needGM, send } = ctx;
  // --- tile pool ---
  if (route === 'GET /tiles') { need(); return send(res, 200, { tiles: db.tiles }); }
  if (route === 'POST /tiles') {
    needGM();
    const text = cleanStr(body.text, 80) || fail(400, 'Tile text is required');
    if (db.tiles.some((t) => t.text.toLowerCase() === text.toLowerCase())) fail(409, 'That tile already exists');
    const tile = { id: newId(), text };
    db.tiles.push(tile); save();
    return send(res, 200, { tile });
  }
  if (route === 'DELETE /tiles/:id') {
    needGM();
    const before = db.tiles.length;
    db.tiles = db.tiles.filter((t) => t.id !== parts[1]);
    if (db.tiles.length === before) fail(404, 'No such tile');
    save(); // games keep their own copy of their tiles, so removing one from the pool never changes a game
    return send(res, 200, { ok: true });
  }
};
