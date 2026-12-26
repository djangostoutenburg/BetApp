// Rekenmodel. Pure functies: geen netwerk, geen DOM.
//
// Een wedstrijd uit het verleden van een ploeg ziet er zo uit:
//   { date: ISO-string, opp: id, venue: 'home'|'away'|'neutral', gf: number, ga: number }
// De stand (table) is { [id]: { gp, gf, ga } } met totalen over het seizoen.

export const PARAMS = {
  soccer:   { kind: 'poisson', mu: 1.4, home: 1.12, prior: 8, halfLife: 400, draw: true, rho: -0.05, calm: 0.4, unit: 'doelpunten', line: 2.5 },
  hockey:   { kind: 'poisson', mu: 3.05, home: 1.02, prior: 80, halfLife: 500, draw: false, rho: 0, unit: 'goals', line: 5.5 },
  basketball: { kind: 'normal', mu: 113, home: 1.6, prior: 4, halfLife: 60, sigma: 15, sigmaTotal: 19, unit: 'punten' },
  wnba:     { kind: 'normal', mu: 82, home: 1.6, prior: 3, halfLife: 250, sigma: 12.6, sigmaTotal: 17, unit: 'punten' },
  college:  { kind: 'normal', mu: 74, home: 3, prior: 6, halfLife: 90, sigma: 11.5, sigmaTotal: 16, unit: 'punten' },
  football: { kind: 'normal', mu: 22.5, home: 1.9, prior: 3, halfLife: 120, sigma: 13, sigmaTotal: 13.5, unit: 'punten' },
  cfb:      { kind: 'normal', mu: 27, home: 2.5, prior: 4, halfLife: 150, sigma: 16, sigmaTotal: 17, unit: 'punten' },
  baseball: { kind: 'normal', mu: 4.45, home: 0.1, prior: 40, halfLife: 500, sigma: 4.6, sigmaTotal: 4.5, unit: 'runs' },
  rugby:    { kind: 'normal', mu: 27, home: 7.5, prior: 5, halfLife: 270, sigma: 18, sigmaTotal: 17, unit: 'punten' },
  top14:    { kind: 'normal', mu: 26.5, home: 10.5, prior: 5, halfLife: 270, sigma: 15.5, sigmaTotal: 16, unit: 'punten' },
  league13: { kind: 'normal', mu: 23, home: 1.5, prior: 8, halfLife: 150, sigma: 19, sigmaTotal: 17, unit: 'punten' },
  nbl:      { kind: 'normal', mu: 93, home: 1.2, prior: 8, halfLife: 60, sigma: 14.5, sigmaTotal: 18, unit: 'punten' },
  gleague:  { kind: 'normal', mu: 116, home: 1, prior: 8, halfLife: 60, sigma: 14.3, sigmaTotal: 19, unit: 'punten' },
  lacrosse: { kind: 'normal', mu: 11, home: 0.2, prior: 8, halfLife: 150, sigma: 4.4, sigmaTotal: 5, unit: 'doelpunten' },
  chockey:  { kind: 'poisson', mu: 2.92, home: 1.06, prior: 8, halfLife: 150, draw: false, rho: 0, unit: 'goals', line: 5.5 },
  fieldhockey: { kind: 'poisson', mu: 2.15, home: 1.12, prior: 8, halfLife: 400, draw: false, rho: 0, unit: 'doelpunten', line: 3.5 },
  volleyball: { kind: 'normal', mu: 1.85, home: 0.4, prior: 2, halfLife: 300, sigma: 2, sigmaTotal: 1, unit: 'sets', sets: true },
  afl:      { kind: 'normal', mu: 84, home: 5.6, prior: 3, halfLife: 500, sigma: 33, sigmaTotal: 30, unit: 'punten' },
};

const DAY = 864e5;
export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/** Normale verdelingsfunctie (Abramowitz & Stegun 7.1.26). */
export function normCdf(x) {
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const erf = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
  return x >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
}

function poissonRow(lambda, n) {
  const row = [Math.exp(-lambda)];
  for (let k = 1; k <= n; k++) row.push(row[k - 1] * lambda / k);
  return row;
}

