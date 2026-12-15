// Bingus game rules, weekly/daily card generation, phase lifecycle, anonymous reporting, and sanitized views.
'use strict';
const crypto = require('crypto');
const { db, save } = require('./store');
const { dict, shuffle, today, addDays, diffDays, newId } = require('./util');

const CARD_5X5_TILES = 24;

function linesForSize(size) {
  const lines = [];
  for (let r = 0; r < size; r++) {
    const row = [];
    for (let c = 0; c < size; c++) row.push(r * size + c);
    lines.push(row);
  }
  for (let c = 0; c < size; c++) {
    const col = [];
    for (let r = 0; r < size; r++) col.push(r * size + c);
    lines.push(col);
  }
  const d1 = [], d2 = [];
  for (let i = 0; i < size; i++) {
    d1.push(i * size + i);
    d2.push(i * size + (size - 1 - i));
  }
  lines.push(d1, d2);
  return lines;
}

const LINES_5 = linesForSize(5);
const LINES_3 = linesForSize(3);

function countBingos(order, squares, size = 5) {
  if (!order || !order.length) return 0;
  const lines = size === 3 ? LINES_3 : LINES_5;
  const hit = (pos) => order[pos] === null || Boolean(squares && squares[order[pos]]);
  return lines.filter((line) => line.every(hit)).length;
}

function publicUser(u) {
  return u && {
    id: u.id,
    username: u.username,
    role: u.role,
    isGM: u.role === 'gamemaster' || u.role === 'master',
    isMaster: u.role === 'master',
  };
}

function isMember(g, u) { return !!g.players[u.id]; }
function canView(g, u) { return isMember(g, u) || u.role === 'master'; }
function isGameGM(g, u) { return g.creatorId === u.id || u.role === 'gamemaster' || u.role === 'master'; }
const nameOf = (id) => ({ id, username: db.users[id]?.username || '(removed)' });
const usernameOf = (id) => db.users[id]?.username || '(removed)';

function newCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do {
    code = Array.from(crypto.randomBytes(6), (b) => alphabet[b % alphabet.length]).join('');
  } while (Object.values(db.games).some((g) => g.code === code));
  return code;
}

function addPlayer(g, uid) {
  if (g.players[uid]) return false;
  g.players[uid] = { joinedAt: Date.now() };
  if (g.phase === 'active') ensureDailyCards(g, today());
  return true;
}

// Ensures the game pool has at least `needed` usable tiles for `targetUserId` (pulling from db.tiles as fallback).
function ensurePoolHasEnough(g, targetUserId, needed) {
  const usable = () => g.pool.filter((t) => !t.removed && (t.targetUserId === null || t.targetUserId === targetUserId));
  let list = usable();
  if (list.length >= needed) return list;

  const existingTexts = new Set(g.pool.map((t) => t.text.toLowerCase()));
  const fallback = shuffle(db.tiles.filter((t) => !existingTexts.has(t.text.toLowerCase())));
  while (list.length < needed && fallback.length) {
    const pick = fallback.pop();
    const item = {
      id: newId(),
      text: pick.text,
      source: 'library',
      targetUserId: null,
      authorId: null,
      createdAt: Date.now(),
      removed: false,
    };
    g.pool.push(item);
    existingTexts.add(item.text.toLowerCase());
    list.push(item);
  }
  return list;
}

function buildOrder(tileIds, size, freeCenter) {
  const total = size * size;
  const need = freeCenter ? total - 1 : total;
  const picked = tileIds.slice(0, need);
  while (picked.length < need) picked.push(null); // graceful fallback if tiny custom library
  const order = shuffle(picked);
  if (freeCenter) order.splice(Math.floor(total / 2), 0, null);
  return order;
}

// Pick 1 player as The Bingus (preferring players who haven't been Bingus recently)
function pickRandomBingus(g) {
  const uids = Object.keys(g.players);
  if (!uids.length) return null;
  const past = new Set(g.pastBingusIds || []);
  const fresh = uids.filter((id) => !past.has(id));
  const pool = fresh.length ? fresh : uids;
  return pool[crypto.randomInt(pool.length)];
}

