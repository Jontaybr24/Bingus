// Friends tab: incoming requests, friends list, and outgoing requests.
'use strict';

function renderFriends(panel, fr) {
  const row = (u, buttons) => `<li><span>${esc(u.username)}</span>${buttons}</li>`;
  panel.innerHTML = `<h2>Friends</h2>
    <p class="muted small">Add friends from the Players list inside any game you share. Friends can invite each other to new Bingus games.</p>
    ${fr.incoming.length ? `<h3>Friend requests</h3><ul class="list" style="margin-bottom:18px">${fr.incoming.map((u) => row(u,
      `<button class="btn green sm" data-accept="${esc(u.id)}">Accept</button><button class="btn ghost sm" data-drop="${esc(u.id)}">Decline</button>`)).join('')}</ul>` : ''}
    <h3>Your friends</h3>
    ${fr.friends.length ? `<ul class="list">${fr.friends.map((u) => row(u, `<button class="btn ghost sm" data-drop="${esc(u.id)}" data-confirm="Remove ${esc(u.username)} from your friends?">Remove</button>`)).join('')}</ul>`
      : '<p class="muted">No friends yet.</p>'}
    ${fr.outgoing.length ? `<h3 style="margin-top:18px">Waiting on</h3><ul class="list">${fr.outgoing.map((u) => row(u, `<button class="btn ghost sm" data-drop="${esc(u.id)}">Cancel request</button>`)).join('')}</ul>` : ''}`;
  panel.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    try {
      if (b.dataset.accept) await api(`/friends/${b.dataset.accept}/accept`, { method: 'POST' });
      else if (b.dataset.drop) {
        if (b.dataset.confirm && !confirm(b.dataset.confirm)) return;
        await api('/friends/' + b.dataset.drop, { method: 'DELETE' });
      } else return;
      renderLobby('friends');
    } catch (err) { toast(err.message); }
  };
}
