// API routes: friend lists, requests, accepting and removing.
'use strict';
const { fail } = require('../http');
const { db, save } = require('../store');
const { nameOf } = require('../game');

// Returns true once it has answered the request (see index.js), nothing if the request is not one of its routes.
module.exports = async function friends(ctx) {
  const { res, route, parts, me, need, send } = ctx;
  // --- friends: you can befriend anyone who shares a game with you; they accept the request ---
  if (route === 'GET /friends') {
    need();
    return send(res, 200, {
      friends: me.friends.map(nameOf).sort((a, b) => a.username.localeCompare(b.username)),
      incoming: db.friendRequests.filter((r) => r.to === me.id).map((r) => nameOf(r.from)),
      outgoing: db.friendRequests.filter((r) => r.from === me.id).map((r) => nameOf(r.to)),
    });
  }
  if (route === 'POST /friends/:id') {
    need();
    const other = db.users[parts[1]] || fail(404, 'No such reader');
    if (other.id === me.id) fail(400, "You can't befriend yourself");
    if (me.friends.includes(other.id)) return send(res, 200, { status: 'friends' });
    // If they already asked you, sending one back is the same as accepting.
    const theirs = db.friendRequests.find((r) => r.from === other.id && r.to === me.id);
    if (theirs) {
      db.friendRequests = db.friendRequests.filter((r) => r !== theirs);
      me.friends.push(other.id); other.friends.push(me.id); save();
      return send(res, 200, { status: 'friends' });
    }
    const shareGame = Object.values(db.games).some((g) => g.players[me.id] && g.players[other.id]);
    if (!shareGame) fail(403, 'You can only add friends you share a game with');
    if (!db.friendRequests.some((r) => r.from === me.id && r.to === other.id)) {
      db.friendRequests.push({ from: me.id, to: other.id, at: Date.now() }); save();
    }
    return send(res, 200, { status: 'requested' });
  }
  if (route === 'POST /friends/:id/accept') {
    need();
    const req0 = db.friendRequests.find((r) => r.from === parts[1] && r.to === me.id) || fail(404, 'No such request');
    const other = db.users[req0.from];
    db.friendRequests = db.friendRequests.filter((r) => r !== req0);
    if (other && !me.friends.includes(other.id)) { me.friends.push(other.id); other.friends.push(me.id); }
    save();
    return send(res, 200, { status: 'friends' });
  }
  // Declines a request to you, cancels one from you, or ends a friendship — whichever applies.
  if (route === 'DELETE /friends/:id') {
    need();
    const id = parts[1];
    db.friendRequests = db.friendRequests.filter((r) => !((r.from === id && r.to === me.id) || (r.from === me.id && r.to === id)));
    me.friends = me.friends.filter((f) => f !== id);
    if (db.users[id]) db.users[id].friends = db.users[id].friends.filter((f) => f !== me.id);
    save();
    return send(res, 200, { ok: true });
  }
};
