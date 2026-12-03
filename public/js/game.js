// The game screen: the big board, the readers list, invitations, and the other readers' small cards.
'use strict';

// ---------- game ----------
let game = null;
let viewing = null; // id of the reader whose card is on the big board (read-only), or null for your own
let friendState = { friends: [], incoming: [], outgoing: [] };
async function renderGame(id) {
  viewing = null;
  app.innerHTML = '<p style="color:var(--paper)">Opening the book…</p>';
  try { [{ game }, friendState] = await Promise.all([api('/games/' + id), loadFriends()]); }
  catch (err) { app.innerHTML = `<section class="paper"><h2>Game not found</h2><p>${esc(err.message)}</p><a class="btn" href="#/">Back to games</a></section>`; return; }
  drawGame();
  pollTimer = setInterval(async () => {
    if ($('#overlay')) return;
    try { [{ game }, friendState] = await Promise.all([api('/games/' + id), loadFriends()]); drawGame(); } catch {}
  }, 15000);
}

// The button beside another reader in the list: add, accept, pending, or already friends.
// Each state has a full label and a one-character compact label; fitReaders() swaps to the compact one
// on any row where the name no longer fits beside the shelf.
function friendButton(p) {
  const has = (list) => list.some((u) => u.id === p.id);
  const lbl = (full, short) => `<span class="full">${full}</span><span class="short" aria-hidden="true">${short}</span>`;
  if (has(friendState.friends)) return `<span class="stamp active friend-btn" title="Friend">${lbl('Friend', '★')}</span>`;
  if (has(friendState.incoming)) return `<button class="btn green sm friend-btn" data-befriend="${esc(p.id)}" title="Accept friend request" aria-label="Accept friend request">${lbl('Accept', '✓')}</button>`;
  if (has(friendState.outgoing)) return `<span class="muted small friend-btn" title="Friend request sent">${lbl('Requested', '…')}</span>`;
  return `<button class="btn ghost sm friend-btn" data-befriend="${esc(p.id)}" title="Send a friend request" aria-label="Send a friend request">${lbl('+ Friend', '+')}</button>`;
}
function fitReaders() {
  document.querySelectorAll('.players li').forEach((li) => {
    li.classList.remove('compact');
    const name = li.querySelector('.pname');
    if (li.querySelector('.friend-btn') && name && name.scrollWidth > name.clientWidth + 1) li.classList.add('compact');
  });
}
window.addEventListener('resize', fitReaders);

