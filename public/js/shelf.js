// The bingo lines, and the little shelves of books drawn beside each reader.
'use strict';

const LINES = (() => {
  const L = [];
  for (let r = 0; r < 5; r++) L.push([0, 1, 2, 3, 4].map((c) => r * 5 + c));
  for (let c = 0; c < 5; c++) L.push([0, 1, 2, 3, 4].map((r) => r * 5 + c));
  L.push([0, 6, 12, 18, 24], [4, 8, 12, 16, 20]);
  return L;
})();
function shelfPositions(player) {
  const read = (p) => player.order[p] === null || player.squares[player.order[p]]?.status === 'read';
  const set = new Set();
  LINES.filter((l) => l.every(read)).forEach((l) => l.forEach((p) => set.add(p)));
  return set;
}
// The 12 books a full shelf holds, as [colour, height, width]. Each reader gets them in their own order,
// seeded by their id so a reader's shelf looks the same on every refresh and every screen.
const SHELF_BOOKS = [
  ['#7a2e2a', 18, 5], ['#2f5140', 15, 6], ['#26375a', 20, 5], ['#b08227', 16, 6], ['#5a2f4f', 19, 5], ['#2c5a5f', 14, 6],
  ['#9a4a24', 17, 5], ['#3b4430', 20, 6], ['#8a6d3b', 15, 5], ['#4b2a2a', 18, 6], ['#2f3f4f', 16, 5], ['#6b7a3a', 19, 5],
];
const shelfOrders = new Map();
function shelfOrder(seed) {
  if (!shelfOrders.has(seed)) {
    let h = 2166136261; for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    const rand = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
    const order = SHELF_BOOKS.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    shelfOrders.set(seed, order);
  }
  return shelfOrders.get(seed);
}
function miniBooks(n, seed) {
  const order = shelfOrder(seed);
  return `<span class="mini-books" aria-hidden="true">${order.slice(0, Math.min(n, 12)).map((b) => {
    const [c, h, w] = SHELF_BOOKS[b];
    return `<i style="background:${c};height:${h}px;width:${w}px"></i>`;
  }).join('')}</span>`;
}
