// The game screen: 4-phase flow (Submissions -> Voting -> Active Weekly/Daily Cards -> Reveal), GM controls & reports.
'use strict';

let game = null;
let friendState = { friends: [], incoming: [], outgoing: [] };
let gameTab = 'main'; // 'main' | 'daily' | 'reveal' | 'gm'
let selectedDay = null;

async function renderGame(id) {
  gameTab = 'main';
  selectedDay = null;
  app.innerHTML = '<section class="paper"><p class="muted">Raising the big top…</p></section>';
  try {
    [{ game }, friendState] = await Promise.all([api('/games/' + id), loadFriends()]);
  } catch (err) {
    app.innerHTML = `<section class="paper"><h2>Game not found</h2><p>${esc(err.message)}</p><a class="btn primary" href="#/">Back to games</a></section>`;
    return;
  }
  drawGame();

  pollTimer = setInterval(async () => {
    if ($('#overlay')) return;
    // Don't clobber active typing inside a form input
    const active = document.activeElement;
    if (active && ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName) && app.contains(active)) return;
    try {
      [{ game }, friendState] = await Promise.all([api('/games/' + id), loadFriends()]);
      drawGame();
    } catch {}
  }, 15000);

  tickTimer = setInterval(() => {
    const el = $('#liveTimer');
    if (!el || !game) return;
    const target = game.phase === 'submissions' ? game.submissionEndsAt : game.phase === 'voting' ? game.votingEndsAt : null;
    if (target) el.textContent = fmtCountdown(target);
  }, 1000);
}

function friendButton(p) {
  const has = (list) => list.some((u) => u.id === p.id);
  const lbl = (full, short) => `<span class="full">${full}</span><span class="short" aria-hidden="true">${short}</span>`;
  if (has(friendState.friends)) return `<span class="stamp active friend-btn" title="Friend">${lbl('Friend', '★')}</span>`;
  if (has(friendState.incoming)) return `<button class="btn green sm friend-btn" data-befriend="${esc(p.id)}" title="Accept friend request">${lbl('Accept', '✓')}</button>`;
  if (has(friendState.outgoing)) return `<span class="muted small friend-btn" title="Friend request sent">${lbl('Sent', '…')}</span>`;
  return `<button class="btn ghost sm friend-btn" data-befriend="${esc(p.id)}" title="Add friend">${lbl('+ Friend', '+')}</button>`;
}

