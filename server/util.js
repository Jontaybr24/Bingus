// Small helpers with no state of their own: ids, shuffling, dates, text cleaning and password hashing.
'use strict';
const crypto = require('crypto');
const { promisify } = require('util');
const scrypt = promisify(crypto.scrypt);

const dict = (o = {}) => Object.assign(Object.create(null), o);
const tokenKey = (token) => crypto.createHash('sha256').update(token).digest('hex');

// ---------- helpers ----------
function newId() { return crypto.randomBytes(9).toString('base64url'); }
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function cleanStr(v, max) { return typeof v === 'string' ? v.trim().slice(0, max) : ''; }
function validDate(s) { return typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(Date.parse(s)); }

async function hashPassword(pw, salt = crypto.randomBytes(16).toString('hex')) {
  const key = await scrypt(pw, salt, 64);
  return { salt, hash: key.toString('hex') };
}

module.exports = { dict, tokenKey, newId, shuffle, today, cleanStr, validDate, hashPassword };