// Build 3 distinct candidate Weekly Cards (5x5, Gold Star free center if enabled) for g.bingusId
function generateCandidates(g) {
  const size = 5;
  const freeCenter = g.settings.freeCenter !== false;
  const need = freeCenter ? CARD_5X5_TILES : 25;
  ensurePoolHasEnough(g, g.bingusId, need);

  const targetTiles = g.pool.filter((t) => !t.removed && t.targetUserId === g.bingusId);
  const generalTiles = g.pool.filter((t) => !t.removed && t.targetUserId === null);

  const labels = ['Card A', 'Card B', 'Card C'];
  const candidates = [];
  const usedSignatures = new Set();

  for (let i = 0; i < 3; i++) {
    let order;
    for (let attempt = 0; attempt < 8; attempt++) {
      // Sample prioritizing target-specific tiles while mixing across the 3 cards when pool > need
      const tShuf = shuffle(targetTiles);
      const gShuf = shuffle(generalTiles);
      let chosen;
      if (tShuf.length >= need) {
        chosen = tShuf.slice(0, need);
      } else {
        // Keep all target tiles (or rotate a rich subset if target + general > need)
        chosen = [...tShuf, ...gShuf.slice(0, need - tShuf.length)];
      }
      order = buildOrder(chosen.map((t) => t.id), size, freeCenter);
      const sig = order.join(',');
      if (!usedSignatures.has(sig)) { usedSignatures.add(sig); break; }
    }
    candidates.push({ id: i, label: labels[i], order });
  }
  g.candidates = candidates;
}

function startVoting(g, chosenBingusId = null) {
  const uids = Object.keys(g.players);
  if (uids.length < 2) return false;
  if (chosenBingusId && g.players[chosenBingusId]) {
    g.bingusId = chosenBingusId;
  } else if (!g.bingusId || !g.players[g.bingusId]) {
    g.bingusId = pickRandomBingus(g);
  }
  generateCandidates(g);
  g.votes = dict();
  g.phase = 'voting';
  g.submissionEndsAt = null;
  const vMins = Number(g.settings.votingMinutes) || 0;
  g.votingEndsAt = vMins > 0 ? Date.now() + vMins * 60e3 : null;
  return true;
}

function finalizeVote(g) {
  if (!g.candidates || !g.candidates.length) return false;
  const counts = [0, 0, 0];
  for (const [uid, choice] of Object.entries(g.votes || {})) {
    if (uid === g.bingusId || !g.players[uid]) continue;
    if (choice === 0 || choice === 1 || choice === 2) counts[choice]++;
  }
  const maxVotes = Math.max(...counts);
  const winners = [0, 1, 2].filter((idx) => counts[idx] === maxVotes);
  const winIdx = winners[crypto.randomInt(winners.length)];
  const winner = g.candidates[winIdx];

  g.weeklyCard = {
    winningCandidate: winIdx,
    order: winner.order.slice(),
    squares: dict(),
  };
  g.votingEndsAt = null;
  const t = today();
  if (t > g.end) g.phase = 'ended';
  else if (t >= g.start) g.phase = 'active';
  else g.phase = 'ready';

  if (g.phase === 'active') ensureDailyCards(g, t);
  return true;
}

// Create a derangement assigning each player a different player as their daily target (avoiding yesterday's target when possible)
function assignDailyTargets(uids, yesterdayCards) {
  const n = uids.length;
  if (n < 2) return dict();
  let best = null;
  let bestRepeats = Infinity;
  for (let attempt = 0; attempt < 25; attempt++) {
    const targets = shuffle(uids);
    // Fix any self-assignments
    for (let i = 0; i < n; i++) {
      if (targets[i] === uids[i]) {
        const swapWith = (i + 1) % n;
        [targets[i], targets[swapWith]] = [targets[swapWith], targets[i]];
      }
    }
    let ok = true, repeats = 0;
    for (let i = 0; i < n; i++) {
      if (targets[i] === uids[i]) { ok = false; break; }
      if (yesterdayCards && yesterdayCards[uids[i]]?.targetUserId === targets[i]) repeats++;
    }
    if (ok && repeats < bestRepeats) {
      best = targets;
      bestRepeats = repeats;
      if (repeats === 0) break;
    }
  }
  const map = dict();
  if (!best) {
    // Guaranteed cyclic shift derangement
    for (let i = 0; i < n; i++) map[uids[i]] = uids[(i + 1) % n];
  } else {
    for (let i = 0; i < n; i++) map[uids[i]] = best[i];
  }
  return map;
}

