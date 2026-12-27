// Where every technology stands in the tree, and the lines that join them. No drawing in here.
// Eras run from left to right, the five fields from top to bottom.
import { TECH, FIELDS, ERAS } from '../sim/data/index.js';

export const CARD = { w: 212, h: 66 };
const GAP = { x: 60, y: 24 }, TOP = 64, LEFT = 28, BAND = 44; // BAND leaves room for the name of a field
const PITCH = { x: CARD.w + GAP.x, y: CARD.h + GAP.y };

const list = Object.values(TECH);
const eraOf = t => ERAS.findLastIndex(([, from]) => t.year >= from);
export const uses = Object.fromEntries(list.map(t => [t.id, list.filter(o => o.needs.includes(t.id)).map(o => o.id)]));
// Everything something rests on, near and far.
export function behind(id, seen = new Set()) { for (const n of TECH[id].needs) if (!seen.has(n)) { seen.add(n); behind(n, seen); } return seen; }

function place() {
  const at = {}, rows = Object.fromEntries(Object.keys(FIELDS).map(f => [f, []])), eras = [];
  const width = { engines: 4, lines: 4, stations: 3, wagons: 3, savings: 4 }; // rows kept for each field
  let start = 0;
  ERAS.forEach(([name, year], e) => {
    let end = start;
    // Longer chains first within a year, so what others wait for goes to the left.
    for (const t of list.filter(o => eraOf(o) === e).sort((a, b) => a.year - b.year || behind(a.id).size - behind(b.id).size)) {
      let col = Math.max(start, ...t.needs.map(n => at[n].col + 1));
      const kin = t.needs.filter(n => TECH[n].branch === t.branch), taken = rows[t.branch];
      const own = kin.find(n => n.split(':')[0] === t.id.split(':')[0]) ?? kin[0], wish = own ? at[own].row : 0;
      let row = -1;
      for (; row < 0; row < 0 && col++) {
        const free = Array.from({ length: width[t.branch] }, (_, r) => r).filter(r => !taken[r]?.has(col));
        if (free.length) row = free.sort((a, b) => Math.abs(a - wish) - Math.abs(b - wish) || a - b)[0];
      }
      (taken[row] ??= new Set()).add(col);
      at[t.id] = { col, row };
      end = Math.max(end, col);
    }
    eras.push({ name, year, from: start, to: end });
    start = end + 1;
  });
  return { at, rows, eras, cols: start };
}

export function layout() {
  const { at, rows, eras, cols } = place(), bands = [], cards = {};
  let y = TOP;
  for (const [f, d] of Object.entries(FIELDS)) {
    bands.push({ id: f, name: d.name, aim: d.aim, y });
    for (const t of list) if (t.branch === f) cards[t.id] = { x: LEFT + at[t.id].col * PITCH.x, y: y + BAND + at[t.id].row * PITCH.y, col: at[t.id].col };
    y += BAND + rows[f].length * PITCH.y + 6;
    bands.at(-1).h = y - bands.at(-1).y;
  }
  // Lines leave on the right of a card, turn in the gap between columns, and pass long distances between the rows.
  const lines = [], taken = new Set(Object.values(cards).map(c => `${c.col},${c.y}`));
  const clear = (a, b, row) => { for (let c = a.col + 1; c < b.col; c++) if (taken.has(`${c},${row}`)) return false; return true; };
  for (const t of list) t.needs.forEach((n, i) => {
    if (t.needs.some(o => o !== n && behind(o).has(n))) return; // already implied by another line
    const a = cards[n], b = cards[t.id], x0 = a.x + CARD.w, y0 = a.y + CARD.h / 2, x1 = b.x, y1 = b.y + CARD.h / 2 + (i - (t.needs.length - 1) / 2) * 12;
    const lane = 14 + (Math.round(a.y / 7) % 5) * 7, turn = x0 + lane, last = b.x - GAP.x + lane;
    const points = [[x0, y0]];
    if (clear(a, b, a.y)) points.push([last, y0], [last, y1]); // straight along its own row, then up or down to the target
    else if (clear(a, b, b.y)) points.push([turn, y0], [turn, y1]);
    else {
      const between = b.y > a.y ? b.y - 5 - lane / 4 : b.y + CARD.h + 5 + lane / 4;
      points.push([turn, y0], [turn, between], [last, between], [last, y1]);
    }
    points.push([x1, y1]);
    lines.push({ from: n, to: t.id, d: rounded(points), points });
  });
  return {
    cards, lines, bands, width: LEFT * 2 + cols * PITCH.x - GAP.x, height: y + 10,
    eras: eras.map(e => ({ ...e, x: LEFT + e.from * PITCH.x - GAP.x / 2, w: (e.to - e.from + 1) * PITCH.x })),
  };
}

// A path through these points with its corners rounded off.
function rounded(points, r = 9) {
  const p = points.filter((q, i) => !i || Math.hypot(q[0] - points[i - 1][0], q[1] - points[i - 1][1]) > 0.5);
  let d = `M${p[0]}`;
  for (let i = 1; i < p.length - 1; i++) {
    const [a, b, c] = [p[i - 1], p[i], p[i + 1]], la = Math.hypot(b[0] - a[0], b[1] - a[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), k = Math.min(r, la / 2, lc / 2);
    const u = [b[0] + (a[0] - b[0]) / la * k, b[1] + (a[1] - b[1]) / la * k], v = [b[0] + (c[0] - b[0]) / lc * k, b[1] + (c[1] - b[1]) / lc * k];
    d += `L${u}Q${b} ${v}`;
  }
  return `${d}L${p.at(-1)}`;
}
