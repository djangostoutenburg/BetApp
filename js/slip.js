// De bon en de geschiedenis. Alles blijft in de browser van de gebruiker.
const KEY = 'betapp.bon', HIST = 'betapp.bets';
const read = (k, d) => { try { const x = JSON.parse(localStorage.getItem(k)); return x ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* opslag uitgeschakeld */ } dispatchEvent(new Event('betapp:bon')); };

let mem = null; // ook bruikbaar als opslag uit staat
export const slip = () => (mem ??= ((x) => (x && Array.isArray(x.matches) ? x : { matches: [], odds: '', stake: '10' }))(read(KEY, null)));
export const saveSlip = (s) => { mem = s; write(KEY, s); };
export const clearSlip = () => saveSlip({ matches: [], odds: '', stake: slip().stake });
/** Keuzes voor één wedstrijd vervangen; zonder keuzes verdwijnt de wedstrijd van de bon. */
export function setMatch(match, legs, p) {
  const s = slip(), i = s.matches.findIndex((x) => x.key === match.key), row = { ...match, legs, p };
  const matches = s.matches.slice(); if (!legs.length) { if (i >= 0) matches.splice(i, 1); } else if (i >= 0) matches[i] = row; else matches.push(row);
  saveSlip({ ...s, matches, odds: '' }); // andere keuzes, dus de oude quotering geldt niet meer
}
export const legsOf = (key) => slip().matches.find((x) => x.key === key)?.legs || [];
export const count = () => slip().matches.reduce((n, m) => n + m.legs.length, 0);
export const chance = (matches) => matches.reduce((p, m) => p * m.p, matches.length ? 1 : 0);
export const parse = (t) => { const v = parseFloat(String(t ?? '').trim().replace(',', '.')); return Number.isFinite(v) && v > 0 ? v : null; };
/** Wat levert een inzet op, en wat gemiddeld als het model gelijk heeft? */
export function value(p, odds, stake) {
  if (!(p > 0) || !(odds > 1)) return null;
  return { implied: 1 / odds, payout: stake * odds, expected: stake * (p * odds - 1), edge: p * odds - 1 };
}
export const bets = () => { const x = read(HIST, []); return Array.isArray(x) ? x : []; };
export const saveBet = () => { const s = slip(), odds = parse(s.odds), stake = parse(s.stake); if (!s.matches.length || !(odds > 1) || !stake) return false; write(HIST, [{ id: Date.now(), matches: s.matches, p: chance(s.matches), odds, stake, status: 'open' }, ...bets()]); clearSlip(); return true; };
export const setStatus = (id, status) => write(HIST, bets().map((b) => (b.id === id ? { ...b, status } : b)));
export const removeBet = (id) => write(HIST, bets().filter((b) => b.id !== id));
export function totals(list) {
  const done = list.filter((b) => b.status !== 'open'), won = done.filter((b) => b.status === 'won');
  const staked = done.reduce((s, b) => s + b.stake, 0), back = won.reduce((s, b) => s + b.stake * b.odds, 0);
  return { open: list.length - done.length, done: done.length, won: won.length, staked, back, result: back - staked, expected: done.reduce((s, b) => s + b.p, 0) };
}