function createSingleDailyCard(g, targetUserId) {
  const size = g.settings.dailySize === 3 ? 3 : 5;
  const freeCenter = g.settings.freeCenter !== false;
  const need = freeCenter ? size * size - 1 : size * size;
  ensurePoolHasEnough(g, targetUserId, need);

  const targetTiles = shuffle(g.pool.filter((t) => !t.removed && t.targetUserId === targetUserId));
  const generalTiles = shuffle(g.pool.filter((t) => !t.removed && t.targetUserId === null));
  const chosen = [...targetTiles.slice(0, need)];
  if (chosen.length < need) chosen.push(...generalTiles.slice(0, need - chosen.length));
  return {
    targetUserId,
    size,
    order: buildOrder(chosen.map((t) => t.id), size, freeCenter),
    squares: dict(),
  };
}

function ensureDailyCards(g, dateStr) {
  if (!g.settings.dailyEnabled) return false;
  if (g.phase !== 'active') return false;
  if (dateStr < g.start || dateStr > g.end) return false;
  const uids = Object.keys(g.players);
  if (uids.length < 2) return false;

  let changed = false;
  if (!g.dailyCards[dateStr]) {
    const prevDay = addDays(dateStr, -1);
    const targetMap = assignDailyTargets(uids, g.dailyCards[prevDay]);
    g.dailyCards[dateStr] = dict();
    for (const uid of uids) {
      g.dailyCards[dateStr][uid] = createSingleDailyCard(g, targetMap[uid]);
    }
    changed = true;
  } else {
    // If a new player joined today, give them a card for a random other player
    for (const uid of uids) {
      if (!g.dailyCards[dateStr][uid]) {
        const others = uids.filter((id) => id !== uid);
        const target = others[crypto.randomInt(others.length)];
        g.dailyCards[dateStr][uid] = createSingleDailyCard(g, target);
        changed = true;
      }
    }
  }
  return changed;
}

// Snapshot a finished week into db.archives so Past Games / Archive always has full history
function archiveWeek(g) {
  if (g.archivedWeek) return false;
  const revealAuthors = !!g.settings.revealSquaresAtEnd;
  const tilesById = dict();
  for (const t of g.pool) {
    tilesById[t.id] = {
      id: t.id,
      text: t.text,
      source: t.source,
      targetUserId: t.targetUserId,
      removed: !!t.removed,
      authorName: revealAuthors
        ? (t.source === 'library' ? 'Shared Pool' : t.authorId ? usernameOf(t.authorId) : 'Game Master')
        : null,
    };
  }
  const weekly = g.weeklyCard ? {
    order: g.weeklyCard.order.slice(),
    bingos: countBingos(g.weeklyCard.order, g.weeklyCard.squares, 5),
    markedCount: Object.keys(g.weeklyCard.squares).length,
    squares: Object.fromEntries(Object.entries(g.weeklyCard.squares).map(([tid, sq]) => [tid, {
      note: sq.note || '',
      markedAt: sq.markedAt,
      markedByName: (!g.settings.anonymousStampsDuringPlay || revealAuthors) ? usernameOf(sq.markedBy) : null,
    }])),
  } : null;

  const dailySummary = Object.entries(g.dailyCards || {}).sort((a, b) => a[0].localeCompare(b[0])).map(([date, byUser]) => ({
    date,
    cards: Object.entries(byUser).map(([ownerId, card]) => ({
      ownerId,
      ownerName: usernameOf(ownerId),
      targetId: card.targetUserId,
      targetName: usernameOf(card.targetUserId),
      size: card.size || 5,
      order: card.order.slice(),
      squares: card.squares,
      bingos: countBingos(card.order, card.squares, card.size || 5),
      markedCount: Object.keys(card.squares || {}).length,
    })),
  }));

  const players = Object.keys(g.players).map((uid) => {
    let dailyBingos = 0, dailyMarked = 0;
    for (const dayCards of Object.values(g.dailyCards || {})) {
      const c = dayCards[uid];
      if (!c) continue;
      dailyBingos += countBingos(c.order, c.squares, c.size || 5);
      dailyMarked += Object.keys(c.squares || {}).length;
    }
    return { id: uid, username: usernameOf(uid), dailyBingos, dailyMarked };
  });

  db.archives.unshift({
    id: newId(),
    gameId: g.id,
    name: g.name,
    weekNumber: g.weekNumber || 1,
    start: g.start,
    end: g.end,
    creatorId: g.creatorId,
    creator: usernameOf(g.creatorId),
    bingusId: g.bingusId,
    bingusName: g.bingusId ? usernameOf(g.bingusId) : null,
    revealSquaresAtEnd: revealAuthors,
    playerIds: Object.keys(g.players),
    players,
    tilesById,
    weeklyCard: weekly,
    dailyDays: dailySummary,
    archivedAt: Date.now(),
  });
  g.archivedWeek = true;
  return true;
}