/** Gemiddelde score per ploeg per wedstrijd in de competitie, met terugval op het sportgemiddelde. */
export function leagueAverage(table, p) {
  let gp = 0, gf = 0;
  for (const t of Object.values(table || {})) { gp += t.gp; gf += t.gf; }
  const k = 60; // zoveel ploegwedstrijden weegt het algemene sportgemiddelde mee
  return (gf + k * p.mu) / (gp + k);
}

/** Alleen wedstrijden van vóór de aftrap tellen; anders "voorspelt" het model met kennis achteraf. */
export const before = (games, date) =>
  (games || []).filter((g) => +new Date(g.date) < +new Date(date) - 36e5 && Number.isFinite(g.gf) && Number.isFinite(g.ga));

const weight = (g, date, halfLife) => 0.5 ** ((new Date(date) - new Date(g.date)) / DAY / halfLife);

/** Aanval en verdediging, gecorrigeerd voor tegenstander en thuisvoordeel. */
export function rate(games, table, p, mu, date) {
  const poisson = p.kind === 'poisson';
  let n = 0, a = 0, d = 0, ea = 0, ed = 0;
  for (const g of games) {
    const w = weight(g, date, p.halfLife);
    const o = table?.[g.opp];
    const sign = g.venue === 'home' ? 1 : g.venue === 'away' ? -1 : 0;
    n += w;
    if (poisson) {
      const oa = o ? (o.gf + p.prior) / (o.gp * mu + p.prior) : 1;
      const od = o ? (o.ga + p.prior) / (o.gp * mu + p.prior) : 1;
      a += w * g.gf; d += w * g.ga;
      ea += w * mu * od * p.home ** sign;
      ed += w * mu * oa * p.home ** -sign;
    } else {
      const oa = o ? (o.gf - o.gp * mu) / (o.gp + p.prior) : 0;
      const od = o ? (o.ga - o.gp * mu) / (o.gp + p.prior) : 0;
      a += w * (g.gf - mu - od - sign * p.home / 2);
      d += w * (g.ga - mu - oa + sign * p.home / 2);
    }
  }
  return poisson
    ? { attack: (a + p.prior) / (ea + p.prior), defence: (d + p.prior) / (ed + p.prior), n }
    : { attack: a / (n + p.prior), defence: d / (n + p.prior), n };
}

function scoreGrid(lh, la, rho, start) {
  const N = 14;
  const h = poissonRow(lh, N), a = poissonRow(la, N);
  const cells = [];
  let sum = 0;
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    let q = h[i] * a[j];
    // Dixon-Coles: lage scores zijn licht afhankelijk. Alleen zinvol vanaf 0-0.
    if (rho && !start[0] && !start[1]) {
      if (!i && !j) q *= 1 - lh * la * rho;
      else if (!i && j === 1) q *= 1 + lh * rho;
      else if (i === 1 && !j) q *= 1 + la * rho;
      else if (i === 1 && j === 1) q *= 1 - rho;
    }
    sum += q;
    cells.push({ h: i + start[0], a: j + start[1], p: q });
  }
  for (const c of cells) c.p /= sum;
  return cells;
}

function outcome(rh, ra, p, mu, neutral, live, edge = 1) {
  const f = live ? clamp(live.remaining, 0, 1) : 1;
  const start = live ? [live.home, live.away] : [0, 0];
  if (p.kind === 'poisson') {
    const hf = neutral ? 1 : p.home;
    let lh = mu * rh.attack * ra.defence * hf * edge, la = mu * ra.attack * rh.defence / hf / edge;
    const calm = (mu * mu / (lh * la)) ** ((p.calm || 0) / 2); // totaal iets naar het gemiddelde, verhouding blijft gelijk
    lh = clamp(lh * calm, 0.15, 9); la = clamp(la * calm, 0.15, 9);
    const grid = scoreGrid(lh * f, la * f, f === 1 ? p.rho : 0, start);
    let home = 0, draw = 0, away = 0, over = 0, both = 0;
    for (const c of grid) {
      if (c.h > c.a) home += c.p; else if (c.h < c.a) away += c.p; else draw += c.p;
      if (c.h + c.a > p.line) over += c.p;
      if (c.h && c.a) both += c.p;
    }
    if (!p.draw) { // verlenging: gelijkspel wordt verdeeld naar verhouding van sterkte
      home += draw * lh / (lh + la); away += draw * la / (lh + la); draw = 0;
    }
    return { home, draw, away, score: [start[0] + lh * f, start[1] + la * f], over, both, grid };
  }
  const hfa = neutral ? 0 : p.home;
  const eh = Math.max(0, mu + rh.attack + ra.defence + hfa / 2);
  const ea = Math.max(0, mu + ra.attack + rh.defence - hfa / 2);
  const margin = start[0] - start[1] + (eh - ea) * f;
  const home = f === 0 ? (margin > 0 ? 1 : margin < 0 ? 0 : 0.5) : normCdf(margin / (p.sigma * Math.sqrt(f)));
  const score = [start[0] + eh * f, start[1] + ea * f];
  return { home, draw: 0, away: 1 - home, score, margin, total: score[0] + score[1], sigma: p.sigma * Math.sqrt(f), sigmaTotal: p.sigmaTotal * Math.sqrt(f) };
}

