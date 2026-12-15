// API routes: voting on the Weekly Card, stamping Weekly Card squares, and stamping Daily Card squares.
'use strict';
const { fail } = require('../http');
const { db, save } = require('../store');
const { cleanStr, today, validDate } = require('../util');
const { isMember, isGameGM, gameView, syncGame } = require('../game');

module.exports = async function squares(ctx) {
  const { res, method, parts, body, me, need, send } = ctx;

  // POST /games/:id/vote — non-Bingus player votes for candidate card 0, 1, or 2
  if (method === 'POST' && parts[0] === 'games' && parts[2] === 'vote' && parts.length === 3) {
    need();
    const g = db.games[parts[1]];
    if (!g || !isMember(g, me)) fail(404, 'Game not found');
    syncGame(g);
    if (g.phase !== 'voting') fail(400, 'Voting is not currently open');
    if (g.bingusId === me.id) fail(403, 'The Bingus cannot vote on their own Weekly Card!');
    const choice = Number(body.candidateId);
    if (![0, 1, 2].includes(choice)) fail(400, 'Pick Card A, Card B, or Card C');
    g.votes[me.id] = choice;
    syncGame(g); // auto-finalizes if everyone has now voted!
    save();
    return send(res, 200, { game: gameView(g, me) });
  }

  // POST /games/:id/weekly/:tileId — non-Bingus player stamps or clears a square on the shared Weekly Card
  if (method === 'POST' && parts[0] === 'games' && parts[2] === 'weekly' && parts.length === 4) {
    need();
    const g = db.games[parts[1]];
    if (!g || !isMember(g, me)) fail(404, 'Game not found');
    syncGame(g);
    if (g.phase !== 'active') fail(400, g.phase === 'ended' ? 'This week has ended' : 'The Weekly Card is not active yet');
    if (g.bingusId === me.id) fail(403, 'You are The Bingus! You can only view the Weekly Card.');
    if (!g.weeklyCard) fail(400, 'No Weekly Card yet');

    const tileId = parts[3];
    if (!g.weeklyCard.order.includes(tileId)) fail(400, 'That tile is not on the Weekly Card');

    if (body.marked === false) {
      const existing = g.weeklyCard.squares[tileId];
      if (existing && existing.markedBy !== me.id && !isGameGM(g, me)) {
        fail(403, 'Only the player who stamped this square or the Game Master can clear it');
      }
      delete g.weeklyCard.squares[tileId];
    } else if (body.marked === true) {
      const note = cleanStr(body.note, 220);
      g.weeklyCard.squares[tileId] = {
        markedBy: me.id,
        note,
        markedAt: Date.now(),
      };
    } else {
      fail(400, 'Specify marked: true or false');
    }
    save();
    return send(res, 200, { game: gameView(g, me) });
  }

  // POST /games/:id/daily/:date/:tileId — player stamps or clears a square on their own Daily Card for today
  if (method === 'POST' && parts[0] === 'games' && parts[2] === 'daily' && parts.length === 5) {
    need();
    const g = db.games[parts[1]];
    if (!g || !isMember(g, me)) fail(404, 'Game not found');
    syncGame(g);
    if (!g.settings.dailyEnabled) fail(400, 'Daily Cards are not enabled in this game');
    if (g.phase !== 'active') fail(400, 'This game is not currently active');

    const dateStr = parts[3];
    if (!validDate(dateStr)) fail(400, 'Invalid date');
    if (dateStr !== today()) fail(400, 'You can only update today\'s Daily Card');

    const card = g.dailyCards?.[dateStr]?.[me.id];
    if (!card) fail(404, 'No Daily Card found for today');

    const tileId = parts[4];
    if (!card.order.includes(tileId)) fail(400, 'That tile is not on your Daily Card');

    if (body.marked === false) {
      delete card.squares[tileId];
    } else if (body.marked === true) {
      const note = cleanStr(body.note, 220);
      card.squares[tileId] = { note, markedAt: Date.now() };
    } else {
      fail(400, 'Specify marked: true or false');
    }
    save();
    return send(res, 200, { game: gameView(g, me) });
  }
};
