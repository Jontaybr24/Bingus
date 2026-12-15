// Create Game tab: full GM creation screen with schedule, weekly repeat, Bingus setup, daily cards, privacy, and GM tiles.
'use strict';

function nextMondayIso() {
  const d = new Date();
  const day = d.getDay(); // 0=Sun, 1=Mon
  const diff = day === 1 ? 0 : (8 - day) % 7 || 7;
  d.setDate(d.getDate() + diff);
  return isoDate(d);
}

async function renderCreate(panel) {
  const { tiles } = await api('/tiles');
  const todayIso = isoDate(new Date());
  const defaultEnd = addDaysIso(todayIso, 4); // 5-day week (e.g. Mon-Fri)
  const defaultNextStart = addDaysIso(todayIso, 7);

  panel.innerHTML = `<h2>Create a Bingus Game</h2>
    <p class="muted small" style="margin-top:0">As Game Master, set the weekly schedule, submission timer, voting rules, and your starter tiles.</p>
    <form id="createForm">
      <div class="form-section">
        <h3>1. Schedule &amp; Repeat</h3>
        <div class="row">
          <div class="field" style="flex:2 1 260px">
            <label for="gname">Game name</label>
            <input type="text" id="gname" maxlength="60" placeholder="Office Crew Bingus" required>
          </div>
          <div class="field">
            <label for="gstart">Start date</label>
            <input type="date" id="gstart" value="${todayIso}" required>
          </div>
          <div class="field">
            <label for="gend">End date</label>
            <input type="date" id="gend" value="${defaultEnd}" required>
          </div>
        </div>
        <div class="quick-pills" style="margin-bottom:12px">
          <button type="button" class="btn ghost sm" id="presetMonFri">Next Mon–Fri (5 days)</button>
          <button type="button" class="btn ghost sm" id="preset5">5 days from start</button>
          <button type="button" class="btn ghost sm" id="preset7">Full week (7 days)</button>
        </div>
        <label class="check-row">
          <input type="checkbox" id="continueGame" checked>
          <span>Continue game next week
            <span class="check-desc">Automatically archive each finished week and start the next week with the same crew (e.g. Mon–Fri repeating every Monday).</span>
          </span>
        </label>
        <div class="row" id="nextStartRow" style="margin-top:10px">
          <div class="field" style="max-width:260px;margin-bottom:0">
            <label for="gnextStart">Next week's start date</label>
            <input type="date" id="gnextStart" value="${defaultNextStart}">
          </div>
        </div>
      </div>

      <div class="form-section">
        <h3>2. The Bingus &amp; Weekly Card Setup</h3>
        <div class="row">
          <div class="field">
            <label for="bingusSelection">How The Bingus is chosen</label>
            <select id="bingusSelection">
              <option value="random" selected>Random player (rotates each week)</option>
              <option value="gm">Game Master chooses</option>
            </select>
          </div>
          <div class="field">
            <label for="submissionsPerPlayer">Player submissions per person</label>
            <input type="number" id="submissionsPerPlayer" min="0" max="15" value="3" required>
          </div>
        </div>
        <div class="row">
          <div class="field">
            <label for="submissionMinutes">Player submission timer</label>
            <select id="submissionMinutes">
              <option value="15">15 minutes</option>
              <option value="30">30 minutes</option>
              <option value="60">1 hour</option>
              <option value="360">6 hours</option>
              <option value="1440" selected>24 hours</option>
              <option value="2880">48 hours</option>
              <option value="0">No timer (GM closes manually)</option>
              <option value="custom">Custom minutes…</option>
            </select>
            <input type="number" id="subCustomMins" min="1" max="10080" value="120" placeholder="Minutes" style="margin-top:6px" hidden>
          </div>
          <div class="field">
            <label for="votingMinutes">Weekly card voting timer</label>
            <select id="votingMinutes">
              <option value="15">15 minutes</option>
              <option value="60">1 hour</option>
              <option value="360">6 hours</option>
              <option value="1440" selected>24 hours</option>
              <option value="0">No timer (ends when all vote or GM closes)</option>
            </select>
          </div>
        </div>
      </div>

      <div class="form-section">
        <h3>3. Daily Cards, Gold Star &amp; Reveal Rules</h3>
        <div class="row">
          <div class="field" style="flex:1 1 220px">
            <label for="dailySize">Daily card size</label>
            <select id="dailySize">
              <option value="5" selected>5 × 5 (24 tiles + Gold Star Free Space)</option>
              <option value="3">3 × 3 (8 tiles + Gold Star Free Space)</option>
            </select>
          </div>
        </div>
        <label class="check-row">
          <input type="checkbox" id="dailyEnabled" checked>
          <span>Include Daily Cards
            <span class="check-desc">Every day, each player gets a fresh card of things to catch another player doing or saying.</span>
          </span>
        </label>
        <label class="check-row">
          <input type="checkbox" id="freeCenter" checked>
          <span>Include Gold Star Free Space
            <span class="check-desc">Center square on Weekly and Daily cards is a pre-stamped Gold Star.</span>
          </span>
        </label>
        <label class="check-row">
          <input type="checkbox" id="revealSquaresAtEnd" checked>
          <span>Reveal Squares at the end
            <span class="check-desc">Keep who submitted each square secret while playing, then reveal who wrote every square when the week ends!</span>
          </span>
        </label>
        <label class="check-row">
          <input type="checkbox" id="anonymousStampsDuringPlay">
          <span>Hide who stamped Weekly squares until the end
            <span class="check-desc">Keep who marked each Weekly Card square secret until the end-of-week reveal.</span>
          </span>
        </label>
        <label class="check-row">
          <input type="checkbox" id="secretDailyTargets" checked>
          <span>Keep Daily Card targets secret until the day ends
            <span class="check-desc">Players only see their own Daily Card during the day; everyone's Daily Cards become viewable once the day passes.</span>
          </span>
        </label>
        <label class="check-row">
          <input type="checkbox" id="allowReports" checked>
          <span>Allow anonymous tile reporting
            <span class="check-desc">Any player can anonymously report a tile to the Game Master for removal.</span>
          </span>
        </label>
      </div>

      <div class="form-section">
        <h3>4. Game Master's Tile Pool <span class="muted small" style="font-weight:400">(add as many as you want)</span></h3>
        <p class="muted small" style="margin-top:0">Pick tiles from the shared pool and/or type your own. Player submissions will be added on top of these!</p>
        <div class="quick-pills" style="margin-bottom:8px">
          <button type="button" class="btn ghost sm" id="pickAll">Select all (${tiles.length})</button>
          <button type="button" class="btn ghost sm" id="pickRandom">Pick 24 random</button>
          <button type="button" class="btn ghost sm" id="pickNone">Clear selection</button>
        </div>
        <div class="picker" id="picker">${tiles.map((t) => `<label><input type="checkbox" value="${esc(t.id)}" checked> ${esc(t.text)}</label>`).join('')}</div>
        <div class="field" style="margin-top:12px;margin-bottom:0">
          <label for="custom">Custom Game Master tiles <span class="muted small" style="font-weight:400">— one per line, unlimited</span></label>
          <textarea id="custom" rows="4" placeholder="Brings up their fantasy football team&#10;Accidentally hits Reply All&#10;Says 'Wait, hold on' before disappearing"></textarea>
        </div>
        <p class="small" style="margin:8px 0 0"><span class="counter" id="counter"></span></p>
      </div>

      <p class="error" id="err"></p>
      <button class="btn primary" type="submit">🎪 Create Bingus Game</button>
    </form>`;

  const gstart = $('#gstart', panel);
  const gend = $('#gend', panel);
  const gnext = $('#gnextStart', panel);
  const cont = $('#continueGame', panel);
  const nextRow = $('#nextStartRow', panel);

  const syncNextVisibility = () => { nextRow.hidden = !cont.checked; };
  cont.onchange = syncNextVisibility;
  syncNextVisibility();

  gstart.onchange = () => {
    if (!gstart.value) return;
    if (gend.value < gstart.value) gend.value = addDaysIso(gstart.value, 4);
    gnext.value = addDaysIso(gstart.value, 7);
  };

  $('#presetMonFri', panel).onclick = () => {
    const mon = nextMondayIso();
    gstart.value = mon;
    gend.value = addDaysIso(mon, 4);
    gnext.value = addDaysIso(mon, 7);
  };
  $('#preset5', panel).onclick = () => {
    if (!gstart.value) return;
    gend.value = addDaysIso(gstart.value, 4);
    gnext.value = addDaysIso(gstart.value, 7);
  };
  $('#preset7', panel).onclick = () => {
    if (!gstart.value) return;
    gend.value = addDaysIso(gstart.value, 6);
    gnext.value = addDaysIso(gstart.value, 7);
  };

  const subSel = $('#submissionMinutes', panel);
  const subCustom = $('#subCustomMins', panel);
  subSel.onchange = () => { subCustom.hidden = subSel.value !== 'custom'; };

  const boxes = () => [...panel.querySelectorAll('#picker input')];
  const updateCount = () => {
    const n = boxes().filter((b) => b.checked).length + $('#custom', panel).value.split('\n').filter((l) => l.trim()).length;
    $('#counter', panel).textContent = `${n} GM starter tile${n === 1 ? '' : 's'} ready (plus any tiles players submit)`;
  };
  $('#pickAll', panel).onclick = () => { boxes().forEach((b) => (b.checked = true)); updateCount(); };
  $('#pickNone', panel).onclick = () => { boxes().forEach((b) => (b.checked = false)); updateCount(); };
  $('#pickRandom', panel).onclick = () => {
    const all = boxes();
    all.forEach((b) => (b.checked = false));
    for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
    all.slice(0, 24).forEach((b) => (b.checked = true));
    updateCount();
  };
  panel.addEventListener('input', updateCount);
  panel.addEventListener('change', updateCount);
  updateCount();

  $('#createForm', panel).onsubmit = async (e) => {
    e.preventDefault();
    $('#err', panel).textContent = '';
    const subMins = subSel.value === 'custom' ? Number(subCustom.value) : Number(subSel.value);
    try {
      const { game } = await api('/games', {
        method: 'POST',
        body: {
          name: $('#gname', panel).value,
          start: gstart.value,
          end: gend.value,
          continueGame: cont.checked,
          nextStart: cont.checked ? gnext.value : null,
          bingusSelection: $('#bingusSelection', panel).value,
          submissionsPerPlayer: Number($('#submissionsPerPlayer', panel).value),
          submissionMinutes: subMins,
          votingMinutes: Number($('#votingMinutes', panel).value),
          dailyEnabled: $('#dailyEnabled', panel).checked,
          dailySize: Number($('#dailySize', panel).value),
          freeCenter: $('#freeCenter', panel).checked,
          revealSquaresAtEnd: $('#revealSquaresAtEnd', panel).checked,
          anonymousStampsDuringPlay: $('#anonymousStampsDuringPlay', panel).checked,
          secretDailyTargets: $('#secretDailyTargets', panel).checked,
          allowReports: $('#allowReports', panel).checked,
          tileIds: boxes().filter((b) => b.checked).map((b) => b.value),
          custom: $('#custom', panel).value.split('\n'),
        },
      });
      location.hash = '#/game/' + game.id;
    } catch (err) { $('#err', panel).textContent = err.message; }
  };
}