// Start the next week in a continuing game (keeping players, GM general tiles, and settings)
function startNextWeek(g, customStart = null) {
  if (g.phase === 'ended' && !g.archivedWeek) archiveWeek(g);
  if (g.bingusId) {
    g.pastBingusIds ||= [];
    g.pastBingusIds.push(g.bingusId);
    // Once everyone has been Bingus, reset rotation history
    if (g.pastBingusIds.length >= Object.keys(g.players).length) g.pastBingusIds = [g.bingusId];
  }
  const newStart = customStart || g.settings.nextStart || addDays(g.start, 7);
  const span = Number.isInteger(g.spanDays) ? g.spanDays : Math.max(0, diffDays(g.start, g.end));
  g.weekNumber = (g.weekNumber || 1) + 1;
  g.start = newStart;
  g.end = addDays(newStart, span);
  g.settings.nextStart = g.settings.continueGame ? addDays(newStart, 7) : null;

  // Keep GM/library non-removed general tiles; clear previous week's player-specific submissions so each week is fresh!
  g.pool = g.pool.filter((t) => !t.removed && t.source !== 'player');
  g.bingusId = null;
  g.candidates = [];
  g.votes = dict();
  g.weeklyCard = null;
  g.dailyCards = dict();
  g.reports = [];
  g.archivedWeek = false;

  if (g.settings.submissionsPerPlayer > 0) {
    g.phase = 'submissions';
    const sMins = Number(g.settings.submissionMinutes) || 0;
    g.submissionEndsAt = sMins > 0 ? Date.now() + sMins * 60e3 : null;
  } else if (Object.keys(g.players).length >= 2 && g.settings.bingusSelection === 'random') {
    startVoting(g);
  } else {
    g.phase = 'submissions';
    g.submissionEndsAt = null;
  }
  return true;
}

// Replace a removed tile cleanly on any card where it appears so no board is ever broken
function findReplacementTileId(g, targetUserId, currentOrder) {
  const onBoard = new Set(currentOrder.filter(Boolean));
  const preferred = shuffle(g.pool.filter((t) => !t.removed && !onBoard.has(t.id) && t.targetUserId === targetUserId));
  if (preferred.length) return preferred[0].id;
  const general = shuffle(g.pool.filter((t) => !t.removed && !onBoard.has(t.id) && t.targetUserId === null));
  if (general.length) return general[0].id;

  // Draw one fresh tile from global library
  const existingTexts = new Set(g.pool.map((t) => t.text.toLowerCase()));
  const freshLib = shuffle(db.tiles.filter((t) => !existingTexts.has(t.text.toLowerCase())));
  if (freshLib.length) {
    const item = {
      id: newId(),
      text: freshLib[0].text,
      source: 'library',
      targetUserId: null,
      authorId: null,
      createdAt: Date.now(),
      removed: false,
    };
    g.pool.push(item);
    return item.id;
  }
  return null; // becomes a bonus Gold Star Free Space
}

