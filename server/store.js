// The data store: loads data.json into `db` (one object, shared by every module), brings older files up to date, and saves.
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
    sessionsHashed: true,
    users: dict(), sessions: dict(), games: dict(),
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
// Fields added after v0.0.0.1 (friends and invites), filled in for data files made before them.
db.friendRequests ||= [];   // [{ from, to, at }] — pending; accepting moves both into each other's friends
db.invites ||= [];          // [{ gameId, from, to, at }] — pending game invitations
for (const u of Object.values(db.users)) u.friends ||= [];
// Maps keyed by ids get no prototype, so a lookup like db.users['__proto__'] is just undefined.
db.users = dict(db.users); db.games = dict(db.games);
for (const g of Object.values(db.games)) { g.players = dict(g.players); for (const p of Object.values(g.players)) p.squares = dict(p.squares); }
// Data files from before v0.0.0.5 stored raw session tokens; keep those sessions working by re-keying them by hash.
if (!db.sessionsHashed) {
  db.sessions = Object.fromEntries(Object.entries(db.sessions || {}).map(([t, v]) => [tokenKey(t), v]));
  db.sessionsHashed = true;
}
db.sessions = dict(db.sessions);
function pruneSessions() {
  let n = 0;
  for (const [k, s] of Object.entries(db.sessions)) if (!(s.expires > Date.now()) || !db.users[s.userId]) { delete db.sessions[k]; n++; }
  return n;
}
pruneSessions();
// What the server holds now, as save() writes it (and as the hourly and pre-delete backups keep it).
const dumpData = () => JSON.stringify(db, null, 2);
function save() { writeFileSafely(DATA_FILE, dumpData()); }
save();
// Every hour, a copy of the data if anything has changed since the last one (the copy made at the start counts as one).
let snapped = dumpData();
setInterval(() => {
  const text = dumpData();
  if (text !== snapped && backup('', text)) snapped = text;
}, 3600e3).unref();

module.exports = { db, save, dumpData, pruneSessions };
