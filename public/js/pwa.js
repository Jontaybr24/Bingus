// PWA registration and Install App prompt (Chrome/Edge/Android native prompt + iOS Safari instructions).
'use strict';

let deferredInstallPrompt = null;

function isStandaloneApp() {
  return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

function isIosSafari() {
  const ua = navigator.userAgent || '';
  return /iPhone|iPad|iPod/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);
}

function canShowInstallButton() {
  if (isStandaloneApp()) return false;
  return Boolean(deferredInstallPrompt) || isIosSafari();
}

function syncInstallButtons() {
  const show = canShowInstallButton();
  document.querySelectorAll('.install-app-btn').forEach((btn) => { btn.hidden = !show; });
}

async function triggerInstallApp() {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    try {
      const { outcome } = await deferredInstallPrompt.userChoice;
      if (outcome === 'accepted') toast('🎪 Installing Bingus!');
    } catch {}
    deferredInstallPrompt = null;
    syncInstallButtons();
    return;
  }
  if (isIosSafari()) {
    openModal(`
      <p class="eyebrow">Install Web App</p>
      <h2>Add Bingus to Your Home Screen</h2>
      <p class="small">On iPhone or iPad Safari, install Bingus in 3 quick taps:</p>
      <ol class="small" style="line-height:1.8;padding-left:20px">
        <li>Tap the <b>Share</b> button (square with upward arrow) at the bottom of Safari.</li>
        <li>Scroll down and tap <b>Add to Home Screen</b>.</li>
        <li>Tap <b>Add</b> in the top-right corner — Bingus opens full-screen like a native app!</li>
      </ol>
      <button class="btn primary" type="button" id="closeInst">Got it</button>
    `);
    $('#closeInst')?.addEventListener('click', closeModal);
  }
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  syncInstallButtons();
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  syncInstallButtons();
  toast('🎪 Bingus installed!');
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
