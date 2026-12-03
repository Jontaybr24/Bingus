// File helpers shared by the data store and the backups.
'use strict';
const fs = require('fs');

// Written to a temporary file first and flushed to disk before it replaces the old one, so a crash or a power cut in
// the middle of a write never leaves half a file. Only this server can read the result.
function writeFileSafely(file, data) {
  const tmp = file + '.tmp', buf = Buffer.from(data);
  const fd = fs.openSync(tmp, 'w', 0o600);
  try {
    let at = 0;
    while (at < buf.length) at += fs.writeSync(fd, buf, at, buf.length - at);
    fs.fsyncSync(fd);
  } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, file);
}

module.exports = { writeFileSafely };
