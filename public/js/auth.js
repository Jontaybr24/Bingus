// The sign-in and register screen.
'use strict';

// ---------- auth ----------
function renderAuth(mode) {
  const reg = mode === 'register';
  app.innerHTML = `<section class="auth paper">
    <h2>${reg ? 'Make an Account' : 'Sign in'}</h2>
    <p class="muted small">${reg ? 'Make an account to start or join a bingo.' : 'Welcome back to the Bingus Bingo Boogie'}</p>
    <form id="authForm">
      <div class="field"><label for="u">Username</label><input type="text" id="u" autocomplete="username" required></div>
      <div class="field"><label for="p">Password</label><input type="password" id="p" autocomplete="${reg ? 'new-password' : 'current-password'}" required></div>
      <p class="error" id="err"></p>
      <button class="btn primary" type="submit">${reg ? 'Create account' : 'Sign in'}</button>
    </form>
    <p class="switch">${reg ? 'Already have an account? <a href="#/login">Sign in</a>' : 'New here? <a href="#/register">Become a Bingus</a>'}</p>
  </section>`;
  $('#u').focus();
  $('#authForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const { user } = await api(reg ? '/register' : '/login', { method: 'POST', body: { username: $('#u').value, password: $('#p').value } });
      me = user; renderUserbar();
      if (reg && user.isMaster) toast('You are the master account.');
      location.hash = '#/'; route();
    } catch (err) { $('#err').textContent = err.message; }
  };
}
