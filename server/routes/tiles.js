// API routes: the shared global Bingus tile pool.
'use strict';
const { fail } = require('../http');
const { db, save } = require('../store');
const { cleanStr, newId } = require('../util');

module.exports = async function tiles(ctx) {
  const { res, route, parts, body, need, needGM, send } = ctx;
  if (route === 'GET /tiles') { need(); return send(res, 200, { tiles: db.tiles }); }
  if (route === 'POST /tiles') {
    needGM();
    const text = cleanStr(body.text, 100) || fail(400, 'Tile text is required');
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
    save();
    return send(res, 200, { ok: true });
  }
};
