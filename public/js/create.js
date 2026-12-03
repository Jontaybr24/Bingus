// The Create a game tab.
'use strict';

async function renderCreate(panel) {
  const { tiles } = await api('/tiles');
  const start = new Date(); const end = new Date(); end.setMonth(end.getMonth() + 3);
  panel.innerHTML = `<h2>Create a game</h2>
    <form id="createForm">
      <div class="row">
        <div class="field" style="flex:2 1 260px"><label for="gname">Game name</label><input type="text" id="gname" maxlength="60" placeholder="Winter Reading Challenge" required></div>
        <div class="field"><label for="gstart">Starts</label><input type="date" id="gstart" value="${isoDate(start)}" required></div>
        <div class="field"><label for="gend">Ends</label><input type="date" id="gend" value="${isoDate(end)}" required></div>
      </div>
      <div class="field">
        <label>Tiles from the library <span class="muted small" style="font-weight:400">— pick up to 24 (the middle is a free space); any left over are drawn at random</span></label>
        <div class="picker" id="picker">${tiles.map((t) => `<label><input type="checkbox" value="${esc(t.id)}"> ${esc(t.text)}</label>`).join('')}</div>
      </div>
      <div class="field">
        <label for="custom">Your own tiles <span class="muted small" style="font-weight:400">— one per line</span></label>
        <textarea id="custom" rows="4" placeholder="A book set in our hometown&#10;A book with a dragon on the cover"></textarea>
      </div>
      <p><span class="counter" id="counter"></span></p>
      <p class="error" id="err"></p>
      <button class="btn primary" type="submit">Create game</button>
    </form>`;
  const count = () => {
    const n = panel.querySelectorAll('#picker input:checked').length + $('#custom').value.split('\n').filter((l) => l.trim()).length;
    const c = $('#counter');
    c.textContent = n > 24 ? `${n} tiles chosen — remove ${n - 24}` : `${n} of 24 chosen${n < 24 ? ` · ${24 - n} will be drawn at random` : ''} · plus the free space`;
    c.classList.toggle('over', n > 24);
  };
  panel.addEventListener('input', count); count();
  $('#createForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const { game } = await api('/games', { method: 'POST', body: {
        name: $('#gname').value, start: $('#gstart').value, end: $('#gend').value,
        tileIds: [...panel.querySelectorAll('#picker input:checked')].map((i) => i.value),
        custom: $('#custom').value.split('\n'),
      } });
      location.hash = '#/game/' + game.id;
    } catch (err) { $('#err').textContent = err.message; }
  };
}