function openInvite() {
  const invitable = friendState.friends.filter((f) => !game.players.some((p) => p.id === f.id));
  const modal = openModal(`<p class="eyebrow">${esc(game.name)}</p><h2>Invite friends</h2>
    ${!friendState.friends.length ? `<p class="muted">You don't have any friends yet. Add readers you share a game with from the readers list, or share the game code <b>${esc(game.code)}</b>.</p>`
      : !invitable.length ? '<p class="muted">All your friends are already in this game.</p>'
      : `<p class="muted small">They'll see the invitation on their games page.</p>
        <label class="small" style="font-weight:400;display:flex;gap:8px;align-items:center;font-family:var(--serif)"><input type="checkbox" id="all"> Select all</label>
        <div class="checklist" id="friendList">${invitable.map((f) => `<label><input type="checkbox" value="${esc(f.id)}"> ${esc(f.username)}</label>`).join('')}</div>
        <p class="error" id="err"></p>
        <button class="btn primary" id="sendInvites" disabled>Send invitations</button>`}`);
  const list = $('#friendList', modal); if (!list) return;
  const boxes = () => [...list.querySelectorAll('input')];
  const update = () => {
    const n = boxes().filter((b) => b.checked).length;
    $('#sendInvites', modal).disabled = !n;
    $('#sendInvites', modal).textContent = n ? `Send ${n} invitation${n === 1 ? '' : 's'}` : 'Send invitations';
    $('#all', modal).checked = n === boxes().length;
  };
  list.addEventListener('change', update);
  $('#all', modal).onchange = (e) => { boxes().forEach((b) => (b.checked = e.target.checked)); update(); };
  $('#sendInvites', modal).onclick = async () => {
    try {
      const { sent } = await api(`/games/${game.id}/invite`, { method: 'POST', body: { userIds: boxes().filter((b) => b.checked).map((b) => b.value) } });
      closeModal(); toast(sent ? `Sent ${sent} invitation${sent === 1 ? '' : 's'}` : 'They were already invited');
    } catch (err) { $('#err', modal).textContent = err.message; }
  };
}

// Puts a reader's card on the big board (read-only), or yours again when id is null.
function showCard(id) {
  viewing = id && id !== me.id ? id : null;
  drawGame();
  $(`.players [data-view="${id || me.id}"]`)?.focus({ preventScroll: true }); // the redraw dropped the focus
  $('.game-head').scrollIntoView({ block: 'nearest' }); // from the readers or cards far down a phone's page, bring the board into view
}

function drawGame() {
  const mine = game.players.find((p) => p.id === me.id);
  const others = game.players.filter((p) => p.id !== me.id);
  // The big board is yours, or (read-only) another reader's once you've picked them; if they've left since, it's yours again.
  const shown = others.find((p) => p.id === viewing) || null;
  if (!shown) viewing = null;
  const card = shown || mine;
  const ranked = [...game.players].sort((a, b) => b.shelves - a.shelves || b.read - a.read || a.username.localeCompare(b.username));
  const canDelete = game.creatorId === me.id || me.isMaster;
  const statusNote = { active: 'In progress', upcoming: `Starts ${fmtDate(game.start)} — plan your picks`, ended: 'This game has ended' }[game.status];

  app.innerHTML = `<div class="game-layout">
    <section class="paper">
      <div class="game-head">
        <div>
          <h2>${esc(game.name)}</h2>
          <div class="muted small"><span class="stamp ${game.status}">${game.status}</span> &nbsp;${fmtDate(game.start)} – ${fmtDate(game.end)} · ${esc(statusNote)}</div>
        </div>
        <div class="actions">
          ${mine && !canDelete ? '<button class="btn ghost sm" id="leave">Leave game</button>' : ''}
          ${canDelete ? '<button class="btn danger sm" id="delete">Delete game</button>' : ''}
        </div>
      </div>
      ${shown ? `<div class="viewing-bar"><span>Viewing <b>${esc(shown.username)}</b>'s card · read-only</span>
        <button class="btn ghost sm" id="backToMine">${mine ? 'Back to my card' : 'Close'}</button></div>` : ''}
      ${card ? `<div class="board" id="board">${boardHTML(card)}</div>
        <div class="legend"><span class="l-read">Read</span><span class="l-plan">Planned</span><span class="l-shelf">Part of a shelf (bingo)</span></div>`
        : `<p class="muted">You are viewing this game as the master account and are not playing in it.${others.length ? ' Pick a reader to see their card.' : ''}</p>`}
      ${mine && !others.length && game.status !== 'ended' ? `<div class="empty-invite">
        <h3>It's just you so far</h3>
        <p class="muted small" style="margin-top:0">Invite friends to this game, or share the code <b>${esc(game.code)}</b>.</p>
        <button class="btn primary invite-btn">Invite friends</button></div>` : ''}
    </section>
    <aside>
      <div class="paper">
        <h3>Game code</h3>
        <div class="code-box"><code>${esc(game.code)}</code><button class="btn sm" id="copy">Copy</button></div>
        <p class="muted small" style="margin:6px 0 10px">Share it so others can join.</p>
        ${mine && game.status !== 'ended' ? '<button class="btn green sm invite-btn">Invite friends</button>' : ''}
      </div>
      <div class="paper">
        <h3>Readers</h3>
        <ul class="players">${ranked.map((p, i) => `<li class="${[p.id === me.id && 'me', p.id === card?.id && 'viewing'].filter(Boolean).join(' ')}">
          <button type="button" class="pick" data-view="${esc(p.id)}" title="See ${p.id === me.id ? 'your' : esc(p.username) + '&#39;s'} card" aria-label="See ${p.id === me.id ? 'your' : esc(p.username) + '&#39;s'} card"${p.id === card?.id ? ' aria-current="true"' : ''}></button>
          <span class="rank">${i + 1}</span>
          <span class="pname" title="${esc(p.username)}">${esc(p.username)}${p.id === me.id ? ' (you)' : ''}<small>${p.read} squares</small></span>
          <span class="shelf-count" title="${p.shelves} shelves (bingos)">${miniBooks(p.shelves, p.id)}${p.shelves}</span>
          ${mine && p.id !== me.id ? friendButton(p) : ''}
        </li>`).join('')}</ul>
        <p class="muted small" style="margin:8px 0 0">${others.length ? 'Pick a reader to see their card. ' : ''}A <b>shelf</b> is a full row, column or diagonal of books read.</p>
      </div>
    </aside>
  </div>
  ${others.length ? `<section class="others"><h3>Other readers' cards</h3>
    <div class="others-grid">${others.map((p) => otherHTML(p, game.tiles, '', p.id !== viewing)).join('')}</div></section>` : ''}`;

  // Your own tiles open the editor; another reader's open a read-only look (never the editor, which would change your card).
  if (card) $('#board').querySelectorAll('.tile[data-tile]').forEach((t) => (t.onclick = () => (shown
    ? openCardTile(shown, game.tiles, Number(t.dataset.tile), t) : openTile(Number(t.dataset.tile)))));
  wireMiniBoards(app, (board) => ({ player: game.players.find((p) => p.id === board.dataset.pid), tiles: game.tiles }));
  app.querySelectorAll('[data-view]').forEach((b) => (b.onclick = () => showCard(b.dataset.view)));
  $('#backToMine') && ($('#backToMine').onclick = () => showCard(null));
  fitReaders();
  app.querySelectorAll('.invite-btn').forEach((b) => (b.onclick = openInvite));
  app.querySelectorAll('[data-befriend]').forEach((b) => (b.onclick = async () => {
    try {
      const { status } = await api('/friends/' + b.dataset.befriend, { method: 'POST' });
      friendState = await loadFriends(); drawGame();
      toast(status === 'friends' ? "You're now friends" : 'Friend request sent');
    } catch (err) { toast(err.message); }
  }));
  $('#copy').onclick = () => navigator.clipboard?.writeText(game.code).then(() => toast('Code copied'), () => toast(game.code));
  $('#leave') && ($('#leave').onclick = async () => {
    if (!confirm('Leave this game? Your card will be removed.')) return;
    await api(`/games/${game.id}/leave`, { method: 'POST' }); location.hash = '#/';
  });
  $('#delete') && ($('#delete').onclick = async () => {
    if (!confirm(`Delete "${game.name}" for everyone? This can't be undone.`)) return;
    await api(`/games/${game.id}`, { method: 'DELETE' }); toast('Game deleted'); location.hash = '#/';
  });
}

