// Toetst de andere ploegsporten op uitslagen van ESPN.
// Gebruik: node scripts/backtest-sports.js [sport/competitie ...]
import { predictTeams } from '../js/model.js';
import { profileOf } from '../js/leagues.js';

const PLAN = { 'basketball/nba': ['2025-10', '2026-12'], 'hockey/nhl': ['2025-10', '2026-12'], 'football/nfl': ['2024-09', '2026-12'], 'baseball/mlb': ['2026-03', '2026-11'], 'basketball/wnba': ['2026-05', '2026-10'], 'australian-football/afl': ['2026-03', '2026-09'], 'rugby/267979': ['2024-09', '2026-12'], 'rugby/270559': ['2024-09', '2026-12'] };
const months = ([a, b]) => { const r = []; let [y, m] = a.split('-').map(Number); while (`${y}-${String(m).padStart(2, '0')}` <= b) { r.push(`${y}${String(m).padStart(2, '0')}`); if (++m > 12) { m = 1; y++; } } return r; };

async function run(key) {
  const [sport, league] = key.split('/'), found = new Map();
  await Promise.all(months(PLAN[key]).map(async (mo) => {
    const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${key}/scoreboard?dates=${mo}&limit=1000`);
    if (!r.ok) throw new Error(`${key} ${mo}: HTTP ${r.status}`);
    for (const e of (await r.json()).events || []) {
      const c = e.competitions[0], h = c.competitors.find((x) => x.homeAway === 'home'), a = c.competitors.find((x) => x.homeAway === 'away');
      if (!c.status?.type?.completed || !h || !a || (e.season?.type === 1 && sport !== 'rugby')) continue; // geen oefenduels
      found.set(e.id, { d: e.date, h: h.id, a: a.id, hs: +h.score, as: +a.score, n: !!c.neutralSite });
    }
  }));
  const ms = [...found.values()].sort((x, y) => new Date(x.d) - new Date(y.d));
  const games = {}; let table = {}, last = 0;
  const s = { n: 0, hit: 0, home: 0, ll: 0 };
  for (const m of ms) {
    const t = +new Date(m.d);
    if (t - last > 60 * 864e5) table = {}; // nieuw seizoen
    last = t;
    const p = predictTeams({ profile: profileOf(sport, league), homeGames: games[m.h], awayGames: games[m.a], table, date: m.d, neutral: m.n });
    if (p && m.hs !== m.as && t - new Date(ms[0].d) > 60 * 864e5) { const w = m.hs > m.as; s.n++; s.hit += (p.home > 0.5) === w; s.home += w; s.ll -= Math.log(w ? p.home : p.away); }
    for (const [me, op, gf, ga, v] of [[m.h, m.a, m.hs, m.as, 'home'], [m.a, m.h, m.as, m.hs, 'away']]) {
      (games[me] ??= []).push({ date: m.d, opp: op, venue: m.n ? 'neutral' : v, gf, ga });
      const r = (table[me] ??= { gp: 0, gf: 0, ga: 0 }); r.gp++; r.gf += gf; r.ga += ga;
    }
  }
  const q = s.home / s.n, base = -(q * Math.log(q) + (1 - q) * Math.log(1 - q));
  return `${key.padEnd(26)} n=${String(s.n).padStart(4)}  goed ${(100 * s.hit / s.n).toFixed(1)}%  altijd thuis ${(100 * q).toFixed(1)}%  logloss ${(s.ll / s.n).toFixed(4)} (basis ${base.toFixed(4)})`;
}
const keys = process.argv.slice(2);
for (const l of await Promise.all((keys.length ? keys : Object.keys(PLAN)).map(run))) console.log(l);
