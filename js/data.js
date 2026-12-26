// Haalt per wedstrijd op wat het model nodig heeft en maakt de voorspelling.
import { api } from './api.js';
import * as P from './parse.js';
import { predictTeams, predictRanked, predictRecords, predictField } from './model.js';
import { leagueOf, profileOf, LEAGUE_STRENGTH } from './leagues.js';

const soft = (p) => p.catch(() => null);
const seasonNow = () => new Date().getFullYear();

/** Rugby (union en league) kent geen ploegprogramma in de bron: gebruik de uitslagen van de hele competitie, per maand. */
async function rugbyGames(sport, league, id) {
  const now = new Date();
  const months = Array.from({ length: 14 }, (_, i) => { const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)); return d.toISOString().slice(0, 7).replace('-', ''); });
  const all = await Promise.all(months.map((m) => soft(api.month(sport, league, m))));
  if (all.every((x) => !x)) throw new Error('Geen uitslagen');
  return all.flatMap((sb) => P.games({ events: (sb?.events || []).filter((e) => e.competitions?.[0]?.competitors?.some((c) => String(c.id) === String(id))) }, id)).sort((a, b) => new Date(b.date) - new Date(a.date));
}

/** Gespeelde wedstrijden van dit en het vorige seizoen. */
export async function teamGames(sport, league, id, season, { all = false, post = false } = {}) {
  if (sport === 'rugby' || sport === 'rugby-league') return rugbyGames(sport, league, id);
  if (sport === 'cricket') return [];
  const y = Number(season) || seasonNow();
  const jobs = sport === 'soccer'
    ? [y, y - 1].map((s) => api.schedule(sport, all ? 'all' : league, id, { season: s }))
    : [[y, 2], ...(post ? [[y, 3]] : []), [y - 1, 2]].map(([s, t]) => api.schedule(sport, league, id, sport === 'australian-football' ? { season: s } : { season: s, seasontype: t }));
  const done = await Promise.allSettled(jobs);
  if (done.every((d) => d.status === 'rejected')) throw done[0].reason;
  const seen = new Map();
  for (const d of done) if (d.status === 'fulfilled') for (const g of P.games(d.value, id)) seen.set(g.id, g);
  return [...seen.values()].sort((a, b) => new Date(b.date) - new Date(a.date));
}
export const table = async (sport, league, season) => P.standings(await api.standings(sport, league, season));

const isLeague = (slug) => /^[a-z]{3}\.\d$/.test(slug || '');
const isNational = (slug) => !/^(uefa|fifa|caf|conmebol|concacaf|afc)\./.test(slug);
function homeLeague(games) {
  const n = {}; for (const g of games) if (isLeague(g.league)) n[g.league] = (n[g.league] || 0) + 1;
  return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || null;
}
function strengthOf(slug) {
  if (!slug) return null;
  const top = LEAGUE_STRENGTH[slug.replace(/\d$/, '1')] ?? 0.75;
  return top * 0.65 ** (Number(slug.at(-1)) - 1); // lagere divisie: ruwe aanname, niet gemeten
}

/** Bekerduel of toernooi: beoordeel elke ploeg op de eigen competitie en verreken het niveauverschil. */
async function cupInput(m) {
  const [hg, ag] = await Promise.all([m.home.id, m.away.id].map((id) => teamGames('soccer', m.league, id, m.season, { all: true })));
  const hl = homeLeague(hg), al = homeLeague(ag);
  if (isNational(m.league) && !hl !== !al) return { homeGames: [], awayGames: [], table: {}, weak: true, shown: [hg, ag] }; // amateurclub: geen vergelijkbare cijfers
  if (!hl || !al) return { homeGames: hg, awayGames: ag, table: {}, strength: null, weak: true, shown: [hg, ag] };
  const ts = await Promise.all([...new Set([hl, al])].map((l) => soft(table('soccer', l, m.season))));
  return { homeGames: hg.filter((g) => g.league === hl), awayGames: ag.filter((g) => g.league === al), table: Object.assign({}, ...ts.map((t) => t?.table)), strength: hl === al ? null : { home: strengthOf(hl), away: strengthOf(al) }, weak: hl !== al, shown: [hg, ag] };
}

export async function predictMatch(m) {
  if (m.sport === 'cricket') return { pred: null };
  if (m.sport === 'darts') { const { predictDarts } = await import('./darts-data.js'); return predictDarts(m); }
  if (m.kind === 'teams') {
    const lg = leagueOf(m.sport, m.league);
    let inp;
    if (m.sport === 'soccer' && (lg?.cup || !isLeague(m.league))) inp = await cupInput(m);
    else {
      const post = m.seasonType === 3;
      const [homeGames, awayGames, t] = await Promise.all([teamGames(m.sport, m.league, m.home.id, m.season, { post }), teamGames(m.sport, m.league, m.away.id, m.season, { post }), soft(table(m.sport, m.league, m.season))]);
      inp = { homeGames, awayGames, table: t?.table || {}, strength: null, shown: [homeGames, awayGames] };
    }
    const live = m.state === 'in' && m.home.score !== null && m.sport !== 'volleyball' ? { home: m.home.score, away: m.away.score, remaining: P.remaining(m) } : null;
    const pred = predictTeams({ ...inp, profile: profileOf(m.sport, m.league), date: m.date, neutral: m.neutral || !!lg?.neutral, live });
    if (pred && inp.weak) pred.confidence = 'laag';
    // Universiteitscompetities zijn niet getoetst en kennen grote niveauverschillen.
    if (pred && m.sport === 'lacrosse') pred.confidence = 'laag'; // in de toets nauwelijks beter dan gokken
    if (pred?.confidence === 'hoog' && ['cfb', 'college'].includes(profileOf(m.sport, m.league))) pred.confidence = 'gemiddeld';
    return { pred, homeGames: inp.shown[0], awayGames: inp.shown[1] };
  }
  if (m.sport === 'tennis') {
    const rk = P.rankings(await api.rankings(m.sport, m.league));
    const a = rk.get(m.home.id), b = rk.get(m.away.id);
    const pred = a || b ? predictRanked(a?.rank || 200, b?.rank || 200) : null; // buiten de top 150: reken met plek 200
    if (pred && !(a && b)) pred.confidence = 'laag';
    return { pred, homeRank: a, awayRank: b };
  }
  if (m.sport === 'mma') {
    const rec = (s) => { const r = /^(\d+)-(\d+)/.exec(s || ''); return r ? { w: +r[1], l: +r[2] } : null; };
    return { pred: predictRecords(rec(m.home.record), rec(m.away.record)) };
  }
  return { pred: null };
}

/** Kansen voor een race op basis van WK-punten; voor de eerste race telt het vorige seizoen. */
export async function predictRace(f) {
  let st = await soft(table(f.sport, f.league, f.season)), season = f.season;
  let rows = st?.groups[0]?.rows.filter((r) => r.person) || [];
  if (rows.reduce((s, r) => s + (r.pts || 0), 0) < 50) { season = f.season - 1; st = await soft(table(f.sport, f.league, season)); rows = st?.groups[0]?.rows.filter((r) => r.person) || []; }
  return { season, list: predictField(rows.slice(0, 24).map((r) => ({ id: r.id, name: r.name, logo: r.logo, points: r.pts || 0 }))) };
}
