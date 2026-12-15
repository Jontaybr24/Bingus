// Tile detail, stamping, anonymous reporting, and GM tile removal modals.
'use strict';

// Open a Weekly Card tile (editable for non-Bingus while active; read-only for Bingus or ended; reportable by anyone; removable by GM)
function openWeeklyTileModal(tileId) {
  const tile = game.tilesById[tileId];
  if (!tile) return;
  const sq = game.weeklyCard?.squares?.[tileId] || null;
  const canMark = game.phase === 'active' && game.isMember && !game.isBingus;
  const canClear = canMark && sq && (sq.isMine || game.isGameGM);

  const modal = openModal(`
    <p class="eyebrow">Weekly Card · For ${esc(game.bingusName || 'The Bingus')}</p>
    <h2>${esc(tile.text)}</h2>
    ${tile.authorName ? `<div class="tile-author-box">🎭 <b>Square added by:</b> ${esc(tile.authorName)}</div>` : ''}
    ${sq ? `<div class="tile-note-box">
      <b>★ Caught!</b>${sq.markedByName ? ` — stamped by <b>${esc(sq.markedByName)}</b>` : ' — stamped anonymously'}
      ${sq.note ? `<p style="margin:6px 0 0">“${esc(sq.note)}”</p>` : ''}
    </div>` : '<p class="muted">Not stamped yet.</p>'}
    ${game.isBingus && game.phase === 'active' ? '<p class="muted small">🤡 You are The Bingus this week — you can only view your Weekly Card!</p>' : ''}
    ${canMark ? `<form id="markForm">
      <div class="field">
        <label for="note">${sq ? 'Update note (optional)' : `How did you catch ${esc(game.bingusName)}? (optional)`}</label>
        <input type="text" id="note" maxlength="220" placeholder="e.g. Said it right after lunch!" value="${esc(sq?.note || '')}">
      </div>
      <div class="actions">
        <button class="btn green" type="submit">${sq ? 'Save Note' : '★ Mark as Caught!'}</button>
        ${canClear ? '<button type="button" class="btn danger" id="clearSq">Unmark square</button>' : ''}
      </div>
    </form>` : ''}
    <div class="modal-foot">
      ${game.settings.allowReports && game.phase !== 'ended' ? '<button type="button" class="btn ghost sm" id="reportBtn">⚑ Report tile anonymously</button>' : '<span></span>'}
      ${game.isGameGM && game.phase !== 'ended' ? '<button type="button" class="btn danger sm" id="gmRemoveBtn">GM: Remove tile from game</button>' : ''}
    </div>
  `);

  if (canMark) {
    $('#markForm', modal).onsubmit = async (e) => {
      e.preventDefault();
      try {
        ({ game } = await api(`/games/${game.id}/weekly/${encodeURIComponent(tileId)}`, {
          method: 'POST', body: { marked: true, note: $('#note', modal).value },
        }));
        closeModal();
        drawGame();
        toast(game.weeklyCard?.bingos ? `★ Stamped! Weekly card has ${game.weeklyCard.bingos} bingo${game.weeklyCard.bingos === 1 ? '' : 's'}!` : '★ Stamped!');
      } catch (err) { toast(err.message); }
    };
    $('#clearSq', modal) && ($('#clearSq', modal).onclick = async () => {
      if (!confirm('Clear this square on the Weekly Card?')) return;
      try {
        ({ game } = await api(`/games/${game.id}/weekly/${encodeURIComponent(tileId)}`, {
          method: 'POST', body: { marked: false },
        }));
        closeModal();
        drawGame();
        toast('Square unmarked');
      } catch (err) { toast(err.message); }
    });
  }

  $('#reportBtn', modal) && ($('#reportBtn', modal).onclick = () => openReportModal(tileId, tile.text, 'weekly'));
  $('#gmRemoveBtn', modal) && ($('#gmRemoveBtn', modal).onclick = () => gmRemoveTile(tileId, tile.text));
}

// Open a Daily Card tile (editable if it's your card for today while active)
function openDailyTileModal(card, dateStr, tileId) {
  const tile = game.tilesById[tileId];
  if (!tile) return;
  const sq = card.squares?.[tileId] || null;
  const canEdit = Boolean(card.editable);

  const modal = openModal(`
    <p class="eyebrow">Daily Card (${fmtDate(dateStr)}) · Catching ${esc(card.targetName)}</p>
    <h2>${esc(tile.text)}</h2>
    ${tile.authorName ? `<div class="tile-author-box">🎭 <b>Square added by:</b> ${esc(tile.authorName)}</div>` : ''}
    ${sq ? `<div class="tile-note-box">
      <b>★ Caught ${esc(card.targetName)}!</b>
      ${sq.note ? `<p style="margin:6px 0 0">“${esc(sq.note)}”</p>` : ''}
    </div>` : '<p class="muted">Not stamped yet.</p>'}
    ${canEdit ? `<form id="markForm">
      <div class="field">
        <label for="note">${sq ? 'Update note (optional)' : `What happened? (optional)`}</label>
        <input type="text" id="note" maxlength="220" placeholder="Quick quote or moment..." value="${esc(sq?.note || '')}">
      </div>
      <div class="actions">
        <button class="btn green" type="submit">${sq ? 'Save Note' : '★ Mark as Caught!'}</button>
        ${sq ? '<button type="button" class="btn danger" id="clearSq">Unmark square</button>' : ''}
      </div>
    </form>` : `<p class="muted small">${card.ownerId === me.id ? 'Past daily cards are locked for viewing.' : `Viewing ${esc(card.ownerName)}'s daily card for ${esc(card.targetName)}.`}</p>`}
    <div class="modal-foot">
      ${game.settings.allowReports && game.phase !== 'ended' ? '<button type="button" class="btn ghost sm" id="reportBtn">⚑ Report tile anonymously</button>' : '<span></span>'}
      ${game.isGameGM && game.phase !== 'ended' ? '<button type="button" class="btn danger sm" id="gmRemoveBtn">GM: Remove tile from game</button>' : ''}
    </div>
  `);

  if (canEdit) {
    $('#markForm', modal).onsubmit = async (e) => {
      e.preventDefault();
      try {
        ({ game } = await api(`/games/${game.id}/daily/${encodeURIComponent(dateStr)}/${encodeURIComponent(tileId)}`, {
          method: 'POST', body: { marked: true, note: $('#note', modal).value },
        }));
        closeModal();
        drawGame();
        toast('★ Daily square stamped!');
      } catch (err) { toast(err.message); }
    };
    $('#clearSq', modal) && ($('#clearSq', modal).onclick = async () => {
      if (!confirm('Unmark this daily square?')) return;
      try {
        ({ game } = await api(`/games/${game.id}/daily/${encodeURIComponent(dateStr)}/${encodeURIComponent(tileId)}`, {
          method: 'POST', body: { marked: false },
        }));
        closeModal();
        drawGame();
        toast('Square unmarked');
      } catch (err) { toast(err.message); }
    });
  }

  $('#reportBtn', modal) && ($('#reportBtn', modal).onclick = () => openReportModal(tileId, tile.text, 'daily'));
  $('#gmRemoveBtn', modal) && ($('#gmRemoveBtn', modal).onclick = () => gmRemoveTile(tileId, tile.text));
}

