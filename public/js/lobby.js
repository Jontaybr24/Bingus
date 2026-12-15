// Lobby tab bar and tab dispatch.
'use strict';

async function renderLobby(tab) {
  const [fr, { invites }] = await Promise.all([loadFriends(), api('/invites').catch(() => ({ invites: [] }))]);
  const badge = (n) => (n ? `<span class="badge">${n}</span>` : '');
  const tabs = [
    ['view', 'My Games', badge(invites.length)],
    ['create', 'Create Game', ''],
    ['join', 'Join Game', ''],
    ['friends', 'Friends', badge(fr.incoming.length)],
    ['archive', 'Past Games', ''],
  ];
  app.innerHTML = `<div class="tabs" role="tablist">${tabs.map(([k, l, b]) =>
    `<button role="tab" aria-selected="${k === tab}" data-tab="${k}">${l}${b}</button>`).join('')}</div>
    <section class="paper tabpanel" id="panel"></section>`;
  app.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => (location.hash = '#/' + b.dataset.tab)));
  const bar = $('.tabs', app), cur = $('[aria-selected=true]', bar);
  if (cur) bar.scrollLeft += cur.getBoundingClientRect().left - bar.getBoundingClientRect().left - (bar.clientWidth - cur.offsetWidth) / 2;

  const panel = $('#panel');
  if (tab === 'view') return renderView(panel, invites);
  if (tab === 'create') return renderCreate(panel);
  if (tab === 'friends') return renderFriends(panel, fr);
  if (tab === 'archive') return renderArchive(panel);
  return renderJoin(panel);
}
