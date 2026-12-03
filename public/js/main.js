// Boot: asks who is signed in, then draws the first screen.
'use strict';

// ---------- boot ----------
api('/me').then(({ user }) => { me = user; renderUserbar(); route(); }).catch(() => route());
