// Game rules and the shapes games are sent out in: status, shelves (bingos), who may see what, and joining.
'use strict';
const crypto = require('crypto');
const { db } = require('./store');
const { dict, shuffle, today } = require('./util');

function gameStatus(g) {
  const t = today();
  if (t < g.start) return 'upcoming';
  if (t > g.end) return 'ended';
  return 'active';
}
const LINES = (() => {
  const lines = [];
  for (let r = 0; r < 5; r++) lines.push([0, 1, 2, 3, 4].map((c) => r * 5 + c));
  for (let c = 0; c < 5; c++) lines.push([0, 1, 2, 3, 4].map((r) => r * 5 + c));
  lines.push([0, 6, 12, 18, 24], [4, 8, 12, 16, 20]);
  return lines;
})();
// A player's board position p shows tile order[p]; null is the free center space, which always counts as read.
// A shelf (bingo) is any full row, column or diagonal of read books.
function shelves(player) {
  const read = (p) => player.order[p] === null || player.squares[player.order[p]]?.status === 'read';
  return LINES.filter((line) => line.every(read)).length;
}

function publicUser(u) {
  return u && { id: u.id, username: u.username, role: u.role, isGM: u.role !== 'player',
    isKeeper: u.role === 'keeper' || u.role === 'master', isMaster: u.role === 'master' };
}
function isMember(g, u) { return !!g.players[u.id]; }
function canView(g, u) { return isMember(g, u) || u.role === 'master'; }
// A reader's id and name for lists (friends, invitations); '(removed)' when the account is gone.
const nameOf = (id) => ({ id, username: db.users[id]?.username || '(removed)' });

function playerViews(g) {
  return Object.entries(g.players).map(([uid, p]) => ({
    id: uid,
    username: db.users[uid]?.username || '(removed)',
    order: p.order,
    squares: p.squares,
    shelves: shelves(p),
    read: Object.values(p.squares).filter((s) => s.status === 'read').length,
    planned: Object.values(p.squares).filter((s) => s.status === 'planned').length,
  }));
}
function gameView(g, u) {
  const players = playerViews(g);
  return {
    id: g.id, name: g.name, start: g.start, end: g.end, status: gameStatus(g),
    creatorId: g.creatorId, creator: db.users[g.creatorId]?.username || '(removed)',
    tiles: g.tiles, players, isMember: isMember(g, u),
    // The join code is only ever sent from inside a game, to its members (and the master).
    code: canView(g, u) ? g.code : undefined,
  };
}
function gameSummary(g, u) {
  return {
    id: g.id, name: g.name, start: g.start, end: g.end, status: gameStatus(g),
    playerCount: Object.keys(g.players).length, isMember: isMember(g, u),
    myShelves: g.players[u.id] ? shelves(g.players[u.id]) : null,
  };
}
// Cards are shuffled per player. Games with a free center have 24 tiles and keep position 12 (the middle) free;
// games made before v0.0.0.4 have 25 tiles and no free space.
const CARD_TILES = 24;
function addPlayer(g, uid) {
  if (g.players[uid]) return;
  const order = shuffle([...Array(g.tiles.length).keys()]);
  if (g.freeCenter) order.splice(12, 0, null);
  g.players[uid] = { order, squares: dict(), joinedAt: Date.now() };
}
function newCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do {
    code = Array.from(crypto.randomBytes(6), (b) => alphabet[b % alphabet.length]).join('');
  } while (Object.values(db.games).some((g) => g.code === code));
  return code;
}

module.exports = { gameStatus, LINES, shelves, publicUser, isMember, canView, nameOf, playerViews, gameView, gameSummary, CARD_TILES, addPlayer, newCode };
