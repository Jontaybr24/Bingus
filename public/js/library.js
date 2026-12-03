// The Library tab: finished games and the cards played in them.
'use strict';

// The Library: finished games. Readers see their own card and friends' cards; Gamemasters can switch to every archive.
let libraryScope = 'mine';
async function renderLibrary(panel, fr) {
  if (!me.isGM) libraryScope = 'mine';
  panel.innerHTML = '<p class="muted">Fetching the archives…</p>';
  let games;
  try { ({ games } = await api('/library' + (libraryScope === 'all' ? '?scope=all' : ''))); }
  catch (err) { panel.innerHTML = `<p class="error">${esc(err.message)}</p>`; return; }
  const friendIds = new Set(fr.friends.map((f) => f.id));
  panel.innerHTML = `<div class="lib-head">
      <div><h2>Library</h2><p class="muted small" style="margin:0">${libraryScope === 'all'
        ? 'Every finished game, with every reader\'s card.'
        : 'Finished games you played, with your card and your friends\' cards.'}</p></div>
      <div class="lib-tools">
        ${me.isGM ? `<div class="seg" role="group" aria-label="Library scope">
          <button data-scope="mine" aria-pressed="${libraryScope === 'mine'}">My library</button>
          <button data-scope="all" aria-pressed="${libraryScope === 'all'}">All archives</button></div>` : ''}
        <input type="search" id="libSearch" placeholder="Search games or readers" aria-label="Search games or readers">
      </div>
    </div>
    <div id="libList">${games.length ? games.map((g) => {
      const mineCard = g.players.find((p) => p.id === me.id);
      const rest = g.players.filter((p) => p.id !== me.id);
      const search = [g.name, g.creator, ...g.players.map((p) => p.username)].join(' ').toLowerCase();
      return `<details class="archive" data-gid="${esc(g.id)}" data-search="${esc(search)}">
        <summary>
          <span class="a-name">${esc(g.name)}</span>
          <span class="muted small">${fmtDate(g.start)} – ${fmtDate(g.end)} · ${g.playerCount} reader${g.playerCount === 1 ? '' : 's'}
            ${mineCard ? ` · you: ${mineCard.read} read, ${mineCard.shelves} shel${mineCard.shelves === 1 ? 'f' : 'ves'}` : ''}
            ${g.leaders.length ? ` · most shelves: ${esc(g.leaders.join(', '))} (${g.topShelves})` : ''}</span>
        </summary>
        <div class="others-grid" style="margin-top:14px">
          ${mineCard ? otherHTML(mineCard, g.tiles, ' <span class="muted small">(you)</span>') : ''}
          ${rest.map((p) => otherHTML(p, g.tiles, friendIds.has(p.id) ? ' <span class="stamp active" style="font-size:11px">Friend</span>' : '')).join('')}
        </div>
        ${libraryScope === 'mine' && g.playerCount > g.players.length ? `<p class="muted small" style="margin:10px 0 0">${g.playerCount - g.players.length} other reader${g.playerCount - g.players.length === 1 ? '' : 's'} in this game ${g.playerCount - g.players.length === 1 ? 'isn\'t' : 'aren\'t'} on your friends list.</p>` : ''}
      </details>`;
    }).join('') : `<p class="muted">${libraryScope === 'all' ? 'No games have finished yet.' : 'No finished games yet — once a game\'s end date passes, it moves here.'}</p>`}</div>
    <p class="muted" id="libNone" hidden>No archives match that search.</p>`;
  panel.querySelectorAll('[data-scope]').forEach((b) => (b.onclick = () => { libraryScope = b.dataset.scope; renderLibrary(panel, fr); }));
  wireMiniBoards(panel, (board) => {
    const g = games.find((x) => x.id === board.closest('.archive').dataset.gid);
    return g && { player: g.players.find((p) => p.id === board.dataset.pid), tiles: g.tiles };
  });
  $('#libSearch', panel).oninput = (e) => {
    const q = e.target.value.trim().toLowerCase();
    let shown = 0;
    panel.querySelectorAll('.archive').forEach((d) => { const hit = !q || d.dataset.search.includes(q); d.hidden = !hit; shown += hit; });
    $('#libNone', panel).hidden = !games.length || shown > 0;
  };
}
