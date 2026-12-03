// Modal dialogs.
'use strict';

// ---------- modal ----------
function openModal(html, { onClose } = {}) {
  closeModal();
  const ov = document.createElement('div');
  ov.className = 'overlay'; ov.id = 'overlay';
  ov.innerHTML = `<div class="modal paper" role="dialog" aria-modal="true"><button class="close" aria-label="Close">×</button>${html}</div>`;
  ov.addEventListener('mousedown', (e) => { if (e.target === ov) closeModal(); });
  $('.close', ov).onclick = closeModal;
  ov._onClose = onClose;
  document.body.appendChild(ov);
  return $('.modal', ov);
}
function closeModal() {
  const ov = $('#overlay');
  if (ov) { ov.remove(); ov._onClose?.(); }
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });
