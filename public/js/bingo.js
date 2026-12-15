// Bingo line detection (5x5 and 3x3) and Gold Star Free Space SVG helper.
'use strict';

function buildLines(size) {
  const L = [];
  for (let r = 0; r < size; r++) {
    const row = [];
    for (let c = 0; c < size; c++) row.push(r * size + c);
    L.push(row);
  }
  for (let c = 0; c < size; c++) {
    const col = [];
    for (let r = 0; r < size; r++) col.push(r * size + c);
    L.push(col);
  }
  const d1 = [], d2 = [];
  for (let i = 0; i < size; i++) {
    d1.push(i * size + i);
    d2.push(i * size + (size - 1 - i));
  }
  L.push(d1, d2);
  return L;
}

const LINES_5 = buildLines(5);
const LINES_3 = buildLines(3);

function bingoPositions(order, squares, size = 5) {
  const lines = size === 3 ? LINES_3 : LINES_5;
  const hit = (pos) => order[pos] === null || Boolean(squares && squares[order[pos]]);
  const set = new Set();
  lines.filter((l) => l.every(hit)).forEach((l) => l.forEach((p) => set.add(p)));
  return set;
}

let starGradSeq = 0;
function goldStarSVG(cls = 'gold-star-svg') {
  const gid = 'gsGrad' + (++starGradSeq);
  return `<svg class="${cls}" viewBox="0 0 64 64" aria-hidden="true">
    <defs>
      <linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#fff4a8"/>
        <stop offset="45%" stop-color="#f7c02b"/>
        <stop offset="100%" stop-color="#b87606"/>
      </linearGradient>
    </defs>
    <polygon points="32,4 40.6,21.5 60,24.3 46,37.9 49.3,57.2 32,48.1 14.7,57.2 18,37.9 4,24.3 23.4,21.5"
      fill="url(#${gid})" stroke="#7c4d00" stroke-width="2.5" stroke-linejoin="round"/>
    <polygon points="32,12 37.5,23.5 50,25.3 41,34 43.1,46.4 32,40.5 20.9,46.4 23,34 14,25.3 26.5,23.5"
      fill="rgba(255,255,255,0.28)"/>
  </svg>`;
}

function starBadge(n) {
  return `<span class="star-count" title="${n} bingo${n === 1 ? '' : 's'}">★ ${n}</span>`;
}
