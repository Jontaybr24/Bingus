// Backups of the data file: when they are made, where they go and how many are kept (see the notes below).
'use strict';
const fs = require('fs');
const path = require('path');
const { DATA_DIR } = require('./config');
const { writeFileSafely } = require('./fsutil');

// ---------- backups ----------
// Copies of data.json in DATA_DIR/backups, named data-<time>[-startup|-pre-delete].json (the time is an ISO date with no
// colons): one at every start (unless the file is just as the last start found it), one an hour while the data changes,
// and one just before a game is deleted, a reader leaves a game, or an account is removed. Of each kind the newest KEEP
// are kept, and so is the newest of every day (UTC) for KEEP_DAYS days, so a burst of copies (a server restarting over
// and over) can't push out all the older good ones. This sits above load(), which takes the copy made at every start.
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const BACKUP_NAME = /^data-(\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z)(?:-(startup|pre-delete))?\.json$/;
const KEEP = { '': 72, startup: 20, 'pre-delete': 20 };
const KEEP_DAYS = 30;
// The name for a copy made now. Two in the same millisecond must not share one, or the second would replace the first.
function backupName(kind) {
  for (let t = Date.now(); ; t++) {
    const name = 'data-' + new Date(t).toISOString().replace(/:/g, '-') + (kind ? '-' + kind : '') + '.json';
    if (!fs.existsSync(path.join(BACKUP_DIR, name))) return name;
  }
}
// The copies on disk, newest first. `day` is the date in the name, like 2026-11-07.
function backupFiles() {
  let names = [];
  try { names = fs.readdirSync(BACKUP_DIR); } catch { /* none yet */ }
  return names.map((name) => { const m = BACKUP_NAME.exec(name); return m && { name, at: m[1], kind: m[2] || '', day: m[1].slice(0, 10) }; })
    .filter(Boolean).sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : a.name < b.name ? 1 : -1));
}
// Restarted over and over (a crash loop, say), the server mustn't fill the folder with copies of the same file: is
// `bytes` exactly what the newest startup copy holds?
function sameAsLastStartup(bytes) {
  const last = backupFiles().find((f) => f.kind === 'startup');
  try { return !!last && bytes.equals(fs.readFileSync(path.join(BACKUP_DIR, last.name))); } catch { return false; }
}
// Removes the copies of one kind that aren't among the newest KEEP of it, or the newest of a day in the last KEEP_DAYS.
function prune(kind) {
  const since = new Date(Date.now() - KEEP_DAYS * 864e5).toISOString().slice(0, 10), days = new Set();
  backupFiles().filter((f) => f.kind === kind).forEach((f, i) => {
    const newestOfDay = !days.has(f.day);
    days.add(f.day);
    if (i < KEEP[kind] || (newestOfDay && f.day >= since)) return;
    try { fs.unlinkSync(path.join(BACKUP_DIR, f.name)); } catch { /* already gone */ }
  });
}
// kind: '' for the hourly copy, 'startup' or 'pre-delete'; data is the text (or bytes) to keep. A copy that can't be made
// is reported but never stops the server, or the change that was about to be made.
function backup(kind, data) {
  try {
    const bytes = Buffer.from(data);
    fs.mkdirSync(BACKUP_DIR, { recursive: true, mode: 0o700 });
    if (kind === 'startup' && sameAsLastStartup(bytes)) return true;
    writeFileSafely(path.join(BACKUP_DIR, backupName(kind)), bytes);
    prune(kind);
    return true;
  } catch (e) {
    console.error(`Couldn't write a backup: ${e.message}`);
    return false;
  }
}
// Starting with nothing where there should be data is how a site loses everything, so this is hard to miss.
function loud(lines) {
  const bar = '!'.repeat(78);
  console.warn([bar, ...lines, bar].join('\n'));
}

module.exports = { BACKUP_DIR, backupFiles, backup, loud };
