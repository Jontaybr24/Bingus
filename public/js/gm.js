// The Global Game Master screen: shared Bingus tile pool and Players list (only Master resets passwords).
'use strict';

async function renderGM() {
  const [{ tiles }, { users }] = await Promise.all([api('/tiles'), api('/users')]);
  app.innerHTML = `<div class="gm-grid">
    <section class="paper">
      <h2>Shared Bingus Tile Pool</h2>
      <p class="muted small">These starter tiles can be picked when creating any new Bingus game. Removing one does not change games already in progress.</p>
      <form id="tileForm" class="row" style="align-items:flex-end;margin-bottom:12px">
        <div class="field" style="margin:0;flex:1 1 240px">
          <label for="tileText">New tile</label>
          <input type="text" id="tileText" maxlength="100" placeholder="Says 'Wait, what did I miss?'" required>
        </div>
        <button class="btn primary" type="submit">Add</button>
      </form>
      <p class="error" id="tileErr"></p>
      <p class="muted small">${tiles.length} starter tile${tiles.length === 1 ? '' : 's'}</p>
      <ul class="list">${tiles.map((t) => `<li>
        <span>${esc(t.text)}</span>
        <button class="btn danger sm" data-del="${esc(t.id)}">Remove</button>
      </li>`).join('')}</ul>
    </section>

    <section class="paper">
      <h2>Players</h2>
      <p class="muted small">Game Masters can promote players to GM and manage the shared tile pool.${me.isMaster ? ' As Master, you alone can reset passwords, demote GMs, and remove accounts.' : ''}</p>
      <ul class="list user-list">${users.map((u) => `<li>
        <span>${esc(u.username)} ${u.isMaster ? '<span class="stamp bingus">Master</span>' : u.isGM ? '<span class="stamp upcoming">GM</span>' : ''}</span>
        ${!u.isGM ? `<button class="btn sm primary" data-promote="${esc(u.id)}">Make GM</button>` : ''}
        ${me.isMaster ? `<button class="btn ghost sm" data-resetpw="${esc(u.id)}" data-name="${esc(u.username)}">Reset password</button>` : ''}
        ${me.isMaster && u.isGM && !u.isMaster ? `<button class="btn ghost sm" data-demote="${esc(u.id)}" title="Back to player">Demote</button>` : ''}
        ${me.isMaster && !u.isMaster ? `<button class="btn danger sm" data-remove="${esc(u.id)}" data-name="${esc(u.username)}">Remove</button>` : ''}
      </li>`).join('')}</ul>
    </section>
  </div>`;

  $('#tileForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      await api('/tiles', { method: 'POST', body: { text: $('#tileText').value } });
      renderGM();
    } catch (err) { $('#tileErr').textContent = err.message; }
  };

  app.onclick = async (e) => {
    if (location.hash !== '#/gm') return;
    const b = e.target.closest('button'); if (!b) return;
    try {
      if (b.dataset.del) await api('/tiles/' + b.dataset.del, { method: 'DELETE' });
      else if (b.dataset.promote) await api(`/users/${b.dataset.promote}/promote`, { method: 'POST' });
      else if (b.dataset.resetpw) { openResetPassword(b.dataset.resetpw, b.dataset.name); return; }
      else if (b.dataset.demote) await api(`/users/${b.dataset.demote}/demote`, { method: 'POST' });
      else if (b.dataset.remove) {
        if (!confirm(`Remove ${b.dataset.name}'s account from Bingus?`)) return;
        await api('/users/' + b.dataset.remove, { method: 'DELETE' });
      } else return;
      renderGM();
    } catch (err) { toast(err.message); }
  };
}
