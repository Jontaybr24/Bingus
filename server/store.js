// The data store: loads data.json into `db` (one object, shared by every module), migrates older files, and saves.
// Requiring this file does the start-up work, in order: load, migrate, drop expired sessions, first save, hourly copy.
'use strict';
const fs = require('fs');
const { DATA_DIR, DATA_FILE, DEFAULT_TILES } = require('./config');
const { dict, tokenKey, newId } = require('./util');
const { writeFileSafely } = require('./fsutil');
const { BACKUP_DIR, backupFiles, backup, loud } = require('./backup');

// ---------- storage ----------
function emptyData() {
  return {
    bingusVersion: 2,
    sessionsHashed: true,
    users: dict(),
    sessions: dict(),
    games: dict(),
    archives: [],
    friendRequests: [],
    invites: [],
    tiles: DEFAULT_TILES.map((text) => ({ id: newId(), text })),
  };
}
function load() {
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  if (!fs.existsSync(DATA_FILE)) {
    const newest = backupFiles()[0];
    if (newest) {
      loud([`${DATA_FILE} is missing, but ${BACKUP_DIR} has copies of it.`,
        `The newest is ${newest.name}. Nothing has been restored: the server is starting with no accounts and no games.`,
        `To restore it, stop the server and copy that file over ${DATA_FILE}.`]);
    }
    return emptyData();
  }
  try {
    const bytes = fs.readFileSync(DATA_FILE);
    const data = JSON.parse(bytes.toString('utf8'));
    backup('startup', bytes); // the file as it was found: nothing below has changed or saved it yet
    return data;
  } catch (e) {
    // Never replace an unreadable file with an empty one: keep a copy and stop, so nothing is overwritten.
    const copy = DATA_FILE + '.unreadable-' + Date.now();
    fs.copyFileSync(DATA_FILE, copy);
    console.error(`Could not read ${DATA_FILE} (${e.message}). A copy is at ${copy}. Fix or remove it, then restart.`);
    process.exit(1);
  }
}

let db = load();
db.friendRequests ||= [];
db.invites ||= [];
db.archives ||= [];
db.tiles ||= DEFAULT_TILES.map((text) => ({ id: newId(), text }));

// Migrate from legacy Bookworm data if needed:
// - Keeper role is removed (only Master resets passwords): migrate 'keeper' -> 'gamemaster'.
// - Replace untouched Bookworm default tiles with Bingus starter tiles.
if (!db.bingusVersion || db.bingusVersion < 2) {
  if (db.tiles.length && db.tiles.every((t) => /^A book |^A debut novel|^A mystery|^A fantasy|^A science fiction|^A memoir|^A graphic novel|^A retelling|^A historical|^A non-fiction|^A short story|^A banned|^A prize|^A cosy|^A horror|^A classic/i.test(t.text))) {
    db.tiles = DEFAULT_TILES.map((text) => ({ id: newId(), text }));
  }
  db.bingusVersion = 2;
}

db.users = dict(db.users);
db.games = dict(db.games);
for (const u of Object.values(db.users)) {
  u.friends ||= [];
  if (u.role === 'keeper') u.role = 'gamemaster';
}

// Drop incompatible legacy Bookworm games (ones without `phase` and `pool`) after backing up, or normalize v2 games
for (const [gid, g] of Object.entries(db.games)) {
  if (!g.pool || !g.settings) {
    delete db.games[gid];
    continue;
  }
  g.players = dict(g.players);
  g.votes = dict(g.votes);
  g.dailyCards = dict(g.dailyCards);
  for (const [day, cards] of Object.entries(g.dailyCards)) {
    g.dailyCards[day] = dict(cards);
    for (const c of Object.values(g.dailyCards[day])) c.squares = dict(c.squares);
  }
  if (g.weeklyCard) g.weeklyCard.squares = dict(g.weeklyCard.squares);
  g.reports ||= [];
  g.pastBingusIds ||= [];
  g.candidates ||= [];
}

if (!db.sessionsHashed) {
  db.sessions = Object.fromEntries(Object.entries(db.sessions || {}).map(([t, v]) => [tokenKey(t), v]));
  db.sessionsHashed = true;
}
db.sessions = dict(db.sessions);

function pruneSessions() {
  let n = 0;
  for (const [k, s] of Object.entries(db.sessions)) {
    if (!(s.expires > Date.now()) || !db.users[s.userId]) { delete db.sessions[k]; n++; }
  }
  return n;
}
pruneSessions();

const dumpData = () => JSON.stringify(db, null, 2);
function save() { writeFileSafely(DATA_FILE, dumpData()); }
save();

// Every hour, a copy of the data if anything has changed since the last one.
let snapped = dumpData();
setInterval(() => {
  const text = dumpData();
  if (text !== snapped && backup('', text)) snapped = text;
}, 3600e3).unref();

module.exports = { db, save, dumpData, pruneSessions };
