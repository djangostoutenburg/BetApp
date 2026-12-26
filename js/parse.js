// Vertaalt de antwoorden van de bron naar één eigen vorm. Geen netwerk, geen DOM.
import { sportOf } from './leagues.js';

const list = (x) => (Array.isArray(x) ? x : []);
const score = (s) => { const v = typeof s === 'object' && s ? s.value ?? s.displayValue : s; return v === undefined || v === null || v === '' || !Number.isFinite(+v) ? null : +v; };
const logoOf = (o) => o?.logo || o?.logos?.[0]?.href || o?.headshot?.href || o?.headshot || o?.flag?.href || null;

export function record(c) {
  const r = list(c?.records).concat(list(c?.record)).find((x) => !x.type || x.type === 'total' || x.name === 'overall') || list(c?.records)[0];
  return r?.summary || r?.displayValue || null;
}

export function side(c) {
  const o = c?.team || c?.athlete || c?.roster || {};
  return {
    id: String(c?.id ?? o.id ?? ''), person: !c?.team, name: o.displayName || o.fullName || o.name || 'Nog onbekend', short: o.shortDisplayName || o.shortName || o.displayName || o.name || 'Nog onbekend', abbr: o.abbreviation || '',
    logo: logoOf(o), color: o.color || null, alt: o.alternateColor || null, country: o.flag?.alt || null, score: score(c?.score), winner: c?.winner === true || c?.winner === 'true', text: typeof c?.score === 'string' && /[/(]/.test(c.score) ? c.score.replace(/ ?\(.*$/, '') : null, record: record(c), form: typeof c?.form === 'string' ? c.form : null,
    sets: list(c?.linescores).map((l) => ({ v: l.value, tb: l.tiebreak })),
  };
}

const american = (x) => { const n = parseFloat(String(x ?? '').replace('EVEN', '100')); return Number.isFinite(n) && n ? n : null; };
export function market(o, sport) {
  if (!o) return null;
  const ml = (k, alt) => american(alt?.moneyLine) ?? american(o.moneyline?.[k]?.close?.odds);
  const home = ml('home', o.homeTeamOdds), away = ml('away', o.awayTeamOdds), draw = ml('draw', o.drawOdds);
  if (sport === 'soccer' && !draw) return null; // zonder gelijkspel kloppen de kansen niet
  const line = (x) => Number(String(x?.close?.line ?? '').replace(/^[ou]/, '')), total = Number(o.overUnder) || null, T = o.total, same = T && line(T.over) === total && line(T.under) === total;
  const op = (k) => american(o.moneyline?.[k]?.open?.odds), open = op('home') && op('away') && (sport !== 'soccer' || op('draw')) ? { home: op('home'), draw: op('draw'), away: op('away') } : null;
  return home && away ? { provider: o.provider?.name || 'Bookmaker', home, away, draw, total, over: same ? american(T.over.close.odds) : american(o.overOdds), under: same ? american(T.under.close.odds) : american(o.underOdds), open } : null;
}

export function match(c, ev, sport, league) {
  const cs = list(c.competitors);
  const h = cs.find((x) => x.homeAway === 'home') || cs[0], a = cs.find((x) => x !== h);
  const st = c.status || ev?.status || {}, t = st.type || {};
  return {
    id: String(c.id ?? ev?.id), eventId: String(ev?.id ?? c.id), sport, league, kind: sportOf(sport)?.kind || 'teams', date: c.date || ev?.date,
    season: ev?.season?.year, seasonType: ev?.season?.type, neutral: !!c.neutralSite && sport !== 'cricket',
    title: ev?.name || '', round: (c.round?.displayName === 'Final' ? 'Finals' : c.round?.displayName) || (sport === 'mma' ? c.type?.abbreviation : null) || list(c.notes).find((n) => n.headline)?.headline || null,
    state: t.state || 'pre', completed: !!t.completed || (sport === 'cricket' && t.state === 'post'), detail: t.shortDetail || t.description || '', statusName: t.name || '', clock: st.displayClock || '', clockSec: Number(st.clock) || 0, period: Number(st.period) || 0,
    venue: c.venue?.fullName || null, city: c.venue?.address?.city || null, home: side(h), away: side(a), market: market(list(c.odds).find(Boolean), sport),
  };
}

/** Alle duels uit een speeldag; tennistoernooien worden uitgesplitst in partijen. */
export function matches(sb, sport, league) {
  return list(sb?.events).flatMap((ev) => {
    if (sport === 'tennis') return list(ev.groupings).filter((g) => /singles/i.test(g.grouping?.slug || g.grouping?.displayName || '')).flatMap((g) => list(g.competitions)).map((c) => match(c, ev, sport, league));
    return list(ev.competitions).slice(0, sport === 'mma' ? undefined : 1).map((c) => match(c, ev, sport, league));
  }).filter((m) => m.home.id && m.away.id && m.date);
}

/** Evenement met een heel deelnemersveld (race, golftoernooi). */
export function field(ev, sport, league) {
  const cs = list(ev.competitions);
  const t = ev.status?.type || {};
  return {
    id: String(ev.id), sport, league, kind: 'field', name: ev.name, date: ev.date, end: ev.endDate || ev.date, season: ev.season?.year, state: t.state || 'pre', completed: !!t.completed, detail: t.description || '',
    venue: ev.circuit?.fullName || cs[0]?.venue?.fullName || null, city: ev.circuit?.address?.city || null, country: ev.circuit?.address?.country || null,
    sessions: cs.map((c) => ({
      id: String(c.id), type: c.type?.abbreviation || '', date: c.date, state: c.status?.type?.state || 'pre', completed: !!c.status?.type?.completed, round: Number(c.status?.period) || 0,
      entrants: list(c.competitors).map((x) => ({ ...side(x), order: x.order ?? 999, toPar: x.score ?? null, rounds: list(x.linescores).filter((l) => Number.isFinite(l.value) && l.value > 50).map((l) => l.value) })).sort((x, y) => x.order - y.order),
    })),
  };
}

/** Gespeelde wedstrijden van één ploeg, klaar voor het model. */
export function games(sched, teamId) {
  return list(sched?.events).flatMap((ev) => {
    const c = ev.competitions?.[0]; if (!c?.status?.type?.completed) return [];
    const me = list(c.competitors).find((x) => String(x.id ?? x.team?.id) === String(teamId)), op = list(c.competitors).find((x) => x !== me);
    if (!me || !op) return [];
    const gf = score(me.score), ga = score(op.score); if (gf === null || ga === null) return [];
    return [{ id: String(ev.id), date: ev.date || c.date, opp: String(op.id ?? op.team?.id), oppName: op.team?.shortDisplayName || op.team?.displayName || '', oppLogo: logoOf(op.team), venue: c.neutralSite ? 'neutral' : me.homeAway === 'home' ? 'home' : 'away', gf, ga, league: ev.league?.slug || null, leagueName: ev.league?.shortName || ev.league?.name || null }];
  });
}
export const upcoming = (sched, sport, league) => list(sched?.events).filter((ev) => ev.competitions?.[0] && !ev.competitions[0].status?.type?.completed && ev.competitions[0].status?.type?.state !== 'post').map((ev) => match({ ...ev.competitions[0], id: ev.id }, ev, sport, ev.league?.slug || league)).sort((a, b) => new Date(a.date) - new Date(b.date));

/** Standen: groepen met rijen, plus een totaaltabel voor het model. */
export function standings(d) {
  const groups = [];
  const walk = (n, name) => {
    if (n?.standings?.entries?.length) {
      groups.push({ name: n.name || name || '', rows: n.standings.entries.map((en) => {
        const by = {}; for (const s of list(en.stats)) by[s.name] ??= s;
        const v = (k) => { const x = Number(by[k]?.value); return Number.isFinite(x) ? x : null; };
        const o = en.team || en.athlete || {};
        // Niet elke sport levert losse kolommen; het totaal ("11-3") is dan de betrouwbare bron.
        const [ow, ol, ot] = (/^(\d+)-(\d+)(?:-(\d+))?/.exec(by.overall?.displayValue || by.overall?.summary || '') || []).slice(1).map((x) => +(x || 0));
        const w = v('wins') ?? v('gamesWon') ?? ow ?? 0, l = v('losses') ?? v('gamesLost') ?? ol ?? 0, t = v('ties') ?? v('gamesDrawn') ?? ot ?? 0, otl = v('otLosses') ?? 0;
        const gp = v('gamesPlayed') ?? w + l + t + otl;
        const gf = v('pointsFor') ?? (v('avgPointsFor') ?? 0) * gp, ga = v('pointsAgainst') ?? (v('avgPointsAgainst') ?? 0) * gp;
        return { id: String(o.id ?? ''), person: !en.team, name: o.displayName || o.name || '', short: o.shortDisplayName || o.displayName || o.name || '', logo: logoOf(o), note: en.note?.description || null, rank: v('rank') || v('playoffSeed') || null, gp, w, l: l, t, otl, gf, ga, pts: v('championshipPts') ?? v('points'), winPct: v('winPercent') ?? v('leagueWinPercent') };
      }) });
      const g = groups.at(-1);
      if (g.rows.every((r) => r.rank)) g.rows.sort((x, y) => x.rank - y.rank);
    }
    list(n?.children).forEach((c) => walk(c, n?.name));
  };
  walk(d, '');
  const table = {};
  for (const g of groups) for (const r of g.rows) if (!r.person && r.id && r.gp > 0 && r.gf + r.ga > 0 && !(table[r.id]?.gp >= r.gp)) table[r.id] = { gp: r.gp, gf: r.gf, ga: r.ga };
  return { groups, table };
}

export function rankings(d) {
  const m = new Map();
  for (const r of list(d?.rankings?.[0]?.ranks)) m.set(String(r.athlete?.id), { rank: r.current, points: r.points, previous: r.previous, name: r.athlete?.displayName, age: r.athlete?.age, logo: logoOf(r.athlete), country: r.athlete?.citizenshipCountry?.abbreviation || r.athlete?.flagAltText || null });
  return m;
}

/** Welk deel van de speeltijd nog over is (0 tot 1). */
const CLOCK = { basketball: [4, 720], football: [4, 900], hockey: [3, 1200], 'australian-football': [4, 1200], lacrosse: [4, 900], 'field-hockey': [4, 900] };
export function remaining(m) {
  if (m.state === 'post') return 0;
  if (m.state === 'pre') return 1;
  if (m.sport === 'soccer') return m.period > 2 ? Math.max(0.02, (7200 - m.clockSec) / 5400) : Math.max(0.02, 1 - m.clockSec / 5400);
  if (m.sport === 'rugby' || m.sport === 'rugby-league') return Math.max(0.02, 1 - Math.min(m.clockSec, 4800) / 4800);
  if (m.sport === 'baseball') return Math.max(0.05, (9.5 - m.period) / 9);
  let [n, len] = CLOCK[m.sport] || [4, 720];
  if (m.league === 'wnba' || m.league === 'nbl') len = 600;
  if (m.league === 'mens-college-basketball') { n = 2; len = 1200; }
  if (m.league === 'womens-college-basketball') len = 600;
  if (m.period > n) return 0.03;
  return Math.max(0.01, Math.min(1, ((n - m.period) * len + Math.min(m.clockSec, len)) / (n * len)));
}
