// The View games tab: invitations and the list of games.
'use strict';

async function renderView(panel, invites = []) {
  panel.innerHTML = '<p class="muted">Pulling the catalogue drawer…</p>';
  const { games } = await api('/games');
  const inviteHTML = invites.length ? `<div class="invite-strip"><h3>Invitations</h3><ul class="list">${invites.map((i) => `<li>
      <span><b>${esc(i.name)}</b> <span class="muted small">from ${esc(i.from)} · ${fmtDate(i.start)} – ${fmtDate(i.end)} · ${i.playerCount} reader${i.playerCount === 1 ? '' : 's'}</span></span>
      <button class="btn green sm" data-join="${esc(i.gameId)}">Join</button><button class="btn ghost sm" data-decline="${esc(i.gameId)}">Decline</button>
    </li>`).join('')}</ul></div>` : '';
  panel.onclick = async (e) => {
    const b = e.target.closest('button[data-join], button[data-decline]'); if (!b) return;
    try {
      if (b.dataset.join) { await api(`/invites/${b.dataset.join}/accept`, { method: 'POST' }); location.hash = '#/game/' + b.dataset.join; }
      else { await api('/invites/' + b.dataset.decline, { method: 'DELETE' }); renderLobby('view'); }
    } catch (err) { toast(err.message); }
  };
  if (!games.length) {
    panel.innerHTML = `${inviteHTML}<h2>Your games</h2><p class="muted">You aren't in any games yet. <a href="#/create">Create one</a> or <a href="#/join">join with a code</a>.</p>`;
    return;
  }
  panel.innerHTML = `${inviteHTML}<h2>${me.isMaster ? 'All games' : 'Your games'}</h2><div class="catalog">${games.map((g) => `
    <button class="card-entry" data-id="${esc(g.id)}">
      <div class="name">${esc(g.name)}</div>
      <div class="meta"><span class="stamp ${g.status}">${g.status}</span> &nbsp;${fmtDate(g.start)} – ${fmtDate(g.end)}</div>
      <div class="meta">${g.playerCount} reader${g.playerCount === 1 ? '' : 's'}${g.isMember ? ` · your shelves: ${g.myShelves}` : ' · not playing'}</div>
    </button>`).join('')}</div>`;
  panel.querySelectorAll('[data-id]').forEach((b) => (b.onclick = () => (location.hash = '#/game/' + b.dataset.id)));
}
