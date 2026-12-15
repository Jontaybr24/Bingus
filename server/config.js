// Settings: server environment options and the default Bingus starter tile pool.
'use strict';
const path = require('path');

const PORT = Number(process.env.PORT) || 3002;
const HOST = process.env.HOST || '0.0.0.0';
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
const DATA_FILE = path.join(DATA_DIR, 'data.json');
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const COOKIE = 'bingus_session';
const SESSION_DAYS = 30;
const MAX_BODY = 128 * 1024;
// Set TRUST_PROXY=1 only when running behind a reverse proxy you control: it makes the server believe
// X-Forwarded-For (for rate limits) and X-Forwarded-Proto (to mark the session cookie Secure).
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
// Optional: set MASTER_USERNAME so only that username can become the master, instead of whoever registers first.
const MASTER_USERNAME = (process.env.MASTER_USERNAME || '').trim().toLowerCase();

const DEFAULT_TILES = [
  'Shows up late with a drink in hand',
  'Says "Wait, what happened?"',
  'Starts a sentence with "To be fair..."',
  'Checks their phone mid-conversation',
  'Quotes a meme out loud',
  'Says "I\'m not even tired" while yawning',
  'Makes a terrible pun and laughs at it',
  'Forgets what they were about to say',
  'Complains about the weather',
  'Asks "Wait, what day is it?"',
  'Drops something and says "Oops"',
  'Says "I\'ll do it in a minute"',
  'Steals or asks for a bite of someone\'s food',
  'Talks about needing more caffeine',
  'Gets distracted halfway through a story',
  'Says "Honestly..." before a hot take',
  'Sings or hums randomly',
  'Shows everyone something on their phone',
  'Says "That\'s crazy" three times in one chat',
  'Loses track of their keys, phone, or pen',
  'Starts a tangent nobody asked for',
  'Says "Hold on, let me check"',
  'Brings up something from last week',
  'Uses finger guns or dramatic hand gestures',
  'Says "No way!" in disbelief',
  'Struggles to open a door, lid, or wrapper',
  'Says "I was literally just thinking that"',
  'Takes a mysteriously long snack break',
  'Says "Don\'t quote me on this"',
  'Mispronounces a completely normal word',
  'Gives an unsolicited fun fact',
  'Says "Wait, hear me out..."',
  'Laughs at their own joke before finishing it',
  'Mentions how hungry they are',
  'Says "It is what it is"',
  'Tries to explain a joke and makes it worse',
  'Walks into a room and forgets why',
  'Says "Long story short" then tells a long story',
  'Asks someone to repeat what they just said',
  'Makes a weirdly specific pop-culture reference',
];

module.exports = {
  PORT, HOST, DATA_DIR, DATA_FILE, PUBLIC_DIR, COOKIE, SESSION_DAYS,
  MAX_BODY, TRUST_PROXY, MASTER_USERNAME, DEFAULT_TILES,
};
