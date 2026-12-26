// Haalt op wat de bet builder nodig heeft: corners, kaarten en schoten per wedstrijd, en spelerscijfers.
import { api } from './api.js';
import { statRows, expectStats, playerShares } from './builder.js';

const soft = (p) => p.catch(() => null);
const isLeague = (s) => /^[a-z]{3}\.\d$/.test(s || '');
function months(iso, k = 9) {
  const d = new Date(Math.min(Date.now(), +new Date(iso)));
  return Array.from({ length: k }, (_, i) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)).toISOString().slice(0, 7).replace('-', ''));
}
const rowsOf = async (league, iso) => { const m = new Map(); for (const sb of await Promise.all(months(iso).map((x) => soft(api.month('soccer', league, x))))) for (const r of statRows(sb)) m.set(r.id, r); return [...m.values()]; };
/** Eigen competitie van een ploeg, ook als het duel een bekerwedstrijd is. */
function ownLeague(m, games) {
  if (isLeague(m.league)) return m.league;
  const n = {}; for (const g of games || []) if (isLeague(g.league)) n[g.league] = (n[g.league] || 0) + 1;
  return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || null;
}
export function rosterPlayers(d) {
  return (d?.athletes || []).flatMap((x) => x.items || [x]).filter((x) => x?.displayName && x.statistics).map((x) => {
    const st = {}; for (const c of x.statistics?.splits?.categories || []) for (const s of c.stats || []) st[s.name] = s.value;
    return { id: String(x.id), name: x.displayName, pos: x.position?.abbreviation || 'M', apps: st.appearances || 0, goals: st.totalGoals || 0, assists: st.goalAssists || 0, sot: st.shotsOnTarget || 0, cards: (st.yellowCards || 0) + (st.redCards || 0), out: (x.injuries || []).length > 0 };
  });
}
function squad(players, lineup) {
  if (!players.length) return [];
  const games = Math.max(...players.map((p) => p.apps), 1), sum = (k) => players.reduce((s, p) => s + p[k], 0) / games;
  const avg = { goals: Math.max(sum('goals'), 0.7), sot: Math.max(sum('sot'), 2.5), cards: Math.max(sum('cards'), 1.2) };
  const names = lineup?.length ? new Set(lineup) : null;
  return playerShares(players.filter((p) => (names ? names.has(p.id) : !p.out)), avg).sort((a, b) => b.g - a.g);
}
export async function soccerInput(m, r, sum) {
  const lh = ownLeague(m, r.homeGames), la = ownLeague(m, r.awayGames);
  const ro = (l, s) => (l ? soft(api.roster('soccer', l, s.id)) : null);
  const [rh, ra, ph, pa] = await Promise.all([lh ? rowsOf(lh, m.date) : [], la && la !== lh ? rowsOf(la, m.date) : null, ro(lh, m.home), ro(la, m.away)]);
  const st = rh.length ? expectStats(rh, m.home.id, m.away.id, m.date, ra || rh) : null;
  const line = (s) => { const x = (sum?.rosters || []).find((y) => String(y.team?.id) === String(s.id)) || null; const l = (x?.roster || []).filter((y) => y.starter); return l.length >= 11 ? l.map((y) => String(y.athlete?.id)) : null; };
  const lh_ = line(m.home), la_ = line(m.away);
  return { stats: st && st.n >= 4 ? st : null, home: squad(rosterPlayers(ph), lh_), away: squad(rosterPlayers(pa), la_), lineup: !!(lh_ && la_) };
}
