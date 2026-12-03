// The Gamemaster screen: the tile library and the readers list.
'use strict';

// ---------- gamemaster ----------
async function renderGM() {
  const [{ tiles }, { users }] = await Promise.all([api('/tiles'), api('/users')]);
  app.innerHTML = `<div class="gm-grid">
    <section class="paper">
      <h2>Tile library</h2>
      <p class="muted small">These are the tiles players can choose from when creating a game. Removing one doesn't change games already made.</p>
      <form id="tileForm" class="row" style="align-items:flex-end;margin-bottom:12px">
        <div class="field" style="margin:0;flex:1 1 240px"><label for="tileText">New tile</label><input type="text" id="tileText" maxlength="80" placeholder="A book with a train on the cover" required></div>
        <button class="btn primary" type="submit">Add</button>
      </form>
      <p class="error" id="tileErr"></p>
      <p class="muted small">${tiles.length} tiles</p>
      <ul class="list">${tiles.map((t) => `<li><span>${esc(t.text)}</span><button class="btn danger sm" data-del="${esc(t.id)}">Remove</button></li>`).join('')}</ul>
    </section>
    <section class="paper">
      <h2>Readers</h2>
      <p class="muted small">GMs can promote readers to GM. Keepers can also reset the passwords of readers and GMs.${me.isMaster ? ' As master you alone can make Keepers, demote, remove accounts, and reset Keeper passwords.' : ''}</p>
      <ul class="list readers">${users.map((u) => `<li><span>${esc(u.username)} ${u.isMaster ? '<span class="stamp active">Master</span>' : u.isKeeper ? '<span class="stamp keeper">Keeper</span>' : u.isGM ? '<span class="stamp upcoming">GM</span>' : ''}</span>
        ${!u.isGM ? `<button class="btn sm" data-promote="${esc(u.id)}">Make GM</button>` : ''}
        ${me.isMaster && !u.isKeeper ? `<button class="btn sm" data-keeper="${esc(u.id)}">Make Keeper</button>` : ''}
        ${me.isKeeper && (!u.isKeeper || me.isMaster) ? `<button class="btn ghost sm" data-resetpw="${esc(u.id)}" data-name="${esc(u.username)}">Reset password</button>` : ''}
        ${me.isMaster && u.isGM && !u.isMaster ? `<button class="btn ghost sm" data-demote="${esc(u.id)}" title="${u.isKeeper ? 'Back to GM' : 'Back to reader'}">Demote</button>` : ''}
        ${me.isMaster && !u.isMaster ? `<button class="btn danger sm" data-remove="${esc(u.id)}" data-name="${esc(u.username)}">Remove</button>` : ''}
      </li>`).join('')}</ul>
    </section>
  </div>`;
  $('#tileForm').onsubmit = async (e) => {
    e.preventDefault();
    try { await api('/tiles', { method: 'POST', body: { text: $('#tileText').value } }); renderGM(); }
    catch (err) { $('#tileErr').textContent = err.message; }
  };
  app.onclick = async (e) => {
    if (location.hash !== '#/gm') return;
    const b = e.target.closest('button'); if (!b) return;
    try {
      if (b.dataset.del) await api('/tiles/' + b.dataset.del, { method: 'DELETE' });
      else if (b.dataset.promote) await api(`/users/${b.dataset.promote}/promote`, { method: 'POST' });
      else if (b.dataset.keeper) await api(`/users/${b.dataset.keeper}/keeper`, { method: 'POST' });
      else if (b.dataset.resetpw) { openResetPassword(b.dataset.resetpw, b.dataset.name); return; }
      else if (b.dataset.demote) await api(`/users/${b.dataset.demote}/demote`, { method: 'POST' });
      else if (b.dataset.remove) {
        if (!confirm(`Remove ${b.dataset.name}'s account and their cards in every game?`)) return;
        await api('/users/' + b.dataset.remove, { method: 'DELETE' });
      } else return;
      renderGM();
    } catch (err) { toast(err.message); }
  };
}
