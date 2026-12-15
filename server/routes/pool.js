// API routes: player tile submissions, GM tile pool additions/removals, and anonymous tile reporting.
'use strict';
const { fail } = require('../http');
const { limit } = require('../ratelimit');
const { db, save } = require('../store');
const { cleanStr, newId, hashReportIdentity } = require('../util');
const { isMember, canView, isGameGM, removeTileFromGame, gameView, syncGame } = require('../game');

module.exports = async function pool(ctx) {
  const { res, method, parts, body, me, need, send } = ctx;

  // POST /games/:id/submissions
  // - Players submit tiles targeted at another player (up to settings.submissionsPerPlayer per target) during 'submissions'.
  // - Game Master can add unlimited tiles (either general or targeted at a player) at any time before 'ended'.
  if (method === 'POST' && parts[0] === 'games' && parts[2] === 'submissions' && parts.length === 3) {
    need();
    const g = db.games[parts[1]];
    if (!g || !canView(g, me)) fail(404, 'Game not found');
    syncGame(g);

    const gm = isGameGM(g, me);
    const asGM = Boolean(body.asGM) && gm;
    const targetUserId = body.targetUserId ? cleanStr(body.targetUserId, 40) : null;

    if (asGM) {
      if (g.phase === 'ended') fail(400, 'This week has already ended');
      if (targetUserId && !g.players[targetUserId]) fail(400, 'That player is not in this game');
      const rawList = Array.isArray(body.texts) ? body.texts : [body.text];
      const texts = rawList.map((t) => cleanStr(t, 100)).filter(Boolean);
      if (!texts.length) fail(400, 'Enter at least one tile');
      let added = 0;
      for (const text of texts) {
        const dup = g.pool.some((t) => !t.removed && t.targetUserId === targetUserId && t.text.toLowerCase() === text.toLowerCase());
        if (dup) continue;
        g.pool.push({
          id: newId(),
          text,
          source: 'gm',
          targetUserId,
          authorId: me.id,
          createdAt: Date.now(),
          removed: false,
        });
        added++;
      }
      if (!added) fail(409, 'Those tiles are already in the pool');
      save();
      return send(res, 200, { game: gameView(g, me), added });
    }

    // Player submission
    if (!isMember(g, me)) fail(403, 'Join the game first');
    if (g.phase !== 'submissions') fail(400, 'Tile submissions are closed for this week');
    if (g.settings.submissionsPerPlayer <= 0) fail(400, 'Player tile submissions are disabled for this game');
    if (!targetUserId || !g.players[targetUserId]) fail(400, 'Pick a player to submit this tile for');
    if (targetUserId === me.id) fail(400, 'You submit tiles for other players, not yourself!');

    const text = cleanStr(body.text, 100);
    if (!text) fail(400, 'Write something they might be caught doing or saying');

    const myExisting = g.pool.filter(
      (t) => !t.removed && t.source === 'player' && t.authorId === me.id && t.targetUserId === targetUserId
    );
    if (myExisting.length >= g.settings.submissionsPerPlayer) {
      fail(400, `You already submitted ${g.settings.submissionsPerPlayer} tiles for that player`);
    }
    if (g.pool.some((t) => !t.removed && t.targetUserId === targetUserId && t.text.toLowerCase() === text.toLowerCase())) {
      fail(409, 'That exact tile was already submitted for them — try another!');
    }

    g.pool.push({
      id: newId(),
      text,
      source: 'player',
      targetUserId,
      authorId: me.id,
      createdAt: Date.now(),
      removed: false,
    });
    save();
    return send(res, 200, { game: gameView(g, me) });
  }

  // DELETE /games/:id/submissions/:tileId — player removes one of their own submissions while still in submissions phase
  if (method === 'DELETE' && parts[0] === 'games' && parts[2] === 'submissions' && parts.length === 4) {
    need();
    const g = db.games[parts[1]];
    if (!g || !isMember(g, me)) fail(404, 'Game not found');
    syncGame(g);
    if (g.phase !== 'submissions') fail(400, 'Submissions are already closed');
    const idx = g.pool.findIndex((t) => t.id === parts[3] && t.authorId === me.id && t.source === 'player');
    if (idx === -1) fail(404, 'No such submission');
    g.pool.splice(idx, 1);
    save();
    return send(res, 200, { game: gameView(g, me) });
  }

  // POST /games/:id/tiles/:tileId/remove — GM removes any tile from the game (and cleanly replaces it on all boards)
  if (method === 'POST' && parts[0] === 'games' && parts[2] === 'tiles' && parts[4] === 'remove' && parts.length === 5) {
    need();
    const g = db.games[parts[1]];
    if (!g || !canView(g, me)) fail(404, 'Game not found');
    if (!isGameGM(g, me)) fail(403, 'Only the Game Master can remove tiles from a game');
    const ok = removeTileFromGame(g, parts[3]);
    if (!ok) fail(404, 'Tile not found');
    save();
    return send(res, 200, { game: gameView(g, me) });
  }

  // POST /games/:id/reports — any player anonymously reports a tile to the GM
  if (method === 'POST' && parts[0] === 'games' && parts[2] === 'reports' && parts.length === 3) {
    need();
    const g = db.games[parts[1]];
    if (!g || !canView(g, me)) fail(404, 'Game not found');
    if (!g.settings.allowReports) fail(400, 'Tile reporting is disabled in this game');
    limit('report|' + me.id, 30, 3600e3, 'Too many reports — slow down a moment');

    const tileId = cleanStr(body.tileId, 40);
    const tile = g.pool.find((t) => t.id === tileId && !t.removed);
    if (!tile) fail(404, 'Tile not found');
    const context = ['weekly', 'candidate', 'daily', 'pool'].includes(body.context) ? body.context : 'weekly';
    const reason = cleanStr(body.reason, 200);
    const reporterHash = hashReportIdentity(g.id, tileId, me.id);

    g.reports ||= [];
    if (g.reports.some((r) => r.tileId === tileId && r.status === 'open' && r.reporterHash === reporterHash)) {
      fail(409, 'You already reported this tile to the Game Master');
    }

    g.reports.push({
      id: newId(),
      tileId: tile.id,
      tileText: tile.text,
      context,
      reason,
      createdAt: Date.now(),
      status: 'open',
      reporterHash, // NEVER exposed in any API response
    });
    save();
    return send(res, 200, { ok: true });
  }

  // POST /games/:id/reports/:reportId/dismiss — GM dismisses an anonymous report
  if (method === 'POST' && parts[0] === 'games' && parts[2] === 'reports' && parts[4] === 'dismiss' && parts.length === 5) {
    need();
    const g = db.games[parts[1]];
    if (!g || !canView(g, me)) fail(404, 'Game not found');
    if (!isGameGM(g, me)) fail(403, 'Game Master only');
    const rep = (g.reports || []).find((r) => r.id === parts[3]);
    if (!rep) fail(404, 'Report not found');
    rep.status = 'dismissed';
    save();
    return send(res, 200, { game: gameView(g, me) });
  }
};