function openInvite() {
  const invitable = friendState.friends.filter((f) => !game.players.some((p) => p.id === f.id));
  const modal = openModal(`<p class="eyebrow">${esc(game.name)}</p><h2>Invite Friends</h2>
    ${!friendState.friends.length ? `<p class="muted">You don't have any friends added yet. Share the game code <b>${esc(game.code)}</b> so people can join!</p>`
      : !invitable.length ? '<p class="muted">All your friends are already in this game.</p>'
      : `<p class="muted small">Invited friends will see an invitation right at the top of My Games.</p>
        <label class="check-row" style="padding:4px 0"><input type="checkbox" id="all"><span>Select all</span></label>
        <div class="checklist" id="friendList">${invitable.map((f) => `<label><input type="checkbox" value="${esc(f.id)}"> ${esc(f.username)}</label>`).join('')}</div>
        <p class="error" id="err"></p>
        <button class="btn primary" id="sendInvites" disabled>Send invitations</button>`}`);
  const list = $('#friendList', modal);
  if (!list) return;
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
      closeModal();
      toast(sent ? `Sent ${sent} invitation${sent === 1 ? '' : 's'}` : 'They were already invited');
    } catch (err) { $('#err', modal).textContent = err.message; }
  };
}

function phaseStepperHTML() {
  const order = ['submissions', 'voting', 'active', 'ended'];
  const curIdx = game.phase === 'ready' ? 2 : order.indexOf(game.phase);
  const steps = ['1. Submit Tiles', '2. Vote on Card', '3. Play Week', '4. End & Reveal'];
  return `<ol class="phase-steps" aria-label="Game progress">${steps.map((label, i) => {
    const cls = i < curIdx ? 'done' : i === curIdx ? 'now' : '';
    return `<li class="${cls}">${i < curIdx ? '✓ ' : ''}${label}</li>`;
  }).join('')}</ol>`;
}

function boardGridHTML(order, squares, size, mode) {
  const lit = bingoPositions(order, squares, size);
  const reveal = game.revealAuthors;
  return `<div class="board${size === 3 ? ' size-3' : ''}" id="board">${order.map((tileId, pos) => {
    const isLine = lit.has(pos);
    if (tileId === null) {
      return `<div class="tile free${isLine ? ' bingo-line' : ''}" aria-label="Free space (Gold Star)" title="Free space — Gold Star!">
        ${goldStarSVG()}
        <span class="free-sub">Free</span>
      </div>`;
    }
    const tile = game.tilesById[tileId];
    const text = tile ? tile.text : '(tile)';
    const sq = squares ? squares[tileId] : null;
    const cls = ['tile', sq ? 'marked' : '', isLine ? 'bingo-line' : ''].filter(Boolean).join(' ');
    const meta = sq ? (sq.markedByName ? `by ${sq.markedByName}` : (sq.note ? sq.note : 'Caught!')) : '';
    return `<button type="button" class="${cls}" data-tile="${esc(tileId)}" data-mode="${esc(mode)}" title="${esc(text)}">
      ${sq ? '<span class="stamp-mark">★ Caught</span>' : ''}
      <span class="topic">${esc(text)}</span>
      ${meta ? `<span class="tile-meta">${esc(meta)}</span>` : ''}
      ${reveal && tile?.authorName ? `<span class="author-pill">By ${esc(tile.authorName)}</span>` : ''}
    </button>`;
  }).join('')}</div>`;
}

// ---------- Phase 1: Submissions ----------
function renderSubmissionsMain() {
  const others = game.players.filter((p) => p.id !== me.id);
  const limit = game.settings.submissionsPerPlayer;
  const timerHTML = game.submissionEndsAt
    ? `<span class="timer-pill">⏱ <span id="liveTimer">${fmtCountdown(game.submissionEndsAt)}</span></span>`
    : '<span class="timer-pill">GM closes manually</span>';

  const gmPickBingus = game.isGameGM && game.settings.bingusSelection === 'gm'
    ? `<div class="gm-box" style="margin-bottom:14px">
        <h4>🤡 Choose The Bingus for Week ${game.weekNumber}</h4>
        <div class="row" style="align-items:center">
          <div class="field" style="margin:0">
            <select id="gmBingusSelect">
              <option value="">— Pick a player —</option>
              ${game.players.map((p) => `<option value="${esc(p.id)}"${game.bingusId === p.id ? ' selected' : ''}>${esc(p.username)}</option>`).join('')}
            </select>
          </div>
          <button type="button" class="btn primary" id="saveBingus">Save Pick</button>
        </div>
      </div>` : '';

  const banner = `<div class="spotlight">
    <div>
      <b>Step 1: Submit Tiles for Each Player</b>
      <div class="small">Add up to <b>${limit}</b> things each player might be caught doing or saying. Everyone's tiles stay secret until voting!</div>
    </div>
    ${timerHTML}
  </div>`;

  const gmBar = game.isGameGM ? `<div class="gm-box">
    <div class="actions" style="justify-content:space-between">
      <div class="small">
        <b>Pool so far:</b> ${game.gmTileCount} GM tiles · ${game.totalPlayerSubmissions} player submissions
        ${game.submissionExpired ? ' · <span style="color:var(--danger);font-weight:700">Timer finished!</span>' : ''}
      </div>
      <div class="actions">
        ${game.submissionEndsAt ? '<button type="button" class="btn ghost sm" data-phase="extend_timer">+1 Hour</button>' : ''}
        <button type="button" class="btn primary sm" data-phase="start_voting" ${game.players.length < 2 ? 'disabled title="Need at least 2 players"' : ''}>Close Submissions &amp; Start Voting →</button>
      </div>
    </div>
  </div>` : '';

  if (limit <= 0) {
    return `${banner}${gmPickBingus}${gmBar}
      <p class="muted">Player submissions are turned off for this game — the Game Master is providing the tile pool. Waiting for players to join and voting to begin!</p>`;
  }

  if (!others.length) {
    return `${banner}${gmPickBingus}${gmBar}
      <div class="empty-invite">
        <h3>Waiting for more players!</h3>
        <p class="muted small">Invite friends or share the game code <b>${esc(game.code)}</b>. As soon as others join, you can submit up to ${limit} tiles for each of them.</p>
        <button class="btn primary invite-btn">Invite Friends</button>
      </div>`;
  }

  const cards = others.map((p) => {
    const mine = game.mySubmissionsByTarget[p.id] || [];
    const full = mine.length >= limit;
    return `<div class="submit-card">
      <header>
        <h4>For ${esc(p.username)}</h4>
        <span class="stamp ${full ? 'active' : 'submissions'}">${mine.length} / ${limit}</span>
      </header>
      ${mine.length ? `<ul class="submit-list">${mine.map((t) => `<li>
        <span>${esc(t.text)}</span>
        <button type="button" class="btn ghost sm" data-delsub="${esc(t.id)}" title="Delete">×</button>
      </li>`).join('')}</ul>` : '<p class="muted small" style="margin:0 0 10px">No tiles submitted for them yet.</p>'}
      ${!full ? `<form class="submit-form" data-target="${esc(p.id)}">
        <input type="text" maxlength="100" placeholder="Caught ${esc(p.username)} doing/saying…" required>
        <button class="btn green sm" type="submit">Add</button>
      </form>` : '<p class="small" style="margin:0;color:var(--clown-green-dark);font-weight:700">✓ All set for ' + esc(p.username) + '!</p>'}
    </div>`;
  }).join('');

  return `${banner}${gmPickBingus}${gmBar}<div class="submit-grid">${cards}</div>`;
}

// ---------- Phase 2: Weekly Card Voting ----------
function renderVotingMain() {
  const timerHTML = game.votingEndsAt
    ? `<span class="timer-pill">⏱ <span id="liveTimer">${fmtCountdown(game.votingEndsAt)}</span></span>`
    : '<span class="timer-pill">Ends when all vote</span>';

  const voters = game.players.filter((p) => !p.isBingus);
  const votedCount = voters.filter((p) => p.hasVoted).length;

  const bingusBanner = `<div class="spotlight bingus-banner">
    <div>
      <div style="font-size:19px;font-family:var(--heading);font-weight:700">🤡 ${esc(game.bingusName)} is THE BINGUS for Week ${game.weekNumber}!</div>
      <div class="small">${game.isBingus
        ? 'You are The Bingus! You can inspect the 3 candidate cards below while everyone else votes on which one will be your Weekly Card.'
        : `Vote for which of these 3 cards will become ${esc(game.bingusName)}'s Weekly Card! Tap any square to read it full-size or report it.`}</div>
    </div>
    ${timerHTML}
  </div>`;

  const gmBar = game.isGameGM ? `<div class="gm-box">
    <div class="actions" style="justify-content:space-between">
      <div class="small"><b>Votes cast:</b> ${votedCount} of ${voters.length} player${voters.length === 1 ? '' : 's'}</div>
      <div class="actions">
        ${game.votingEndsAt ? '<button type="button" class="btn ghost sm" data-phase="extend_timer">+1 Hour</button>' : ''}
        <button type="button" class="btn primary sm" data-phase="finalize_vote">Finalize Vote &amp; Lock Card →</button>
      </div>
    </div>
  </div>` : `<p class="muted small" style="margin:0 0 10px">Votes cast: <b>${votedCount} of ${voters.length}</b> · Voting finishes automatically once everyone votes.</p>`;

  const grid = `<div class="candidates-grid">${(game.candidates || []).map((cand, idx) => {
    const votes = game.voteCounts[idx] || 0;
    const isMine = game.myVote === idx;
    return `<div class="cand-box${isMine ? ' voted' : ''}">
      <div class="cand-head">
        <h3>${esc(cand.label)}</h3>
        <span class="stamp ${isMine ? 'active' : 'voting'}">${votes} vote${votes === 1 ? '' : 's'}</span>
      </div>
      <div class="cand-mini">${cand.order.map((tileId) => {
        if (tileId === null) return '<div class="c-free" title="Gold Star Free Space">★</div>';
        const tile = game.tilesById[tileId];
        const txt = tile ? tile.text : '';
        return `<button type="button" data-cand-tile="${esc(tileId)}" data-cand-label="${esc(cand.label)}" title="${esc(txt)}">${esc(txt)}</button>`;
      }).join('')}</div>
      ${!game.isBingus && game.isMember
        ? `<button type="button" class="btn ${isMine ? 'green' : 'primary'}" data-vote="${idx}">${isMine ? '✓ Your Vote' : `Vote for ${esc(cand.label)}`}</button>`
        : `<p class="muted small" style="margin:0;text-align:center">${game.isBingus ? 'View only (You are The Bingus)' : 'Spectating'}</p>`}
    </div>`;
  }).join('')}</div>`;

  return `${bingusBanner}${gmBar}${grid}`;
}

// ---------- Phase 3/4: Weekly Card Main ----------
function renderWeeklyMain() {
  const wc = game.weeklyCard;
  if (!wc) return '<p class="muted">No Weekly Card has been chosen yet.</p>';

  let topBanner = '';
  if (game.phase === 'ready') {
    topBanner = `<div class="spotlight">
      <div>
        <b>Weekly Card Locked In!</b>
        <div class="small">Play starts on <b>${fmtDateLong(game.start)}</b>. ${game.isGameGM ? 'You can also start early below.' : ''}</div>
      </div>
      ${game.isGameGM ? '<button type="button" class="btn green sm" data-phase="start_now">Start Week Now →</button>' : ''}
    </div>`;
  } else if (game.phase === 'ended') {
    const nextNote = game.settings.continueGame && game.settings.nextStart
      ? `Week ${game.weekNumber + 1} is scheduled to start automatically on <b>${fmtDateLong(game.settings.nextStart)}</b>.`
      : 'This game has finished and been saved to Past Games.';
    topBanner = `<div class="spotlight">
      <div>
        <b>🎉 Week ${game.weekNumber} Complete!</b>
        <div class="small">${nextNote}${game.revealAuthors ? ' Square authors are now revealed below!' : ''}</div>
      </div>
      ${game.isGameGM ? `<button type="button" class="btn primary sm" id="quickNextWeek">Start Week ${game.weekNumber + 1} →</button>` : ''}
    </div>`;
  } else if (game.isBingus) {
    topBanner = `<div class="spotlight bingus-banner">
      <div>
        <b>🤡 You are THE BINGUS this week!</b>
        <div class="small">Everyone else is hunting for these moments. You can view your card (and report unfair tiles), but only other players can stamp it!</div>
      </div>
      <span class="timer-pill">★ ${wc.bingos} Bingo${wc.bingos === 1 ? '' : 's'}</span>
    </div>`;
  } else {
    topBanner = `<div class="spotlight bingus-banner">
      <div>
        <b>🤡 Weekly Card for ${esc(game.bingusName)}</b>
        <div class="small">All non-Bingus players contribute together! Tap any square you catch ${esc(game.bingusName)} doing or saying.</div>
      </div>
      <span class="timer-pill">★ ${wc.bingos} Bingo${wc.bingos === 1 ? '' : 's'} · ${wc.markedCount} stamped</span>
    </div>`;
  }

  return `${topBanner}
    ${boardGridHTML(wc.order, wc.squares, 5, 'weekly')}
    <div class="legend">
      <span class="l-marked">Caught / Stamped</span>
      <span class="l-free">Gold Star Free Space</span>
      <span class="l-bingo">Completed Bingo Line</span>
    </div>`;
}

// ---------- Daily Cards Tab ----------
function renderDailyMain() {
  if (!game.settings.dailyEnabled) return '<p class="muted">Daily Cards are disabled for this game.</p>';
  const days = game.dailyDays || [];
  if (!days.length) {
    return `<div class="empty-invite">
      <h3>No Daily Cards Yet</h3>
      <p class="muted small">${game.players.length < 2
        ? 'Daily Cards require at least 2 players so everyone gets a card for someone else.'
        : game.phase === 'ready' ? `Daily Cards will begin on ${fmtDateLong(game.start)}!` : 'Daily Cards will appear once the week is live.'}</p>
    </div>`;
  }

  if (!selectedDay || !days.includes(selectedDay)) {
    selectedDay = days.includes(game.today) ? game.today : days[days.length - 1];
  }
  const dayData = game.dailyCards[selectedDay];
  const myCard = dayData?.myCard;
  const others = dayData?.otherCards || [];

  const dayPills = `<div class="day-pills" role="group" aria-label="Select day">${days.map((d) =>
    `<button type="button" data-day="${esc(d)}" aria-pressed="${d === selectedDay}">${fmtDate(d)}${d === game.today ? ' (Today)' : ''}</button>`
  ).join('')}</div>`;

  const mySection = myCard ? `
    <div class="spotlight">
      <div>
        <b>🎯 Daily Card for ${esc(myCard.targetName)}</b>
        <div class="small">${myCard.editable
          ? `Catch <b>${esc(myCard.targetName)}</b> doing or saying these today! Tap a square to stamp it.`
          : `Viewing your ${fmtDate(selectedDay)} Daily Card for <b>${esc(myCard.targetName)}</b> (read-only).`}</div>
      </div>
      <span class="timer-pill">★ ${myCard.bingos} Bingo${myCard.bingos === 1 ? '' : 's'}</span>
    </div>
    ${boardGridHTML(myCard.order, myCard.squares, myCard.size, 'daily')}
    <div class="legend">
      <span class="l-marked">Caught / Stamped</span>
      <span class="l-free">Gold Star Free Space</span>
      <span class="l-bingo">Completed Bingo Line</span>
    </div>` : '<p class="muted">You did not have a Daily Card for this day.</p>';

  const othersSection = others.length ? `<div style="margin-top:22px">
    <h3>Other Players' Daily Cards (${fmtDate(selectedDay)})</h3>
    <div class="others-grid">${others.map((c) => miniCardHTML(c, selectedDay)).join('')}</div>
  </div>` : (selectedDay === game.today && game.settings.secretDailyTargets && game.phase === 'active'
    ? '<p class="muted small" style="margin-top:16px">🤫 Other players\' Daily Card targets stay secret until today ends!</p>' : '');

  return `${dayPills}${mySection}${othersSection}`;
}

function miniCardHTML(card, dateStr) {
  const lit = bingoPositions(card.order, card.squares, card.size);
  return `<article class="paper other" style="padding:14px">
    <header>
      <b>${esc(card.ownerName)} → ${esc(card.targetName)}</b>
      ${starBadge(card.bingos)}
    </header>
    <div class="mini-board${card.size === 3 ? ' size-3' : ''}" data-mini-owner="${esc(card.ownerId)}" data-mini-day="${esc(dateStr)}">
      ${card.order.map((tileId, pos) => {
        if (tileId === null) return `<div class="free${lit.has(pos) ? ' bingo-line' : ''}" title="Gold Star Free Space">★</div>`;
        const tile = game.tilesById[tileId];
        const sq = card.squares?.[tileId];
        const cls = [sq ? 'marked' : '', lit.has(pos) ? 'bingo-line' : ''].filter(Boolean).join(' ');
        return `<button type="button" class="${cls}" data-mini-tile="${esc(tileId)}" title="${esc(tile?.text || '')}">${sq ? '★' : esc((tile?.text || '').slice(0, 18))}</button>`;
      }).join('')}
    </div>
    <p class="muted small" style="margin:6px 0 0">${card.markedCount} stamped</p>
  </article>`;
}

// ---------- Square Authors Reveal Tab ----------
function renderRevealMain() {
  const list = game.revealedTiles || [];
  if (!list.length) return '<p class="muted">No player-submitted tiles to reveal for this week.</p>';
  return `<h3>🎭 Who Submitted Each Square?</h3>
    <p class="muted small" style="margin-top:0">All player-submitted tiles for Week ${game.weekNumber} are now unmasked!</p>
    <ul class="list">${list.map((t) => `<li>
      <span><b>${esc(t.text)}</b><br><span class="muted small">For ${esc(t.targetName)}</span></span>
      <span class="stamp bingus">Added by ${esc(t.authorName)}</span>
    </li>`).join('')}</ul>`;
}

// ---------- GM Controls & Anonymous Reports Tab ----------
function renderGMTabMain() {
  const openReps = (game.reports || []).filter((r) => r.status === 'open');
  const pastReps = (game.reports || []).filter((r) => r.status !== 'open');
  const nextDefault = game.settings.nextStart || addDaysIso(game.start, 7);

  return `
    <div class="gm-box">
      <h4>⚑ Anonymous Tile Reports ${openReps.length ? `<span class="stamp danger">${openReps.length} open</span>` : '<span class="stamp active">All clear</span>'}</h4>
      <p class="muted small" style="margin-top:0">Reports are completely anonymous. Removing a tile replaces it cleanly on any board where it appears.</p>
      ${openReps.length ? openReps.map((r) => `<div class="report-item">
        <div><b>“${esc(r.tileText)}”</b> <span class="stamp ${esc(r.context)}">${esc(r.context)}</span></div>
        ${r.reason ? `<p class="small" style="margin:4px 0">Reason: ${esc(r.reason)}</p>` : '<p class="muted small" style="margin:4px 0">No reason given.</p>'}
        <div class="actions" style="margin-top:8px">
          <button type="button" class="btn danger sm" data-gm-remtile="${esc(r.tileId)}" data-gm-remtext="${esc(r.tileText)}">Remove Tile from Game</button>
          <button type="button" class="btn ghost sm" data-gm-dismiss="${esc(r.id)}">Dismiss Report</button>
        </div>
      </div>`).join('') : '<p class="muted small" style="margin:0">No open reports.</p>'}
      ${pastReps.length ? `<details style="margin-top:10px"><summary class="small muted" style="cursor:pointer">Past handled reports (${pastReps.length})</summary>
        ${pastReps.map((r) => `<div class="report-item resolved" style="margin-top:6px"><b>“${esc(r.tileText)}”</b> — ${esc(r.status)}</div>`).join('')}</details>` : ''}
    </div>

    <div class="gm-box">
      <h4>➕ Add Game Master Tiles (Unlimited)</h4>
      <form id="gmAddTileForm">
        <div class="row">
          <div class="field" style="flex:1 1 200px">
            <label for="gmTarget">Target player</label>
            <select id="gmTarget">
              <option value="">General (Anyone / All cards)</option>
              ${game.players.map((p) => `<option value="${esc(p.id)}">Specifically for ${esc(p.username)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="field">
          <label for="gmTileLines">Tiles (one per line)</label>
          <textarea id="gmTileLines" rows="3" placeholder="Says 'Let's circle back'&#10;Shows up with iced coffee" required></textarea>
        </div>
        <button class="btn primary sm" type="submit">Add Tiles to Game Pool</button>
      </form>
    </div>

    <div class="gm-box">
      <h4>🗓 Week Controls &amp; Settings</h4>
      <form id="gmSettingsForm">
        <label class="check-row"><input type="checkbox" id="sCont" ${game.settings.continueGame ? 'checked' : ''}><span>Continue game next week automatically</span></label>
        <div class="row" style="margin:8px 0">
          <div class="field" style="max-width:240px;margin:0">
            <label for="sNextStart">Next week's start date</label>
            <input type="date" id="sNextStart" value="${esc(nextDefault)}">
          </div>
          <div class="field" style="max-width:200px;margin:0">
            <label for="sSubLimit">Submissions per player</label>
            <input type="number" id="sSubLimit" min="0" max="15" value="${game.settings.submissionsPerPlayer}">
          </div>
        </div>
        <label class="check-row"><input type="checkbox" id="sReveal" ${game.settings.revealSquaresAtEnd ? 'checked' : ''}><span>Reveal Squares at the end</span></label>
        <label class="check-row"><input type="checkbox" id="sAnonStamps" ${game.settings.anonymousStampsDuringPlay ? 'checked' : ''}><span>Hide who stamped Weekly squares until end</span></label>
        <label class="check-row"><input type="checkbox" id="sSecretDaily" ${game.settings.secretDailyTargets ? 'checked' : ''}><span>Keep Daily Card targets secret until day ends</span></label>
        <label class="check-row"><input type="checkbox" id="sAllowRep" ${game.settings.allowReports ? 'checked' : ''}><span>Allow anonymous tile reporting</span></label>
        <div class="actions" style="margin-top:10px">
          <button class="btn primary sm" type="submit">Save Settings</button>
        </div>
      </form>
      <hr style="border:0;border-top:1px dashed var(--paper-edge);margin:14px 0">
      <div class="actions">
        ${game.phase === 'submissions' ? `<button type="button" class="btn green sm" data-phase="start_voting" ${game.players.length < 2 ? 'disabled' : ''}>Start Voting Now</button>` : ''}
        ${game.phase === 'voting' ? '<button type="button" class="btn green sm" data-phase="finalize_vote">Finalize Vote Now</button>' : ''}
        ${game.phase === 'ready' ? '<button type="button" class="btn green sm" data-phase="start_now">Start Week Early</button>' : ''}
        ${game.phase !== 'ended' ? '<button type="button" class="btn danger sm" data-phase="end_week">End Week Now</button>' : ''}
        <button type="button" class="btn blue sm" id="openContinueModal">Start Next Week (Set Date)…</button>
      </div>
    </div>

    <div class="gm-box">
      <h4>🗑 Manage / Remove Any Game Tile (${(game.gmPool || []).length})</h4>
      <div class="field"><input type="search" id="gmPoolFilter" placeholder="Filter tiles in this game…"></div>
      <ul class="list" id="gmPoolList">${(game.gmPool || []).map((t) => `<li data-search="${esc((t.text + ' ' + t.targetName).toLowerCase())}">
        <span><b>${esc(t.text)}</b><br><span class="muted small">${esc(t.targetName)} · ${esc(t.source)}</span></span>
        <button type="button" class="btn danger sm" data-gm-remtile="${esc(t.id)}" data-gm-remtext="${esc(t.text)}">Remove</button>
      </li>`).join('')}</ul>
    </div>`;
}

function openContinueWeekModal() {
  const defStart = game.settings.nextStart || addDaysIso(game.start, 7);
  const defEnd = addDaysIso(defStart, game.spanDays || 4);
  const modal = openModal(`
    <p class="eyebrow">Continue Game</p>
    <h2>Start Week ${game.weekNumber + 1}</h2>
    <p class="muted small">Week ${game.weekNumber} will be saved to Past Games, all players stay in the game, and fresh submissions &amp; a new Bingus rotation begin!</p>
    <form id="contForm">
      <div class="row">
        <div class="field"><label for="nwStart">Week ${game.weekNumber + 1} Start Date</label><input type="date" id="nwStart" value="${esc(defStart)}" required></div>
        <div class="field"><label for="nwEnd">Week ${game.weekNumber + 1} End Date</label><input type="date" id="nwEnd" value="${esc(defEnd)}" required></div>
      </div>
      <p class="error" id="err"></p>
      <div class="actions">
        <button class="btn primary" type="submit">🎪 Start Week ${game.weekNumber + 1}</button>
        <button type="button" class="btn ghost" id="cancelNw">Cancel</button>
      </div>
    </form>
  `);
  $('#nwStart', modal).onchange = () => {
    const s = $('#nwStart', modal).value;
    if (s) $('#nwEnd', modal).value = addDaysIso(s, game.spanDays || 4);
  };
  $('#cancelNw', modal).onclick = closeModal;
  $('#contForm', modal).onsubmit = async (e) => {
    e.preventDefault();
    try {
      ({ game } = await api(`/games/${game.id}/phase`, {
        method: 'POST',
        body: { action: 'next_week', start: $('#nwStart', modal).value, end: $('#nwEnd', modal).value },
      }));
      gameTab = 'main';
      selectedDay = null;
      closeModal();
      drawGame();
      toast(`🎪 Week ${game.weekNumber} has begun!`);
    } catch (err) { $('#err', modal).textContent = err.message; }
  };
}

// ---------- Main Draw ----------
function drawGame() {
  const canDelete = game.creatorId === me.id || me.isMaster;
  const isBoardPhase = ['ready', 'active', 'ended'].includes(game.phase);
  if (!isBoardPhase && (gameTab === 'daily' || gameTab === 'reveal')) gameTab = 'main';
  if (!game.isGameGM && gameTab === 'gm') gameTab = 'main';
  if (gameTab === 'reveal' && !game.revealAuthors) gameTab = 'main';

  const modeTabs = [];
  if (game.phase === 'submissions') modeTabs.push(['main', 'Submit Tiles']);
  else if (game.phase === 'voting') modeTabs.push(['main', 'Vote on Card']);
  else modeTabs.push(['main', `Weekly Card (${game.bingusName || 'Bingus'})`]);

  if (isBoardPhase && game.settings.dailyEnabled) modeTabs.push(['daily', 'Daily Cards']);
  if (game.phase === 'ended' && game.revealAuthors) modeTabs.push(['reveal', '🎭 Reveal Authors']);
  if (game.isGameGM) {
    modeTabs.push(['gm', `GM Controls${game.openReportCount ? ` (${game.openReportCount})` : ''}`]);
  }

  let bodyHTML = '';
  if (gameTab === 'gm') bodyHTML = renderGMTabMain();
  else if (gameTab === 'daily') bodyHTML = renderDailyMain();
  else if (gameTab === 'reveal') bodyHTML = renderRevealMain();
  else if (game.phase === 'submissions') bodyHTML = renderSubmissionsMain();
  else if (game.phase === 'voting') bodyHTML = renderVotingMain();
  else bodyHTML = renderWeeklyMain();

  const ranked = [...game.players].sort((a, b) => b.dailyBingos - a.dailyBingos || b.dailyMarked - a.dailyMarked || a.username.localeCompare(b.username));

  app.innerHTML = `<div class="game-layout">
    <section class="paper">
      <div class="game-head">
        <div>
          <h2>${esc(game.name)} <span class="muted small" style="font-weight:600">· Week ${game.weekNumber}</span></h2>
          <div class="muted small">
            <span class="stamp ${esc(game.phase)}">${esc(phaseLabel(game.phase))}</span>
            &nbsp;${fmtDate(game.start)} – ${fmtDate(game.end)}
            ${game.settings.continueGame ? ' · Repeats weekly' : ''}
          </div>
        </div>
        <div class="actions">
          ${game.isMember && !canDelete ? '<button class="btn ghost sm" id="leave">Leave</button>' : ''}
          ${canDelete ? '<button class="btn danger sm" id="delete">Delete Game</button>' : ''}
        </div>
      </div>

      ${phaseStepperHTML()}

      ${modeTabs.length > 1 ? `<div class="mode-bar">
        <div class="seg" role="group" aria-label="Game view">
          ${modeTabs.map(([k, lbl]) => `<button type="button" data-gtab="${k}" aria-pressed="${gameTab === k}">${esc(lbl)}</button>`).join('')}
        </div>
      </div>` : ''}

      <div id="gameStage">${bodyHTML}</div>
    </section>

    <aside>
      <div class="paper">
        <h3>Game Code</h3>
        <div class="code-box"><code>${esc(game.code)}</code><button class="btn sm primary" id="copy">Copy</button></div>
        <p class="muted small" style="margin:6px 0 10px">Share so friends can join this troupe.</p>
        ${game.isMember && (game.phase !== 'ended' || game.settings.continueGame) ? '<button class="btn green sm invite-btn">Invite Friends</button>' : ''}
      </div>

      <div class="paper">
        <h3>Players (${game.players.length})</h3>
        <ul class="players">${ranked.map((p, i) => `<li class="${p.id === me.id ? 'me' : ''}">
          <span class="rank">${i + 1}</span>
          <span class="pname" title="${esc(p.username)}">
            ${esc(p.username)}${p.id === me.id ? ' (you)' : ''}
            ${p.isBingus ? '<span class="stamp bingus" style="font-size:10px;padding:0 6px;margin-left:4px">Bingus</span>' : ''}
            ${p.isGameGM ? '<span class="stamp" style="font-size:10px;padding:0 6px;margin-left:4px">GM</span>' : ''}
            <small>${game.phase === 'submissions'
              ? `${p.submittedCount} tile${p.submittedCount === 1 ? '' : 's'} submitted`
              : game.phase === 'voting'
                ? (p.isBingus ? 'The Bingus' : p.hasVoted ? '✓ Voted' : 'Waiting to vote…')
                : `${p.dailyMarked} daily squares caught`}</small>
          </span>
          ${isBoardPhase && game.settings.dailyEnabled ? starBadge(p.dailyBingos) : ''}
          ${game.isMember && p.id !== me.id ? friendButton(p) : ''}
        </li>`).join('')}</ul>
      </div>
    </aside>
  </div>`;

  wireGameEvents();
}

function wireGameEvents() {
  // Mode tabs
  app.querySelectorAll('[data-gtab]').forEach((b) => (b.onclick = () => { gameTab = b.dataset.gtab; drawGame(); }));
  // Day pills
  app.querySelectorAll('[data-day]').forEach((b) => (b.onclick = () => { selectedDay = b.dataset.day; drawGame(); }));

  // Weekly & Daily board clicks
  app.querySelectorAll('#board .tile[data-tile]').forEach((t) => {
    t.onclick = () => {
      if (t.dataset.mode === 'weekly') openWeeklyTileModal(t.dataset.tile);
      else if (t.dataset.mode === 'daily') {
        const myCard = game.dailyCards[selectedDay]?.myCard;
        if (myCard) openDailyTileModal(myCard, selectedDay, t.dataset.tile);
      }
    };
  });

  // Mini daily cards clicks (other players' daily cards)
  app.querySelectorAll('.mini-board button[data-mini-tile]').forEach((b) => {
    b.onclick = () => {
      const board = b.closest('.mini-board');
      const day = board.dataset.miniDay;
      const ownerId = board.dataset.miniOwner;
      const card = (game.dailyCards[day]?.otherCards || []).find((c) => c.ownerId === ownerId);
      if (card) openDailyTileModal(card, day, b.dataset.miniTile);
    };
  });

  // Candidate card tile preview + voting
  app.querySelectorAll('[data-cand-tile]').forEach((b) => {
    b.onclick = () => openCandidateTileModal(b.dataset.candLabel, b.dataset.candTile);
  });
  app.querySelectorAll('[data-vote]').forEach((b) => {
    b.onclick = async () => {
      try {
        ({ game } = await api(`/games/${game.id}/vote`, { method: 'POST', body: { candidateId: Number(b.dataset.vote) } }));
        drawGame();
        toast(game.phase === 'voting' ? 'Vote recorded!' : 'Vote complete! Weekly Card locked in!');
      } catch (err) { toast(err.message); }
    };
  });

  // Player submissions
  app.querySelectorAll('form.submit-form').forEach((form) => {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const targetId = form.dataset.target;
      const input = $('input', form);
      try {
        ({ game } = await api(`/games/${game.id}/submissions`, {
          method: 'POST',
          body: { targetUserId: targetId, text: input.value },
        }));
        drawGame();
        $(`form.submit-form[data-target="${CSS.escape(targetId)}"] input`)?.focus();
        toast('Tile submitted!');
      } catch (err) { toast(err.message); }
    };
  });
  app.querySelectorAll('[data-delsub]').forEach((b) => {
    b.onclick = async () => {
      try {
        ({ game } = await api(`/games/${game.id}/submissions/${encodeURIComponent(b.dataset.delsub)}`, { method: 'DELETE' }));
        drawGame();
        toast('Submission removed');
      } catch (err) { toast(err.message); }
    };
  });

  // GM pick Bingus
  $('#saveBingus') && ($('#saveBingus').onclick = async () => {
    try {
      ({ game } = await api(`/games/${game.id}/bingus`, { method: 'POST', body: { userId: $('#gmBingusSelect').value } }));
      drawGame();
      toast('Bingus selection saved');
    } catch (err) { toast(err.message); }
  });

  // GM phase buttons
  app.querySelectorAll('[data-phase]').forEach((b) => {
    b.onclick = async () => {
      const action = b.dataset.phase;
      if (action === 'end_week' && !confirm('End this week now and archive results?')) return;
      try {
        const body = { action };
        if (action === 'start_voting' && $('#gmBingusSelect')) body.bingusId = $('#gmBingusSelect').value || undefined;
        ({ game } = await api(`/games/${game.id}/phase`, { method: 'POST', body }));
        if (action === 'start_voting' || action === 'finalize_vote' || action === 'start_now') gameTab = 'main';
        drawGame();
        toast('Updated!');
      } catch (err) { toast(err.message); }
    };
  });

  // Quick next week & continue modal
  $('#quickNextWeek') && ($('#quickNextWeek').onclick = openContinueWeekModal);
  $('#openContinueModal') && ($('#openContinueModal').onclick = openContinueWeekModal);

  // GM add tiles form
  $('#gmAddTileForm') && ($('#gmAddTileForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const { game: updated, added } = await api(`/games/${game.id}/submissions`, {
        method: 'POST',
        body: {
          asGM: true,
          targetUserId: $('#gmTarget').value || null,
          texts: $('#gmTileLines').value.split('\n'),
        },
      });
      game = updated;
      drawGame();
      toast(`Added ${added} GM tile${added === 1 ? '' : 's'}!`);
    } catch (err) { toast(err.message); }
  });

  // GM settings form
  $('#gmSettingsForm') && ($('#gmSettingsForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      ({ game } = await api(`/games/${game.id}/settings`, {
        method: 'POST',
        body: {
          continueGame: $('#sCont').checked,
          nextStart: $('#sCont').checked ? $('#sNextStart').value : null,
          submissionsPerPlayer: Number($('#sSubLimit').value),
          revealSquaresAtEnd: $('#sReveal').checked,
          anonymousStampsDuringPlay: $('#sAnonStamps').checked,
          secretDailyTargets: $('#sSecretDaily').checked,
          allowReports: $('#sAllowRep').checked,
        },
      }));
      drawGame();
      toast('Settings saved');
    } catch (err) { toast(err.message); }
  });

  // GM remove tile & dismiss reports
  app.querySelectorAll('[data-gm-remtile]').forEach((b) => {
    b.onclick = () => gmRemoveTile(b.dataset.gmRemtile, b.dataset.gmRemtext);
  });
  app.querySelectorAll('[data-gm-dismiss]').forEach((b) => {
    b.onclick = async () => {
      try {
        ({ game } = await api(`/games/${game.id}/reports/${encodeURIComponent(b.dataset.gmDismiss)}/dismiss`, { method: 'POST' }));
        drawGame();
        toast('Report dismissed');
      } catch (err) { toast(err.message); }
    };
  });

  // GM pool filter
  $('#gmPoolFilter') && ($('#gmPoolFilter').oninput = (e) => {
    const q = e.target.value.trim().toLowerCase();
    app.querySelectorAll('#gmPoolList li').forEach((li) => { li.hidden = q && !li.dataset.search.includes(q); });
  });

  // Sidebar & global game actions
  app.querySelectorAll('.invite-btn').forEach((b) => (b.onclick = openInvite));
  app.querySelectorAll('[data-befriend]').forEach((b) => {
    b.onclick = async () => {
      try {
        const { status } = await api('/friends/' + b.dataset.befriend, { method: 'POST' });
        friendState = await loadFriends();
        drawGame();
        toast(status === 'friends' ? "You're now friends!" : 'Friend request sent');
      } catch (err) { toast(err.message); }
    };
  });
  $('#copy') && ($('#copy').onclick = () => navigator.clipboard?.writeText(game.code).then(() => toast('Code copied!'), () => toast(game.code)));
  $('#leave') && ($('#leave').onclick = async () => {
    if (!confirm('Leave this game?')) return;
    try { await api(`/games/${game.id}/leave`, { method: 'POST' }); location.hash = '#/'; }
    catch (err) { toast(err.message); }
  });
  $('#delete') && ($('#delete').onclick = async () => {
    if (!confirm(`Delete "${game.name}" for everyone? This cannot be undone.`)) return;
    try { await api(`/games/${game.id}`, { method: 'DELETE' }); toast('Game deleted'); location.hash = '#/'; }
    catch (err) { toast(err.message); }
  });
}
