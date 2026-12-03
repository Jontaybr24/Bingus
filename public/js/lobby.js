// The lobby: the tab bar, and which tab is open.
'use strict';

// ---------- lobby: create / join / view ----------
async function renderLobby(tab) {
  const [fr, { invites }] = await Promise.all([loadFriends(), api('/invites').catch(() => ({ invites: [] }))]);
  const badge = (n) => (n ? `<span class="badge">${n}</span>` : '');
  const tabs = [['view', 'View games', badge(invites.length)], ['create', 'Create a game', ''], ['join', 'Join a game', ''], ['friends', 'Friends', badge(fr.incoming.length)], ['library', 'Library', '']];
  app.innerHTML = `<div class="tabs" role="tablist">${tabs.map(([k, l, b]) =>
    `<button role="tab" aria-selected="${k === tab}" data-tab="${k}">${l}${b}</button>`).join('')}</div>
    <section class="paper tabpanel" id="panel"></section>`;
  app.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => (location.hash = '#/' + b.dataset.tab)));
  // The bar is rebuilt on every tab change; on a narrow screen it scrolls, so bring the chosen tab back into view.
  const bar = $('.tabs', app), cur = $('[aria-selected=true]', bar);
  if (cur) bar.scrollLeft += cur.getBoundingClientRect().left - bar.getBoundingClientRect().left - (bar.clientWidth - cur.offsetWidth) / 2;
  const panel = $('#panel');
  if (tab === 'view') return renderView(panel, invites);
  if (tab === 'create') return renderCreate(panel);
  if (tab === 'friends') return renderFriends(panel, fr);
  if (tab === 'library') return renderLibrary(panel, fr);
  return renderJoin(panel);
}
