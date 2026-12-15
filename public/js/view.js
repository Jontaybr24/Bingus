// My Games tab: pending invitations and active/upcoming/continuing game tickets.
'use strict';

async function renderView(panel, invites = []) {
  panel.innerHTML = '<p class="muted">Opening the circus tent…</p>';
  const { games } = await api('/games');

  const inviteHTML = invites.length ? `<div class="invite-strip"><h3>Game Invitations</h3><ul class="list">${invites.map((i) => `<li>
      <span><b>${esc(i.name)}</b> <span class="muted small">Week ${i.weekNumber} · from ${esc(i.from)} · ${fmtDate(i.start)} – ${fmtDate(i.end)} · ${i.playerCount} player${i.playerCount === 1 ? '' : 's'}</span></span>
      <button class="btn green sm" data-join="${esc(i.gameId)}">Join</button>
      <button class="btn ghost sm" data-decline="${esc(i.gameId)}">Decline</button>
    </li>`).join('')}</ul></div>` : '';

  panel.onclick = async (e) => {
    const b = e.target.closest('button[data-join], button[data-decline]'); if (!b) return;
    try {
      if (b.dataset.join) { await api(`/invites/${b.dataset.join}/accept`, { method: 'POST' }); location.hash = '#/game/' + b.dataset.join; }
      else { await api('/invites/' + b.dataset.decline, { method: 'DELETE' }); renderLobby('view'); }
    } catch (err) { toast(err.message); }
  };

  if (!games.length) {
    panel.innerHTML = `${inviteHTML}<h2>Your Games</h2>
      <p class="muted">You aren't in any games yet. <a href="#/create">Create a game</a> or <a href="#/join">join with a code</a>!</p>`;
    return;
  }

  panel.innerHTML = `${inviteHTML}<h2>${me.isMaster ? 'All Games' : 'Your Games'}</h2>
    <div class="catalog">${games.map((g) => `
      <button class="card-entry" data-id="${esc(g.id)}">
        <div class="name">${esc(g.name)} <span class="muted small" style="font-weight:600">· Wk ${g.weekNumber}</span></div>
        <div class="meta">
          <span class="stamp ${esc(g.phase)}">${esc(phaseLabel(g.phase))}</span>
          ${g.continueGame ? '<span class="stamp" style="color:var(--clown-blue);border-color:var(--clown-blue)">Weekly</span>' : ''}
          ${g.openReports ? `<span class="stamp danger">${g.openReports} report${g.openReports === 1 ? '' : 's'}</span>` : ''}
        </div>
        <div class="meta">${fmtDate(g.start)} – ${fmtDate(g.end)} · ${g.playerCount} player${g.playerCount === 1 ? '' : 's'}</div>
        <div class="meta">${g.bingusName ? `🤡 Bingus: <b>${esc(g.bingusName)}</b>` : '🤡 Bingus not chosen yet'}${g.weeklyBingos ? ` · ★ ${g.weeklyBingos} weekly` : ''}</div>
      </button>`).join('')}</div>`;
  panel.querySelectorAll('[data-id]').forEach((b) => (b.onclick = () => (location.hash = '#/game/' + b.dataset.id)));
}