function removeTileFromGame(g, tileId) {
  const tile = g.pool.find((t) => t.id === tileId);
  if (!tile) return false;
  tile.removed = true;

  for (const r of g.reports || []) {
    if (r.tileId === tileId && r.status === 'open') r.status = 'removed';
  }

  // Replace in candidate cards
  for (const cand of g.candidates || []) {
    for (let i = 0; i < cand.order.length; i++) {
      if (cand.order[i] === tileId) cand.order[i] = findReplacementTileId(g, g.bingusId, cand.order);
    }
  }

  // Replace in weekly card
  if (g.weeklyCard) {
    delete g.weeklyCard.squares[tileId];
    for (let i = 0; i < g.weeklyCard.order.length; i++) {
      if (g.weeklyCard.order[i] === tileId) {
        g.weeklyCard.order[i] = findReplacementTileId(g, g.bingusId, g.weeklyCard.order);
      }
    }
  }

  // Replace in daily cards
  for (const byUser of Object.values(g.dailyCards || {})) {
    for (const card of Object.values(byUser)) {
      if (card.order.includes(tileId)) {
        delete card.squares[tileId];
        for (let i = 0; i < card.order.length; i++) {
          if (card.order[i] === tileId) {
            card.order[i] = findReplacementTileId(g, card.targetUserId, card.order);
          }
        }
      }
    }
  }
  return true;
}

// Synchronize phase timers, date transitions, daily cards, archiving, and weekly auto-continuation.
function syncGame(g) {
  let changed = false;
  const now = Date.now();
  const t = today();
  const uids = Object.keys(g.players);

  // 1. Submissions timer expired
  if (g.phase === 'submissions' && g.submissionEndsAt && now >= g.submissionEndsAt) {
    if (uids.length >= 2 && (g.settings.bingusSelection === 'random' || (g.bingusId && g.players[g.bingusId]))) {
      if (startVoting(g)) changed = true;
    }
  }

  // 2. Voting timer expired or all eligible voters voted
  if (g.phase === 'voting') {
    const voters = uids.filter((id) => id !== g.bingusId);
    const allVoted = voters.length > 0 && voters.every((id) => g.votes[id] !== undefined);
    const timedOut = g.votingEndsAt && now >= g.votingEndsAt;
    if (allVoted || timedOut) {
      if (finalizeVote(g)) changed = true;
    }
  }

  // 3. Ready -> Active on start date (or Ended if past end)
  if (g.phase === 'ready') {
    if (t > g.end) { g.phase = 'ended'; changed = true; }
    else if (t >= g.start) { g.phase = 'active'; changed = true; }
  }

  // 4. Active -> Ended after end date
  if (g.phase === 'active' && t > g.end) {
    g.phase = 'ended';
    changed = true;
  }

  // 5. Ensure today's daily cards exist while active
  if (g.phase === 'active') {
    if (ensureDailyCards(g, t)) changed = true;
  }

  // 6. Ended: archive finished week, and auto-roll into next week if continueGame & date reached
  if (g.phase === 'ended') {
    if (!g.archivedWeek) {
      if (archiveWeek(g)) changed = true;
    }
    if (g.settings.continueGame && g.settings.nextStart && t >= g.settings.nextStart) {
      if (startNextWeek(g, g.settings.nextStart)) changed = true;
    }
  }

  return changed;
}

function playerDailyStats(g, uid) {
  let bingos = 0, marked = 0, daysPlayed = 0;
  for (const byUser of Object.values(g.dailyCards || {})) {
    const c = byUser[uid];
    if (!c) continue;
    daysPlayed++;
    bingos += countBingos(c.order, c.squares, c.size || 5);
    marked += Object.keys(c.squares || {}).length;
  }
  return { bingos, marked, daysPlayed };
}

