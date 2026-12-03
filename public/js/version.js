// The version token in the corner, and its version history.
'use strict';

// ---------- version token ----------
let versionInfo = null;
fetch('/version.json', { cache: 'no-cache' }).then((r) => r.json()).then((v) => {
  versionInfo = v;
  $('#version').textContent = v.version;
}).catch(() => {});
$('#version').onclick = () => {
  if (!versionInfo) return;
  openModal(`<h2>Version history</h2>
    <ul class="history">${versionInfo.history.map((h) => `<li><b>${esc(h.version)}</b> <span class="muted small">${esc(h.date)}</span>
      <ul class="small">${h.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></li>`).join('')}</ul>`);
};
