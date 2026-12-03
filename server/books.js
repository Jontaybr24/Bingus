// Book lookups through Open Library.
'use strict';
const { fail } = require('./http');

// ---------- book lookups (Open Library) ----------
const bookCache = new Map();
async function olFetch(url) {
  if (bookCache.has(url)) return bookCache.get(url);
  const r = await fetch(url, { headers: { 'User-Agent': 'Bookworm book bingo (prototype)' }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) fail(502, 'Book search is unavailable right now');
  const json = await r.json();
  if (bookCache.size > 500) bookCache.delete(bookCache.keys().next().value);
  bookCache.set(url, json);
  return json;
}
async function searchBooks(q) {
  const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=12&fields=key,title,author_name,first_publish_year,cover_i`;
  const json = await olFetch(url);
  return (json.docs || []).map((d) => ({
    key: d.key, title: d.title, author: (d.author_name || []).slice(0, 2).join(', '), year: d.first_publish_year || null,
    cover: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : null,
  }));
}
async function bookDescription(key) {
  if (!/^\/works\/OL\d+W$/.test(key)) fail(400, 'Bad book key');
  const json = await olFetch(`https://openlibrary.org${key}.json`);
  let d = json.description;
  if (d && typeof d === 'object') d = d.value;
  d = typeof d === 'string' ? d.replace(/\r/g, '').split(/\n\s*-{3,}|\n\s*\(\[source\]/)[0].trim() : '';
  return d.length > 600 ? d.slice(0, 597).replace(/\s+\S*$/, '') + '…' : d;
}

module.exports = { searchBooks, bookDescription };
