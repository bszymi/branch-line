// Days, months and years.
import { FIRST_YEAR } from './data/index.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function dateOf(day) {
  let d = Math.floor(day) % 365, m = 0;
  while (d >= DAYS[m]) d -= DAYS[m++];
  const year = FIRST_YEAR + Math.floor(day / 365);
  return { day: d + 1, month: m, year, text: `${d + 1} ${MONTHS[m]} ${year}` };
}
