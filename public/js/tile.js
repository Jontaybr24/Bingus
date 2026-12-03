// The tile dialogs: a read-only look at any tile, and the editor that picks a book for one of yours.
'use strict';

// A tile on a card you can only look at (another reader's, or any card in the Library): its category and the book chosen
// for it. Nothing here can change a card; opener gets the focus back when the dialog closes.
function openCardTile(p, tiles, tileId, opener) {
  const tile = tiles[tileId];
  if (!tile) return;
  const sq = p.squares[tileId];
  const modal = openModal(`<p class="eyebrow">${p.id === me.id ? 'Your card' : esc(p.username) + '&#39;s card'} · ${tile.custom ? 'Custom category' : 'Category'}</p>
    <h2>${esc(tile.text)}</h2>
    ${sq ? bookDetailHTML(sq.book, sq.status === 'read' ? 'Read' : 'Planned') : '<p class="muted">No book chosen yet.</p>'}`,
    { onClose: () => { if (opener?.isConnected) opener.focus(); } });
  $('.close', modal).focus();
}

// The tile dialog: shows what's on the tile, and a search to pick a book to read or plan.
function openTile(tileId) {
  const tile = game.tiles[tileId];
  const mine = game.players.find((p) => p.id === me.id);
  const sq = mine.squares[tileId];
  const locked = game.status === 'ended';
  const modal = openModal(`
    <p class="eyebrow">${tile.custom ? 'Custom tile' : 'Tile'}</p>
    <h2>${esc(tile.text)}</h2>
    <div id="current"></div>
    ${locked ? '<p class="muted">This game has ended, so cards can no longer change.</p>' : `
      <div class="field" style="margin-top:8px"><label for="q">Find a book</label>
        <input type="search" id="q" placeholder="Title, author or ISBN" autocomplete="off"></div>
      <p class="muted small" id="searchNote">Search the Open Library catalogue.</p>
      <ul class="results" id="results"></ul>`}`);
  const current = $('#current', modal);
  if (sq) {
    current.innerHTML = bookDetailHTML(sq.book, sq.status === 'read' ? 'Read' : 'Planned') +
      (locked ? '' : `<div class="actions">
        ${sq.status === 'planned' ? `<button class="btn green" id="markRead" ${game.status !== 'active' ? 'disabled title="The game has not started yet"' : ''}>I've read it</button>` : ''}
        <button class="btn danger" id="clear">Clear tile</button></div><hr style="border:0;border-top:1px dotted var(--paper-edge);margin:18px 0 8px">`);
    $('#markRead', modal) && ($('#markRead', modal).onclick = () => setSquare(tileId, 'read', sq.book));
    $('#clear', modal) && ($('#clear', modal).onclick = () => { if (confirm(`Clear "${sq.book.title}" from this tile?`)) setSquare(tileId, null); });
  }
  if (locked) return;
  const q = $('#q', modal); const results = $('#results', modal); const note = $('#searchNote', modal);
  if (!sq) q.focus();
  let timer, seq = 0, found = [];
  q.addEventListener('input', () => {
    clearTimeout(timer);
    const term = q.value.trim();
    if (term.length < 2) { results.innerHTML = ''; note.textContent = 'Search the Open Library catalogue.'; return; }
    timer = setTimeout(async () => {
      const mySeq = ++seq;
      note.textContent = 'Searching…';
      try {
        ({ books: found } = await api('/books/search?q=' + encodeURIComponent(term)));
        if (mySeq !== seq) return;
        note.textContent = found.length ? 'Pick a book:' : 'Nothing found — try another spelling.';
        results.innerHTML = found.map((b, i) => `<li><button data-i="${i}">
          ${b.cover ? `<img src="${esc(b.cover.replace('-M.', '-S.'))}" alt="" loading="lazy">` : '<span class="ph"></span>'}
          <span><span class="t">${esc(b.title)}</span><br><span class="a">${esc(b.author || 'Unknown author')}${b.year ? ` · ${b.year}` : ''}</span></span>
        </button></li>`).join('');
      } catch (err) { if (mySeq === seq) note.textContent = err.message; }
    }, 350);
  });
  results.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-i]'); if (!btn) return;
    const book = { ...found[Number(btn.dataset.i)], description: '' };
    current.innerHTML = bookDetailHTML(book, 'Selected', true) + `<div class="actions">
      <button class="btn green" id="doRead" ${game.status !== 'active' ? 'disabled title="You can log finished books once the game starts"' : ''}>I've read it</button>
      <hr style="border:0;border-top:1px dotted var(--paper-edge);margin:18px 0 8px">`;
    $('#doRead', modal).onclick = () => setSquare(tileId, 'read', book);
    modal.parentElement.scrollTop = 0;
    try {
      const { description } = await api('/books/description?key=' + encodeURIComponent(book.key));
      book.description = description;
      const d = $('.desc', current);
      if (d) d.textContent = description || 'No description in the catalogue.';
    } catch { const d = $('.desc', current); if (d) d.textContent = 'No description in the catalogue.'; }
  });
}

function bookDetailHTML(b, label, loading) {
  return `<div class="book-detail">
    ${b.cover ? `<img src="${esc(b.cover.replace('-S.', '-M.'))}" alt="Cover of ${esc(b.title)}">` : '<span class="ph"></span>'}
    <div style="min-width:0">
      <p class="eyebrow" style="margin:0 0 4px">${esc(label)}</p>
      <h3>${esc(b.title)}</h3>
      <div class="muted">${esc(b.author || 'Unknown author')}${b.year ? ` · ${b.year}` : ''}</div>
      <div class="desc">${loading ? '<i class="muted">Fetching description…</i>' : esc(b.description || 'No description in the catalogue.')}</div>
    </div></div>`;
}

async function setSquare(tileId, status, book) {
  try {
    ({ game } = await api(`/games/${game.id}/squares/${tileId}`, { method: 'POST', body: { status, book } }));
    closeModal(); drawGame();
    const mine = game.players.find((p) => p.id === me.id);
    if (status === 'read') toast(mine.shelves ? `Logged! You have ${mine.shelves} shel${mine.shelves === 1 ? 'f' : 'ves'}.` : 'Logged!');
  } catch (err) { toast(err.message); }
}
