// API routes: Past Games / Archive (completed weeks and finished games, including revealed square authors).
'use strict';
const { fail } = require('../http');
const { db, save } = require('../store');
const { syncGame } = require('../game');

module.exports = async function archive(ctx) {
  const { res, url, route, me, need, send } = ctx;

  if (route === 'GET /archive') {
    need();
    // Ensure any newly ended games are archived before listing
    let dirty = false;
    for (const g of Object.values(db.games)) if (syncGame(g)) dirty = true;
    if (dirty) save();

    const all = url.searchParams.get('scope') === 'all';
    if (all && me.role === 'player') fail(403, 'Game Masters only');

    const list = (db.archives || [])
      .filter((a) => all || (a.playerIds || []).includes(me.id))
      .sort((a, b) => (b.archivedAt || 0) - (a.archivedAt || 0));

    return send(res, 200, { archives: list });
  }
};
