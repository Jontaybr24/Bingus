// The signed-in player's menu bar and password dialogs (own password, and Master-only password reset).
'use strict';

function renderUserbar() {
  const bar = $('#userbar');
  if (!me) { bar.hidden = true; bar.innerHTML = ''; return; }
  bar.hidden = false;
  const role = me.isMaster ? 'Master' : me.isGM ? 'GM' : '';
  bar.innerHTML = `<span class="who">Playing as <b>${esc(me.username)}</b>${role ? `<span class="role">${role}</span>` : ''}</span>
    <div class="navlinks">
      <a class="btn sm" href="#/">Games</a>
      ${me.isGM ? '<a class="btn sm primary" href="#/gm">GM Pool</a>' : ''}
      <button class="btn sm green install-app-btn" id="installNav" hidden>📲 Install App</button>
      <button class="btn sm ghost" id="chpw" style="color:var(--cream);border-color:rgba(255,217,102,.65);background:rgba(8,25,61,.65)">Password</button>
      <button class="btn sm" id="logout">Sign out</button>
    </div>`;
  $('#installNav').onclick = triggerInstallApp;
  syncInstallButtons();
  $('#chpw').onclick = openChangePassword;
  $('#logout').onclick = async () => {
    await api('/logout', { method: 'POST' }).catch(() => {});
    me = null;
    renderUserbar();
    location.hash = '#/login';
  };
}

function openChangePassword() {
  const modal = openModal(`<p class="eyebrow">Your account</p><h2>Change password</h2>
    <form id="pwForm">
      <div class="field"><label for="cur">Current password</label><input type="password" id="cur" autocomplete="current-password" required></div>
      <div class="field"><label for="npw">New password</label><input type="password" id="npw" autocomplete="new-password" minlength="6" required></div>
      <div class="field"><label for="npw2">New password again</label><input type="password" id="npw2" autocomplete="new-password" required></div>
      <p class="error" id="err"></p>
      <button class="btn primary" type="submit">Change password</button>
    </form>`);
  $('#cur', modal).focus();
  $('#pwForm', modal).onsubmit = async (e) => {
    e.preventDefault();
    if ($('#npw', modal).value !== $('#npw2', modal).value) { $('#err', modal).textContent = "The new passwords don't match"; return; }
    try {
      await api('/me/password', { method: 'POST', body: { current: $('#cur', modal).value, password: $('#npw', modal).value } });
      closeModal();
      toast('Password changed');
    } catch (err) { $('#err', modal).textContent = err.message; }
  };
}

function tempPassword() {
  const words = ['circus', 'juggle', 'bingus', 'clown', 'bigtop', 'ticket', 'ribbon', 'confetti', 'balloon', 'trapeze', 'star', 'marquee'];
  const pick = () => words[crypto.getRandomValues(new Uint32Array(1))[0] % words.length];
  return `${pick()}-${pick()}-${100 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900)}`;
}

function openResetPassword(id, name) {
  const modal = openModal(`<p class="eyebrow">Master Account</p><h2>Reset ${esc(name)}'s password</h2>
    <p class="muted small">They'll be signed out everywhere. Give them the temporary password so they can sign in and change it under <b>Password</b>.</p>
    <form id="rpForm">
      <div class="field"><label for="rpw">New password</label>
        <div class="row" style="flex-wrap:nowrap"><input type="text" id="rpw" minlength="6" required autocomplete="off" value="${esc(tempPassword())}">
        <button type="button" class="btn sm ghost" id="regen" title="Suggest another">New</button></div></div>
      <p class="error" id="err"></p>
      <button class="btn primary" type="submit">Reset password</button>
    </form>`);
  $('#regen', modal).onclick = () => { $('#rpw', modal).value = tempPassword(); };
  $('#rpForm', modal).onsubmit = async (e) => {
    e.preventDefault();
    const pw = $('#rpw', modal).value;
    try {
      await api(`/users/${id}/password`, { method: 'POST', body: { password: pw } });
      modal.innerHTML = `<button class="close" aria-label="Close">×</button><p class="eyebrow">Done</p><h2>Password reset</h2>
        <p>${esc(name)}'s new password is:</p><p class="code-box"><code style="letter-spacing:.04em">${esc(pw)}</code></p>
        <p class="muted small">This is the only time it's shown.</p>`;
      $('.close', modal).onclick = closeModal;
    } catch (err) { $('#err', modal).textContent = err.message; }
  };
}