// Inspect a tile on one of the 3 voting candidate cards (read full text, report anonymously, or GM remove)
function openCandidateTileModal(candLabel, tileId) {
  const tile = game.tilesById[tileId];
  if (!tile) return;
  const modal = openModal(`
    <p class="eyebrow">${esc(candLabel)} · Candidate Weekly Card for ${esc(game.bingusName)}</p>
    <h2>${esc(tile.text)}</h2>
    <p class="muted small">Inspecting this tile from ${esc(candLabel)}. Vote for your favorite of the 3 cards on the game screen!</p>
    <div class="modal-foot">
      ${game.settings.allowReports ? '<button type="button" class="btn ghost sm" id="reportBtn">⚑ Report tile anonymously</button>' : '<span></span>'}
      ${game.isGameGM ? '<button type="button" class="btn danger sm" id="gmRemoveBtn">GM: Remove tile from game</button>' : ''}
    </div>
  `);
  $('#reportBtn', modal) && ($('#reportBtn', modal).onclick = () => openReportModal(tileId, tile.text, 'candidate'));
  $('#gmRemoveBtn', modal) && ($('#gmRemoveBtn', modal).onclick = () => gmRemoveTile(tileId, tile.text));
}

// Anonymous report modal (identity is never stored or shown to the GM)
function openReportModal(tileId, tileText, context) {
  const modal = openModal(`
    <p class="eyebrow">Anonymous Report</p>
    <h2>Report this tile to the GM</h2>
    <div class="tile-author-box">“${esc(tileText)}”</div>
    <p class="muted small">Your report is <b>100% anonymous</b> — your name is never shown to the Game Master or other players.</p>
    <form id="repForm">
      <div class="field">
        <label for="reason">Why should the GM review this tile? (optional)</label>
        <input type="text" id="reason" maxlength="200" placeholder="e.g. Too mean, duplicate, or impossible">
      </div>
      <p class="error" id="err"></p>
      <div class="actions">
        <button class="btn danger" type="submit">Send Anonymous Report</button>
        <button type="button" class="btn ghost" id="cancelRep">Cancel</button>
      </div>
    </form>
  `);
  $('#cancelRep', modal).onclick = closeModal;
  $('#repForm', modal).onsubmit = async (e) => {
    e.preventDefault();
    try {
      await api(`/games/${game.id}/reports`, {
        method: 'POST',
        body: { tileId, context, reason: $('#reason', modal).value },
      });
      closeModal();
      toast('Report sent anonymously to the Game Master');
    } catch (err) { $('#err', modal).textContent = err.message; }
  };
}

async function gmRemoveTile(tileId, tileText) {
  if (!confirm(`Remove "${tileText}" from this game?\n\nIt will be replaced on any cards where it currently appears.`)) return;
  try {
    ({ game } = await api(`/games/${game.id}/tiles/${encodeURIComponent(tileId)}/remove`, { method: 'POST' }));
    closeModal();
    drawGame();
    toast('Tile removed and replaced on cards');
  } catch (err) { toast(err.message); }
}

// Read-only tile modal for Past Games / Archive
function openArchiveTileModal(arch, tileId, squareInfo, cardTitle) {
  const tile = arch.tilesById?.[tileId];
  if (!tile) return;
  openModal(`
    <p class="eyebrow">${esc(arch.name)} · Week ${arch.weekNumber} · ${esc(cardTitle)}</p>
    <h2>${esc(tile.text)}</h2>
    ${tile.authorName ? `<div class="tile-author-box">🎭 <b>Square added by:</b> ${esc(tile.authorName)}</div>` : ''}
    ${squareInfo ? `<div class="tile-note-box">
      <b>★ Caught!</b>${squareInfo.markedByName ? ` — stamped by <b>${esc(squareInfo.markedByName)}</b>` : ''}
      ${squareInfo.note ? `<p style="margin:6px 0 0">“${esc(squareInfo.note)}”</p>` : ''}
    </div>` : '<p class="muted">Was not stamped.</p>'}
  `);
}
