// Turning numbers and names into words. Anything from a saved game goes through esc before it becomes HTML.
import { CARGO } from '../sim/data/index.js';

export const $ = id => document.getElementById(id);
export const money = n => (n < 0 ? '-£' : '£') + Math.abs(Math.round(n)).toLocaleString('en-GB');
export const mph = v => `${Math.round(v * 37 / 5) * 5} mph`;
export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const amount = (cargo, n) => `${Math.floor(n).toLocaleString('en-GB')}${CARGO[cargo].unit}`;
export const cargoTag = (c, text = CARGO[c].name) => `<span class="cargo" style="--c:${CARGO[c].color}">${text}</span>`;
export const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const listed = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`;
export const plural = (n, one, many = one + (/(ch|sh|s|x)$/.test(one) ? 'es' : 's')) => `${n} ${n === 1 ? one : many}`;
export const short = name => name.split(/[ -]/)[0];
