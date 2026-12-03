// Settings: what the server was started with (the environment), and the tiles a brand-new pool begins with.
'use strict';
const path = require('path');

const PORT = Number(process.env.PORT) || 3001;
const HOST = process.env.HOST || '0.0.0.0';
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
const DATA_FILE = path.join(DATA_DIR, 'data.json');
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const COOKIE = 'bw_session';
const SESSION_DAYS = 30;
const MAX_BODY = 64 * 1024;
// Set TRUST_PROXY=1 only when running behind a reverse proxy you control: it makes the server believe
// X-Forwarded-For (for rate limits) and X-Forwarded-Proto (to mark the session cookie Secure).
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
// Optional: set MASTER_USERNAME so only that username can become the master, instead of whoever registers first.
const MASTER_USERNAME = (process.env.MASTER_USERNAME || '').trim().toLowerCase();

const DEFAULT_TILES = [
  'A book set in a library', 'A book with a map inside', 'A debut novel', 'A book over 500 pages',
  'A book under 200 pages', 'A book in translation', 'A book with a one-word title', 'A book published this year',
  'A book published before 1950', 'A book by an author from a different continent', 'A mystery or thriller',
  'A fantasy novel', 'A science fiction novel', 'A memoir or biography', 'A book of poetry', 'A graphic novel',
  'A book recommended by a friend', 'A book with a blue cover', 'A book with an animal on the cover',
  'A book set at sea', 'A retelling of a myth or fairy tale', 'A book that was made into a movie',
  'A book you have been meaning to read for ages', 'A book with a number in the title', 'A historical fiction novel',
  'A book set in a city you want to visit', 'A non-fiction book about science', 'A book with an unreliable narrator',
  'A book with multiple narrators', 'A short story collection', 'A banned or challenged book', 'A prize winner',
  'A book bought at an indie bookstore', 'A book borrowed from the library', 'A cosy read', 'A horror novel',
  'A book with a food in the title', 'A classic you never read in school', 'A book set in the future',
  'A book about books or reading',
];

module.exports = { PORT, HOST, DATA_DIR, DATA_FILE, PUBLIC_DIR, COOKIE, SESSION_DAYS, MAX_BODY, TRUST_PROXY, MASTER_USERNAME, DEFAULT_TILES };
