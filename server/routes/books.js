// API routes: book search and descriptions (through Open Library).
'use strict';
const { limit } = require('../ratelimit');
const { cleanStr } = require('../util');
const { searchBooks, bookDescription } = require('../books');

// Returns true once it has answered the request (see index.js), nothing if the request is not one of its routes.
module.exports = async function books(ctx) {
  const { res, url, route, me, need, send } = ctx;
  // --- books ---
  if (route === 'GET /books/search') {
    need();
    limit('books|' + me.id, 60, 60e3, 'Searching too fast — wait a moment');
    const q = cleanStr(url.searchParams.get('q'), 120);
    if (q.length < 2) return send(res, 200, { books: [] });
    return send(res, 200, { books: await searchBooks(q) });
  }
  if (route === 'GET /books/description') {
    need();
    limit('books|' + me.id, 60, 60e3, 'Searching too fast — wait a moment');
    return send(res, 200, { description: await bookDescription(String(url.searchParams.get('key') || '')) });
  }
};
