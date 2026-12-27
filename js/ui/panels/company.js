// Rivals and accounts.
import { esc, money, plural, cargoTag, amount } from '../format.js';
import { STYLES, BANKRUPT, LOAN_RATE, LOAN_MAX, LOAN_STEP, FARES } from '../../sim/data/index.js';

export const companyPanels = {
  companiesPanel() {
    const { g } = this, list = [...g.companies].sort((a, b) => g.valueOf(b) - g.valueOf(a)), last = c => c.books.at(-2)?.income ?? 0;
    const top = Math.max(1, ...list.map(c => g.valueOf(c)));
    return ['Railway companies', `<section>${list.map((c, i) => `<div class="firm"><div class="pairs"><dt><span class="cargo" style="--c:${c.color}">${i + 1}. ${c.id ? esc(c.name) : `<strong>${esc(c.name)}</strong> (you)`}</span></dt><dd>${money(g.valueOf(c))}</dd></div><div class="bar" style="--c:${c.color}"><i style="width:${Math.max(0, Math.round(g.valueOf(c) / top * 100))}%"></i></div><p class="note">${plural(g.trainsOf(c).length, 'train')}, ${plural(g.stationsOf(c).length, 'station')}, ${money(last(c))} in fares last year${c.style ? `. ${STYLES[c.style].about}` : ''}</p></div>`).join('')}</section>
      <section><p class="note">${g.companies.length > 1 ? 'Companies are ranked by what they are worth. You can cross a rival’s track squarely or go over or under it, but not run on it. Where you both call, better service wins the cargo.' : 'You have this map to yourself. Start a new map from the menu to play against others.'}</p></section>`];
  },
  moneyPanel() {
    const { g } = this, years = g.books.slice(-2).reverse();
    const rows = [['Fares and freight', 'income', 1], ['Crew, fuel and track', 'running', -1], ['Maintenance', 'maintenance', -1], ['Interest', 'interest', -1], ['Trains', 'trains', -1], ['Construction', 'building', -1], ['Research', 'research', -1]];
    const total = b => rows.reduce((n, [, k, s]) => n + b[k] * s, 0);
    return ['Accounts', `<section><table><thead><tr><th></th>${years.map(b => `<th>${b.year}</th>`).join('')}</tr></thead><tbody>${rows.map(([n, k, s]) => `<tr><th>${n}</th>${years.map(b => `<td>${money(b[k] ? b[k] * s : 0)}</td>`).join('')}</tr>`).join('')}</tbody><tfoot><tr><th>Balance</th>${years.map(b => `<td>${money(total(b))}</td>`).join('')}</tr></tfoot></table></section>
      <section><dl class="pairs"><dt>Cash</dt><dd>${money(g.cash)}</dd>${g.cash < 0 ? `<dt class="warn">Left before bankruptcy</dt><dd>${money(g.cash - BANKRUPT)}</dd>` : ''}<dt>Loan, at ${+(LOAN_RATE * g.me.level.interest * 100).toFixed(1)}% a year</dt><dd>${money(g.loan)}</dd></dl><div class="row" style="margin-top:10px"><button class="plain" data-act="borrow" ${g.loan >= LOAN_MAX ? 'disabled' : ''}>Borrow ${money(LOAN_STEP)}</button><button class="plain" data-act="repay" ${!g.loan || g.cash < LOAN_STEP ? 'disabled' : ''}>Repay ${money(LOAN_STEP)}</button></div></section>
      <section><h3>What you charge</h3>${[['passengers', 'Passengers'], ['freight', 'Freight']].map(([k, n]) => `<div class="fare"><span>${n}</span><div class="tabs" role="group" aria-label="${n} fares">${[-1, 0, 1].map(v => `<button data-act="fare" data-v="${k}:${v}" aria-pressed="${g.me.fares[k] === v}">${FARES[v].name}</button>`).join('')}</div></div>`).join('')}<p class="note">Low fares pay 20% less and win customers from rivals. High fares pay 20% more, but fewer people choose you unless your trains are comfortable.</p></section>
      <section><h3>Carried so far</h3><dl class="pairs">${Object.entries(g.carried).filter(([c, n]) => n || ['passengers', 'coal'].includes(c)).map(([c, n]) => `<dt>${cargoTag(c)}</dt><dd>${amount(c, n)}</dd>`).join('')}</dl></section>`];
  },
};