function boardHTML(player) {
  const lit = shelfPositions(player);
  return player.order.map((tileId, pos) => {
    if (tileId === null) return `<div class="tile free${lit.has(pos) ? ' shelf' : ''}" aria-label="Free space" title="Free space"><span class="topic"><span class="free-mark">Free</span><span class="free-sub">space</span></span></div>`;
    const tile = game.tiles[tileId];
    const sq = player.squares[tileId];
    const cls = ['tile', sq?.status, lit.has(pos) ? 'shelf' : ''].filter(Boolean).join(' ');
    const label = `${tile.text}${sq ? ` — ${sq.status}: ${sq.book.title}` : ''}`;
    return `<button class="${cls}" data-tile="${tileId}" aria-label="${esc(label)}" title="${esc(label)}">
      ${sq ? (sq.book.cover ? `<img class="cover" src="${esc(sq.book.cover)}" alt="" loading="lazy">` : '<span class="nocover"></span>') : ''}
      <span class="topic">${esc(tile.text)}</span>
      ${sq ? `<span class="flag">${sq.status === 'read' ? 'Read' : 'Planned'}</span>
        <span class="caption"><b>${esc(sq.book.title)}</b>${sq.book.author ? `<i>${esc(sq.book.author)}</i>` : ''}</span>` : ''}
    </button>`;
  }).join('');
}

// A reader's small card. Its tiles are buttons (see wireMiniBoards); canOpen adds a link that puts the card on the big board.
function otherHTML(p, tiles = game.tiles, tag = '', canOpen = false) {
  const lit = shelfPositions(p);
  return `<article class="paper other">
    <header><b>${esc(p.username)}${tag}</b><span class="shelf-count" style="font-size:18px">${miniBooks(p.shelves, p.id)}${p.shelves}</span></header>
    <div class="mini-board" data-pid="${esc(p.id)}">${p.order.map((tileId, pos) => {
      if (tileId === null) return `<div class="free${lit.has(pos) ? ' shelf' : ''}" title="Free space"><span class="noimg">FREE</span></div>`;
      const sq = p.squares[tileId]; const tile = tiles[tileId];
      const tip = `${tile.text}${sq ? ` — ${sq.status}: ${sq.book.title}${sq.book.author ? ' by ' + sq.book.author : ''}` : ''}`;
      const cls = [sq?.status === 'planned' ? 'planned' : '', lit.has(pos) ? 'shelf' : ''].filter(Boolean).join(' ');
      const inner = sq ? (sq.book.cover ? `<img src="${esc(sq.book.cover)}" alt="" loading="lazy">` : `<span class="noimg">${esc(sq.book.title)}</span>`) : '';
      return `<button type="button" class="${cls}" data-tile="${tileId}" title="${esc(tip)}" aria-label="${esc(tip)}">${inner}</button>`;
    }).join('')}</div>
    <div class="mini-foot"><span class="muted small">${p.read} read</span>
      ${canOpen ? `<button type="button" class="linkish small" data-view="${esc(p.id)}">View full card</button>` : ''}</div>
  </article>`;
}

// Makes the tiles of every small card under root open a read-only look at that tile. lookup(board) says whose card a
// .mini-board is, as { player, tiles }: the game page and each Library archive keep their cards in different places.
function wireMiniBoards(root, lookup) {
  root.querySelectorAll('.mini-board').forEach((board) => (board.onclick = (e) => {
    const cell = e.target.closest('button[data-tile]');
    const found = cell && lookup(board);
    if (found?.player) openCardTile(found.player, found.tiles, Number(cell.dataset.tile), cell);
  }));
}