/**
 * Voorspel een duel tussen twee ploegen.
 * strength = { home, away }: sterkte van de eigen competitie, voor duels tussen verschillende competities.
 * live = { home, away, remaining } met remaining tussen 0 en 1 (deel van de speeltijd dat nog komt).
 */
export function predictTeams({ profile, homeGames, awayGames, table, date, neutral = false, live = null, strength = null }) {
  const p = PARAMS[profile];
  if (!p) return null;
  const hg = before(homeGames, date), ag = before(awayGames, date);
  if (hg.length < 3 || ag.length < 3) return null; // te weinig om iets zinnigs te zeggen
  const mu = leagueAverage(table, p);
  const rh = rate(hg, table, p, mu, date), ra = rate(ag, table, p, mu, date);
  const lv = strength ? strength.home / strength.away : 1;
  const res = outcome(rh, ra, p, mu, neutral, live, lv);

  // Uitleg: hoeveel procentpunt verandert de thuiskans als je één onderdeel weglaat?
  const pre = live ? outcome(rh, ra, p, mu, neutral, null, lv) : res;
  const avg = p.kind === 'poisson' ? 1 : 0;
  const edge = (x) => x.home - x.away;
  const flat = (r, k) => ({ ...r, [k]: avg });
  const recent = (gs) => gs.slice().sort((x, y) => new Date(y.date) - new Date(x.date)).slice(5);
  const older = [recent(hg), recent(ag)];
  const factors = [
    { key: 'attack', delta: edge(pre) - edge(outcome(flat(rh, 'attack'), flat(ra, 'attack'), p, mu, neutral, null, lv)) },
    { key: 'defence', delta: edge(pre) - edge(outcome(flat(rh, 'defence'), flat(ra, 'defence'), p, mu, neutral, null, lv)) },
  ];
  if (!neutral) factors.push({ key: 'home', delta: edge(pre) - edge(outcome(rh, ra, p, mu, true, null, lv)) });
  if (older[0].length >= 5 && older[1].length >= 5) {
    factors.push({ key: 'form', delta: edge(pre) - edge(outcome(rate(older[0], table, p, mu, date), rate(older[1], table, p, mu, date), p, mu, neutral, null, lv)) });
  }
  if (lv !== 1) factors.push({ key: 'league', delta: edge(pre) - edge(outcome(rh, ra, p, mu, neutral, null)) });
  const n = Math.min(hg.length, ag.length);
  return {
    type: 'teams', kind: p.kind, unit: p.unit, line: p.line, sets: !!p.sets, hasDraw: !!p.draw, ...res, pre,
    ratings: { home: rh, away: ra }, mu, factors, games: n,
    confidence: n >= 15 ? 'hoog' : n >= 8 ? 'gemiddeld' : 'laag',
  };
}

/** Kans op over/onder een lijn, voor sporten met een normaal verdeeld totaal. */
export const overLine = (pred, line) => (pred.grid ? pred.grid.reduce((s, c) => s + (c.h + c.a > line ? c.p : 0), 0) / pred.grid.reduce((s, c) => s + c.p, 0) : !(pred.sigmaTotal > 0) ? 0 : 1 - normCdf((line - pred.total) / pred.sigmaTotal));

