// Sign-in and register screen.
'use strict';

function renderAuth(mode) {
  const reg = mode === 'register';
  app.innerHTML = `<section class="auth paper">
    <h2>${reg ? 'Join the Troupe' : 'Step Right Up!'}</h2>
    <p class="muted small">${reg ? 'Make an account to start or join a weekly Bingus game.' : 'Welcome back to the Bingus Bingo Big Top.'}</p>
    <form id="authForm">
      <div class="field"><label for="u">Username</label><input type="text" id="u" autocomplete="username" required></div>
      <div class="field"><label for="p">Password</label><input type="password" id="p" autocomplete="${reg ? 'new-password' : 'current-password'}" required></div>
      <p class="error" id="err"></p>
      <button class="btn primary" type="submit">${reg ? 'Create account' : 'Sign in'}</button>
    </form>
    <p class="switch">${reg ? 'Already have an account? <a href="#/login">Sign in</a>' : 'New here? <a href="#/register">Become a Bingus</a>'}</p>
    <div style="margin-top:14px"><button type="button" class="btn green sm install-app-btn" id="installAuth" hidden>📲 Install Bingus App</button></div>
  </section>`;
  $('#installAuth').onclick = triggerInstallApp;
  syncInstallButtons();
  $('#u').focus();
  $('#authForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const { user } = await api(reg ? '/register' : '/login', { method: 'POST', body: { username: $('#u').value, password: $('#p').value } });
      me = user;
      renderUserbar();
      if (reg && user.isMaster) toast('Welcome! You are the Master account.');
      location.hash = '#/';
      route();
    } catch (err) { $('#err').textContent = err.message; }
  };
}
