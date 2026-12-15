// Past Games / Archive tab: completed weeks and finished games, with Weekly Card, Daily Cards, and revealed square authors.
'use strict';

let archiveScope = 'mine';

async function renderArchive(panel) {
  if (!me.isGM) archiveScope = 'mine';
  panel.innerHTML = '<p class="muted">Opening the hall of fame…</p>';
  let archives;
  try {
    ({ archives } = await api('/archive' + (archiveScope === 'all' ? '?scope=all' : '')));
  } catch (err) {
    panel.innerHTML = `<p class="error">${esc(err.message)}</p>`;
    return;
  }

  panel.innerHTML = `<div class="lib-head">
      <div>
        <h2>Past Games</h2>
        <p class="muted small" style="margin:0">${archiveScope === 'all'
          ? 'Every finished Bingus week across all games.'
          : 'Finished weeks you played in, including final Weekly Cards, Daily Cards, and revealed square authors.'}</p>
      </div>
      <div class="lib-tools">
        ${me.isGM ? `<div class="seg" role="group" aria-label="Archive scope">
          <button data-scope="mine" aria-pressed="${archiveScope === 'mine'}">My games</button>
          <button data-scope="all" aria-pressed="${archiveScope === 'all'}">All games</button></div>` : ''}
        <input type="search" id="archSearch" placeholder="Search games or players" aria-label="Search games or players">
      </div>
    </div>
    <div id="archList">${archives.length ? archives.map((a) => {
      const search = [a.name, a.creator, a.bingusName || '', ...(a.players || []).map((p) => p.username)].join(' ').toLowerCase();
      return `<details class="archive" data-aid="${esc(a.id)}" data-search="${esc(search)}">
        <summary>
          <span class="a-name">${esc(a.name)} · Week ${a.weekNumber}</span>
          <span class="muted small">${fmtDate(a.start)} – ${fmtDate(a.end)}
            ${a.bingusName ? ` · 🤡 Bingus: <b>${esc(a.bingusName)}</b>` : ''}
            ${a.weeklyCard ? ` · ★ ${a.weeklyCard.bingos} weekly bingo${a.weeklyCard.bingos === 1 ? '' : 's'}` : ''}
            · ${(a.players || []).length} player${(a.players || []).length === 1 ? '' : 's'}</span>
        </summary>
        <div style="margin-top:14px">
          ${a.weeklyCard ? `<h4>Weekly Card for ${esc(a.bingusName || 'The Bingus')} (${a.weeklyCard.markedCount} stamped · ★ ${a.weeklyCard.bingos} bingos)</h4>
            ${archiveMiniBoardHTML(a, a.weeklyCard.order, a.weeklyCard.squares, 5, 'weekly')}` : ''}
          ${(a.dailyDays || []).length ? `<h4 style="margin-top:16px">Daily Cards</h4>
            ${a.dailyDays.map((d) => `<p class="small" style="margin:10px 0 6px"><b>${fmtDateLong(d.date)}</b></p>
              <div class="others-grid">${d.cards.map((c) => `<article class="paper other" style="padding:12px">
                <header><b>${esc(c.ownerName)} → ${esc(c.targetName)}</b>${starBadge(c.bingos)}</header>
                ${archiveMiniBoardHTML(a, c.order, c.squares, c.size, `daily:${d.date}:${c.ownerId}`)}
              </article>`).join('')}</div>`).join('')}` : ''}
        </div>
      </details>`;
    }).join('') : `<p class="muted">${archiveScope === 'all' ? 'No finished weeks yet.' : 'No finished weeks yet — once a week ends, it is saved here automatically!'}</p>`}</div>
    <p class="muted" id="archNone" hidden>No past games match that search.</p>`;

  panel.querySelectorAll('[data-scope]').forEach((b) => (b.onclick = () => { archiveScope = b.dataset.scope; renderArchive(panel); }));
  $('#archSearch', panel).oninput = (e) => {
    const q = e.target.value.trim().toLowerCase();
    let shown = 0;
    panel.querySelectorAll('.archive').forEach((d) => { const hit = !q || d.dataset.search.includes(q); d.hidden = !hit; shown += hit; });
    $('#archNone', panel).hidden = !archives.length || shown > 0;
  };

  panel.querySelectorAll('[data-arch-tile]').forEach((btn) => {
    btn.onclick = () => {
      const aid = btn.closest('.archive').dataset.aid;
      const arch = archives.find((x) => x.id === aid);
      if (!arch) return;
      const tileId = btn.dataset.archTile;
      const ctx = btn.dataset.archCtx;
      if (ctx === 'weekly') {
        openArchiveTileModal(arch, tileId, arch.weeklyCard?.squares?.[tileId], `Weekly Card (${arch.bingusName || 'Bingus'})`);
      } else if (ctx.startsWith('daily:')) {
        const [, day, ownerId] = ctx.split(':');
        const dayObj = (arch.dailyDays || []).find((d) => d.date === day);
        const card = dayObj?.cards?.find((c) => c.ownerId === ownerId);
        if (card) openArchiveTileModal(arch, tileId, card.squares?.[tileId], `Daily (${fmtDate(day)}): ${card.ownerName} → ${card.targetName}`);
      }
    };
  });
}

function archiveMiniBoardHTML(arch, order, squares, size, ctx) {
  const lit = bingoPositions(order, squares, size);
  return `<div class="mini-board${size === 3 ? ' size-3' : ''}" style="${ctx === 'weekly' ? 'max-width:420px' : ''}">
    ${order.map((tileId, pos) => {
      if (tileId === null) return `<div class="free${lit.has(pos) ? ' bingo-line' : ''}" title="Gold Star Free Space">★</div>`;
      const tile = arch.tilesById?.[tileId];
      const sq = squares?.[tileId];
      const cls = [sq ? 'marked' : '', lit.has(pos) ? 'bingo-line' : ''].filter(Boolean).join(' ');
      return `<button type="button" class="${cls}" data-arch-tile="${esc(tileId)}" data-arch-ctx="${esc(ctx)}" title="${esc(tile?.text || '')}">${sq ? '★' : esc((tile?.text || '').slice(0, 18))}</button>`;
    }).join('')}
  </div>`;
}