/** Tennis: verhouding tussen de wereldranglijstposities. */
export function predictRanked(rankA, rankB, b = 0.6) {
  if (!(rankA > 0) || !(rankB > 0)) return null;
  const home = 1 / (1 + (rankA / rankB) ** b);
  return { type: 'duel', basis: 'ranking', home, draw: 0, away: 1 - home, confidence: 'gemiddeld' };
}

/** Vechtsport: winstpercentage, sterk naar 50% getrokken bij weinig partijen. */
export function predictRecords(a, b) {
  if (!a || !b || a.w + a.l < 3 || b.w + b.l < 3) return null;
  const logit = (r) => Math.log((r.w + 4) / (r.l + 4));
  const home = 1 / (1 + Math.exp(-0.7 * (logit(a) - logit(b))));
  return { type: 'duel', basis: 'record', home, draw: 0, away: 1 - home, confidence: 'laag' };
}

/** Vaste reeks "toevalsgetallen", zodat dezelfde invoer altijd dezelfde uitkomst geeft. */
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/**
 * Race met veel deelnemers: simuleer uitslagen uit sterktes (Plackett-Luce via Gumbel-trekkingen).
 * entrants = [{ id, points }] met seizoenspunten.
 */
export function predictField(entrants, runs = 4000) {
  const total = entrants.reduce((s, e) => s + (e.points || 0), 0);
  if (entrants.length < 3 || total <= 0) return null;
  const base = total / entrants.length * 0.12; // ook wie nog geen punten heeft houdt een kleine kans
  const logs = entrants.map((e) => 1.15 * Math.log((e.points || 0) + base));
  const win = entrants.map(() => 0), podium = entrants.map(() => 0);
  const rand = rng(12345);
  for (let r = 0; r < runs; r++) {
    logs.map((l, i) => [l - Math.log(-Math.log(rand() || 1e-12)), i]).sort((x, y) => y[0] - x[0]).slice(0, 3)
      .forEach(([, i], pos) => { podium[i]++; if (!pos) win[i]++; });
  }
  return entrants.map((e, i) => ({ ...e, win: win[i] / runs, podium: podium[i] / runs })).sort((x, y) => y.win - x.win || y.podium - x.podium);
}

/** Zelf invullen: sterkte 0-100 per kant, plus thuisvoordeel in punten. */
export function predictManual(a, b, { homeEdge = 0, draw = 0 } = {}) {
  const e = 1 / (1 + 10 ** (-(a - b + homeEdge) / 40));
  const d = draw * 4 * e * (1 - e);
  return { type: 'duel', home: e * (1 - d), draw: d, away: (1 - e) * (1 - d) };
}

export const fairOdds = (p) => (p > 0.005 ? 1 / p : null);
/** Quoteringen naar kansen, met de marge van de bookmaker eruit. */
export function impliedFromDecimal(odds) {
  const inv = odds.map((o) => (o > 1 ? 1 / o : 0));
  const s = inv.reduce((x, y) => x + y, 0);
  return s > 0 ? inv.map((x) => x / s) : null;
}
export const americanToDecimal = (m) => (m > 0 ? 1 + m / 100 : m < 0 ? 1 + 100 / -m : null);

/** Golf: simuleer de resterende ronden vanaf de huidige stand (par = slagen boven of onder par). */
export function predictLeaderboard(entrants, roundsLeft, runs = 3000) {
  const es = entrants.filter((e) => Number.isFinite(e.par)).sort((a, b) => a.par - b.par).slice(0, 60);
  if (es.length < 3) return null;
  const sd = 2.8 * Math.sqrt(Math.max(roundsLeft, 0.15)), rand = rng(777);
  const win = es.map(() => 0), podium = es.map(() => 0);
  for (let r = 0; r < runs; r++) {
    es.map((e, i) => [e.par + sd * Math.sqrt(-2 * Math.log(rand() || 1e-12)) * Math.cos(2 * Math.PI * rand()), i]).sort((x, y) => x[0] - y[0]).slice(0, 3).forEach(([, i], pos) => { podium[i]++; if (!pos) win[i]++; });
  }
  return es.map((e, i) => ({ ...e, win: win[i] / runs, podium: podium[i] / runs })).sort((x, y) => y.win - x.win);
}
