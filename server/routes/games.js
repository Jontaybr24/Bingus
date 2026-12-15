// API routes: listing, creating, joining, viewing, configuring, advancing, and deleting Bingus games.
'use strict';
const { fail } = require('../http');
const { limit } = require('../ratelimit');
const { db, save, dumpData } = require('../store');
const { backup } = require('../backup');
const { cleanStr, validDate, addDays, diffDays, dict, newId } = require('../util');
const {
  canView, isGameGM, gameSummary, gameView, addPlayer, newCode,
  startVoting, finalizeVote, ensureDailyCards, startNextWeek, archiveWeek, syncGame,
} = require('../game');

function parseMinutes(val, fallback) {
  if (val === undefined || val === null || val === '') return fallback;
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0 || n > 10080) fail(400, 'Timer must be between 0 and 10080 minutes (7 days)');
  return Math.round(n);
}

module.exports = async function games(ctx) {
  const { res, route, parts, body, me, need, send } = ctx;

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
    const spanDays = diffDays(body.start, body.end);
    if (spanDays > 31) fail(400, 'A round can be at most 31 days long');

    const continueGame = Boolean(body.continueGame);
    let nextStart = null;
    if (continueGame) {
      nextStart = body.nextStart ? String(body.nextStart) : addDays(body.start, 7);
      if (!validDate(nextStart)) fail(400, 'Pick a valid next week start date');
      if (nextStart <= body.end) fail(400, 'Next week\'s start date must be after the first week\'s end date');
    }

    const bingusSelection = body.bingusSelection === 'gm' ? 'gm' : 'random';
    const submissionMinutes = parseMinutes(body.submissionMinutes, 1440);
    const votingMinutes = parseMinutes(body.votingMinutes, 1440);
    const submissionsPerPlayer = body.submissionsPerPlayer === undefined
      ? 3
      : Math.max(0, Math.min(15, Math.round(Number(body.submissionsPerPlayer) || 0)));
    const dailyEnabled = body.dailyEnabled !== false;
    const dailySize = Number(body.dailySize) === 3 ? 3 : 5;
    const freeCenter = body.freeCenter !== false;
    const revealSquaresAtEnd = body.revealSquaresAtEnd !== false;
    const anonymousStampsDuringPlay = Boolean(body.anonymousStampsDuringPlay);
    const secretDailyTargets = body.secretDailyTargets !== false;
    const allowReports = body.allowReports !== false;

    // Build initial GM tile pool (unlimited GM tiles!)
    const seen = new Set();
    const pool = [];
    const chosenIds = Array.isArray(body.tileIds) ? body.tileIds : [];
    for (const tid of chosenIds) {
      const libTile = db.tiles.find((t) => t.id === tid);
      if (!libTile) continue;
      const key = libTile.text.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      pool.push({
        id: newId(),
        text: libTile.text,
        source: 'library',
        targetUserId: null,
        authorId: null,
        createdAt: Date.now(),
        removed: false,
      });
    }
    const customLines = Array.isArray(body.custom) ? body.custom : [];
    for (const raw of customLines) {
      const text = cleanStr(raw, 100);
      if (!text) continue;
      const key = text.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      pool.push({
        id: newId(),
        text,
        source: 'gm',
        targetUserId: null,
        authorId: me.id,
        createdAt: Date.now(),
        removed: false,
      });
    }

    const g = {
      id: newId(),
      code: newCode(),
      name,
      creatorId: me.id,
      createdAt: Date.now(),
      weekNumber: 1,
      start: body.start,
      end: body.end,
      spanDays,
      settings: {
        continueGame,
        nextStart,
        bingusSelection,
        submissionMinutes,
        submissionsPerPlayer,
        votingMinutes,
        dailyEnabled,
        dailySize,
        freeCenter,
        revealSquaresAtEnd,
        anonymousStampsDuringPlay,
        secretDailyTargets,
        allowReports,
      },
      players: dict(),
      pastBingusIds: [],
      phase: 'submissions',
      submissionEndsAt: submissionMinutes > 0 && submissionsPerPlayer > 0 ? Date.now() + submissionMinutes * 60e3 : null,
      votingEndsAt: null,
      pool,
      bingusId: null,
      candidates: [],
      votes: dict(),
      weeklyCard: null,
      dailyCards: dict(),
      reports: [],
      archivedWeek: false,
    };

    addPlayer(g, me.id);
    db.games[g.id] = g;
    save();
    return send(res, 200, { game: gameView(g, me) });
  }

  if (route === 'POST /games/join') {
    need();
    const code = cleanStr(body.code, 12).toUpperCase().replace(/[^A-Z0-9]/g, '');
    const g = Object.values(db.games).find((x) => x.code === code);
    if (!g) {
      limit('join|' + me.id, 20, 15 * 60e3, 'Too many wrong codes — please wait a few minutes');
      fail(404, 'No game has that code');
    }
    syncGame(g);
    if (g.phase === 'ended' && !g.settings.continueGame) fail(400, 'That game has already ended');
    addPlayer(g, me.id);
    save();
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
    if (g.creatorId !== me.id && me.role !== 'master') fail(403, 'Only the Game Master or Master can delete a game');
    backup('pre-delete', dumpData());
    delete db.games[g.id];
    db.invites = db.invites.filter((i) => i.gameId !== g.id);
    save();
    return send(res, 200, { ok: true });
  }

  // GM updates game settings in-flight (e.g. nextStart date, continueGame, revealSquaresAtEnd)
  if (route === 'POST /games/:id/settings') {
    need();
    const g = db.games[parts[1]];
    if (!g || !canView(g, me)) fail(404, 'Game not found');
    if (!isGameGM(g, me)) fail(403, 'Game Master only');
    if (body.continueGame !== undefined) g.settings.continueGame = Boolean(body.continueGame);
    if (body.nextStart !== undefined) {
      if (body.nextStart === null || body.nextStart === '') {
        g.settings.nextStart = g.settings.continueGame ? addDays(g.start, 7) : null;
      } else {
        if (!validDate(body.nextStart)) fail(400, 'Invalid next week start date');
        if (body.nextStart <= g.end) fail(400, 'Next week\'s start date must be after this week\'s end date');
        g.settings.nextStart = body.nextStart;
      }
    }
    if (body.revealSquaresAtEnd !== undefined) g.settings.revealSquaresAtEnd = Boolean(body.revealSquaresAtEnd);
    if (body.anonymousStampsDuringPlay !== undefined) g.settings.anonymousStampsDuringPlay = Boolean(body.anonymousStampsDuringPlay);
    if (body.secretDailyTargets !== undefined) g.settings.secretDailyTargets = Boolean(body.secretDailyTargets);
    if (body.dailyEnabled !== undefined) g.settings.dailyEnabled = Boolean(body.dailyEnabled);
    if (body.allowReports !== undefined) g.settings.allowReports = Boolean(body.allowReports);
    if (body.submissionsPerPlayer !== undefined) {
      g.settings.submissionsPerPlayer = Math.max(0, Math.min(15, Math.round(Number(body.submissionsPerPlayer) || 0)));
    }
    save();
    return send(res, 200, { game: gameView(g, me) });
  }

  // GM sets who is The Bingus (before voting starts)
  if (route === 'POST /games/:id/bingus') {
    need();
    const g = db.games[parts[1]];
    if (!g || !canView(g, me)) fail(404, 'Game not found');
    if (!isGameGM(g, me)) fail(403, 'Game Master only');
    if (g.phase !== 'submissions') fail(400, 'You can only pick The Bingus before voting begins');
    const targetId = cleanStr(body.userId, 40);
    if (!targetId) {
      g.bingusId = null;
    } else {
      if (!g.players[targetId]) fail(400, 'That player is not in this game');
      g.bingusId = targetId;
    }
    save();
    return send(res, 200, { game: gameView(g, me) });
  }

  // GM phase actions: start_voting, finalize_vote, start_now, end_week, next_week, extend_timer
  if (route === 'POST /games/:id/phase') {
    need();
    const g = db.games[parts[1]];
    if (!g || !canView(g, me)) fail(404, 'Game not found');
    if (!isGameGM(g, me)) fail(403, 'Game Master only');
    const action = cleanStr(body.action, 32);

    if (action === 'start_voting') {
      if (g.phase !== 'submissions') fail(400, 'Game is not in the submissions phase');
      if (Object.keys(g.players).length < 2) fail(400, 'Need at least 2 players before picking The Bingus and voting');
      const pick = body.bingusId ? cleanStr(body.bingusId, 40) : null;
      if (pick && !g.players[pick]) fail(400, 'Selected Bingus is not in this game');
      if (g.settings.bingusSelection === 'gm' && !pick && !g.bingusId) {
        fail(400, 'Choose who is The Bingus first');
      }
      startVoting(g, pick);
    } else if (action === 'finalize_vote') {
      if (g.phase !== 'voting') fail(400, 'Game is not in the voting phase');
      finalizeVote(g);
    } else if (action === 'start_now') {
      if (g.phase !== 'ready') fail(400, 'Game is not waiting to start');
      const { today } = require('../util');
      const t = today();
      if (t < g.start) {
        g.start = t;
        g.end = addDays(t, g.spanDays);
        if (g.settings.continueGame) g.settings.nextStart = addDays(t, 7);
      }
      g.phase = 'active';
      ensureDailyCards(g, t);
    } else if (action === 'end_week') {
      if (g.phase === 'ended') fail(400, 'This week has already ended');
      g.phase = 'ended';
      archiveWeek(g);
    } else if (action === 'next_week') {
      let startDate = body.start ? cleanStr(body.start, 12) : (g.settings.nextStart || addDays(g.start, 7));
      if (!validDate(startDate)) fail(400, 'Pick a valid start date for the next week');
      if (body.end) {
        const endDate = cleanStr(body.end, 12);
        if (!validDate(endDate) || endDate < startDate) fail(400, 'Pick a valid end date on or after the start date');
        g.spanDays = diffDays(startDate, endDate);
      }
      if (g.phase !== 'ended') { g.phase = 'ended'; archiveWeek(g); }
      startNextWeek(g, startDate);
    } else if (action === 'extend_timer') {
      const addMins = Math.max(5, Math.min(1440, Math.round(Number(body.minutes) || 60)));
      const base = Date.now();
      if (g.phase === 'submissions') g.submissionEndsAt = Math.max(g.submissionEndsAt || base, base) + addMins * 60e3;
      else if (g.phase === 'voting') g.votingEndsAt = Math.max(g.votingEndsAt || base, base) + addMins * 60e3;
      else fail(400, 'No active timer in this phase');
    } else {
      fail(400, 'Unknown phase action');
    }

    save();
    return send(res, 200, { game: gameView(g, me) });
  }
};
