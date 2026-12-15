// Join Game tab: join any game using its 6-character code.
'use strict';

function renderJoin(panel) {
  panel.innerHTML = `<h2>Join a Game</h2>
    <p class="muted">Ask someone in the game for its 6-letter code — they'll find it right on the game page.</p>
    <form id="joinForm" style="max-width:360px">
      <div class="field">
        <label for="code">Game code</label>
        <input type="text" id="code" maxlength="12" autocomplete="off" style="text-transform:uppercase;letter-spacing:.15em;font-size:22px;font-family:var(--display)" required>
      </div>
      <p class="error" id="err"></p>
      <button class="btn primary" type="submit">Join Game</button>
    </form>`;
  $('#code').focus();
  $('#joinForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const { game } = await api('/games/join', { method: 'POST', body: { code: $('#code').value } });
      location.hash = '#/game/' + game.id;
    } catch (err) { $('#err').textContent = err.message; }
  };
}