function gameSummary(g, u) {
  if (syncGame(g)) save();
  const weeklyBingos = g.weeklyCard ? countBingos(g.weeklyCard.order, g.weeklyCard.squares, 5) : 0;
  const myDaily = g.players[u.id] ? playerDailyStats(g, u.id) : null;
  const openReports = isGameGM(g, u) ? (g.reports || []).filter((r) => r.status === 'open').length : 0;
  return {
    id: g.id,
    name: g.name,
    weekNumber: g.weekNumber || 1,
    start: g.start,
    end: g.end,
    phase: g.phase,
    continueGame: !!g.settings.continueGame,
    nextStart: g.settings.nextStart || null,
    bingusId: g.bingusId,
    bingusName: g.bingusId ? usernameOf(g.bingusId) : null,
    playerCount: Object.keys(g.players).length,
    isMember: isMember(g, u),
    weeklyBingos,
    myDailyBingos: myDaily ? myDaily.bingos : null,
    openReports,
  };
}

function gameView(g, u) {
  if (syncGame(g)) save();
  const gm = isGameGM(g, u);
  const member = isMember(g, u);
  const isBingus = g.bingusId === u.id;
  const t = today();

  const revealAuthors = g.phase === 'ended' && !!g.settings.revealSquaresAtEnd;
  const revealStampers = !g.settings.anonymousStampsDuringPlay || revealAuthors;

  // Build sanitized tile dictionary (NEVER leak other players' submissions about `u` before reveal!)
  const tilesById = dict();
  for (const tile of g.pool) {
    // During submissions, hide tiles targeted at `u` unless `u` is GM viewing pool stats? No — keep `u` surprised too!
    const isMySubmission = tile.authorId === u.id;
    let authorName = null;
    if (revealAuthors) {
      authorName = tile.source === 'library' ? 'Shared Pool' : tile.authorId ? usernameOf(tile.authorId) : 'Game Master';
    } else if (isMySubmission && g.phase === 'submissions') {
      authorName = u.username;
    }
    tilesById[tile.id] = {
      id: tile.id,
      text: tile.text,
      source: tile.source,
      targetUserId: tile.targetUserId,
      removed: !!tile.removed,
      isMine: isMySubmission,
      authorName,
    };
  }

  // Submissions info for `u` (during submissions phase)
  const mySubmissionsByTarget = dict();
  let totalPlayerSubmissions = 0;
  let gmTileCount = 0;
  for (const tile of g.pool) {
    if (tile.removed) continue;
    if (tile.source === 'player') {
      totalPlayerSubmissions++;
      if (tile.authorId === u.id && tile.targetUserId) {
        (mySubmissionsByTarget[tile.targetUserId] ||= []).push({ id: tile.id, text: tile.text });
      }
    } else {
      gmTileCount++;
    }
  }

  // Players list
  const players = Object.entries(g.players).map(([uid, p]) => {
    const ds = playerDailyStats(g, uid);
    const submittedCount = g.pool.filter((tile) => !tile.removed && tile.source === 'player' && tile.authorId === uid).length;
    return {
      id: uid,
      username: usernameOf(uid),
      isBingus: uid === g.bingusId,
      isGameGM: uid === g.creatorId,
      joinedAt: p.joinedAt,
      dailyBingos: ds.bingos,
      dailyMarked: ds.marked,
      submittedCount,
      hasVoted: g.votes && g.votes[uid] !== undefined,
    };
  });

  // Voting tallies
  const voteCounts = [0, 0, 0];
  for (const [uid, choice] of Object.entries(g.votes || {})) {
    if (uid !== g.bingusId && g.players[uid] && (choice === 0 || choice === 1 || choice === 2)) voteCounts[choice]++;
  }

  // Weekly card sanitized
  const weeklyCard = g.weeklyCard ? {
    winningCandidate: g.weeklyCard.winningCandidate,
    order: g.weeklyCard.order,
    bingos: countBingos(g.weeklyCard.order, g.weeklyCard.squares, 5),
    markedCount: Object.keys(g.weeklyCard.squares).length,
    squares: Object.fromEntries(Object.entries(g.weeklyCard.squares).map(([tid, sq]) => [tid, {
      note: sq.note || '',
      markedAt: sq.markedAt,
      isMine: sq.markedBy === u.id,
      markedByName: revealStampers ? usernameOf(sq.markedBy) : null,
    }])),
  } : null;

  // Daily cards sanitized
  const dailyDays = Object.keys(g.dailyCards || {}).sort();
  const dailyCardsView = dict();
  for (const day of dailyDays) {
    const byUser = g.dailyCards[day];
    const isPastDay = day < t || g.phase === 'ended';
    const canSeeOthers = isPastDay || !g.settings.secretDailyTargets;
    const dayObj = { myCard: null, otherCards: [] };

    for (const [ownerId, card] of Object.entries(byUser)) {
      const formatted = {
        ownerId,
        ownerName: usernameOf(ownerId),
        targetUserId: card.targetUserId,
        targetName: usernameOf(card.targetUserId),
        size: card.size || 5,
        order: card.order,
        squares: card.squares,
        bingos: countBingos(card.order, card.squares, card.size || 5),
        markedCount: Object.keys(card.squares || {}).length,
        editable: ownerId === u.id && g.phase === 'active' && day === t,
      };
      if (ownerId === u.id) dayObj.myCard = formatted;
      else if (canSeeOthers) dayObj.otherCards.push(formatted);
    }
    dailyCardsView[day] = dayObj;
  }

  // GM-only pool list (excluding tiles targeted at the GM themselves if GM is playing and not ended, or showing cleanly)
  const gmPool = gm ? g.pool.filter((tile) => !tile.removed).map((tile) => ({
    id: tile.id,
    text: tile.text,
    source: tile.source,
    targetUserId: tile.targetUserId,
    targetName: tile.targetUserId ? usernameOf(tile.targetUserId) : 'General (Anyone)',
  })) : undefined;

  // Anonymous reports (GM only, NEVER includes reporterHash!)
  const reports = gm ? (g.reports || []).map((r) => ({
    id: r.id,
    tileId: r.tileId,
    tileText: r.tileText,
    context: r.context,
    reason: r.reason,
    createdAt: r.createdAt,
    status: r.status,
  })).sort((a, b) => b.createdAt - a.createdAt) : undefined;

  // For revealed-squares summary at end of week
  const revealedTiles = revealAuthors ? g.pool.filter((tile) => !tile.removed && tile.source === 'player').map((tile) => ({
    id: tile.id,
    text: tile.text,
    targetName: tile.targetUserId ? usernameOf(tile.targetUserId) : 'General',
    authorName: tile.authorId ? usernameOf(tile.authorId) : 'Game Master',
  })) : [];

  return {
    id: g.id,
    code: canView(g, u) ? g.code : undefined,
    name: g.name,
    weekNumber: g.weekNumber || 1,
    start: g.start,
    end: g.end,
    today: t,
    spanDays: g.spanDays,
    creatorId: g.creatorId,
    creator: usernameOf(g.creatorId),
    phase: g.phase,
    settings: g.settings,
    submissionEndsAt: g.submissionEndsAt,
    votingEndsAt: g.votingEndsAt,
    submissionExpired: g.phase === 'submissions' && Boolean(g.submissionEndsAt && Date.now() >= g.submissionEndsAt),
    bingusId: g.bingusId,
    bingusName: g.bingusId ? usernameOf(g.bingusId) : null,
    isMember: member,
    isGameGM: gm,
    isBingus,
    players,
    tilesById,
    mySubmissionsByTarget,
    totalPlayerSubmissions,
    gmTileCount,
    candidates: g.phase === 'voting' ? g.candidates : [],
    voteCounts,
    myVote: g.votes ? (g.votes[u.id] ?? null) : null,
    weeklyCard,
    dailyDays,
    dailyCards: dailyCardsView,
    reports,
    openReportCount: gm ? (g.reports || []).filter((r) => r.status === 'open').length : 0,
    gmPool,
    revealAuthors,
    revealStampers,
    revealedTiles,
  };
}

// Background sync every 30s so timers & week rollovers fire promptly even without traffic
setInterval(() => {
  let dirty = false;
  for (const g of Object.values(db.games)) {
    if (syncGame(g)) dirty = true;
  }
  if (dirty) save();
}, 30e3).unref();

module.exports = {
  CARD_5X5_TILES, LINES_5, LINES_3, countBingos, publicUser, isMember, canView, isGameGM,
  nameOf, usernameOf, newCode, addPlayer, startVoting, finalizeVote, ensureDailyCards,
  archiveWeek, startNextWeek, removeTileFromGame, syncGame, gameSummary, gameView,
};
