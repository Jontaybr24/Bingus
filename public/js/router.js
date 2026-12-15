// Hash router: decides which screen to draw.
'use strict';

async function route() {
  clearInterval(pollTimer); pollTimer = null;
  clearInterval(tickTimer); tickTimer = null;
  closeModal();
  const hash = location.hash || '#/';
  document.body.classList.toggle('auth-mode', !me);
  if (!me) return renderAuth(hash === '#/register' ? 'register' : 'login');
  if (hash === '#/login' || hash === '#/register') { location.hash = '#/'; return; }
  const m = hash.match(/^#\/game\/([\w-]+)/);
  if (m) return renderGame(m[1]);
  if (hash === '#/gm' && me.isGM) return renderGM();
  const tab = (hash.match(/^#\/(create|join|view|friends|archive)$/) || [])[1] || 'view';
  return renderLobby(tab);
}

async function loadFriends() {
  try { return await api('/friends'); } catch { return { friends: [], incoming: [], outgoing: [] }; }
}

window.addEventListener('hashchange', route);
