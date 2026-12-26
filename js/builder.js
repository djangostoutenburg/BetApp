// Bet builder. Pure functies: geen netwerk, geen DOM.
// Een wedstrijd wordt vele malen nagespeeld. De kans op een combinatie is het deel van die
// wedstrijden waarin alles tegelijk uitkomt. Zo telt de samenhang tussen keuzes vanzelf mee.

export const RUNS = 40000;
// Gemiddelden per ploeg per wedstrijd en instellingen, geschat op 2.524 duels in vijf competities (2025-2026).
// spread: hoe sterk het spelbeeld schommelt. Wat de ene ploeg meer krijgt, krijgt de andere minder.
export const STATS = {
  corners: { mu: 4.95, home: 1.11, prior: 15, spread: 0.3 },
  cards: { mu: 2.04, home: 0.93, prior: 30, spread: 0 },
  sot: { mu: 4.65, home: 1.1, prior: 12, spread: 0.2 },
  shots: { mu: 13.5, home: 1.11, prior: 9, spread: 0.24 },
};
export const FIRST_HALF = 0.437; // aandeel van de doelpunten vóór rust

const val = (c, name) => { const x = (c.statistics || []).find((s) => s.name === name); const v = parseFloat(x?.displayValue); return Number.isFinite(v) ? v : null; };
/** Corners, kaarten, schoten en ruststand per gespeelde wedstrijd, uit een maandoverzicht. */
export function statRows(sb) {
  const out = [];
  for (const e of sb?.events || []) {
    const c = e.competitions?.[0]; if (!c?.status?.type?.completed) continue;
    const side = (w) => {
      const s = c.competitors.find((x) => x.homeAway === w); if (!s) return null;
      const ev = (c.details || []).filter((d) => String(d.team?.id) === String(s.id || s.team?.id));
      return { id: String(s.id || s.team?.id), goals: Number(s.score), corners: val(s, 'wonCorners'), shots: val(s, 'totalShots'), sot: val(s, 'shotsOnTarget'), cards: ev.filter((d) => d.yellowCard || d.redCard).length, ht: ev.filter((d) => d.scoringPlay && !d.shootout && /^([1-9]|[1-3]\d|4[0-5])'/.test(d.clock?.displayValue || '')).length };
    };
    const h = side('home'), a = side('away');
    if (h && a && h.corners !== null && a.corners !== null && h.shots + a.shots > 0) out.push({ id: String(e.id), date: e.date, h, a });
  }
  return out;
}

/** Verwacht aantal corners, kaarten en schoten per ploeg. rowsA mag uit een andere competitie komen (bekerduel). */
export function expectStats(rows, homeId, awayId, date, rowsA = rows) {
  const past = (rs) => rs.filter((r) => +new Date(r.date) < +new Date(date) - 36e5).map((r) => ({ ...r, w: 0.5 ** ((new Date(date) - new Date(r.date)) / 864e5 / 100) })); // recent telt zwaarder
  const H = past(rows), A = rowsA === rows ? H : past(rowsA), out = {};
  const mine = (rs, id) => rs.filter((r) => r.h.id === id || r.a.id === id);
  const gh = mine(H, homeId), ga = mine(A, awayId);
  for (const [k, p] of Object.entries(STATS)) {
    const avg = (rs) => { let s = 60 * p.mu, n = 60; for (const r of rs) { s += r.w * (r.h[k] + r.a[k]); n += 2 * r.w; } return s / n; };
    const all = (rs) => (rs.length ? rs.reduce((s, r) => s + r.h[k] + r.a[k], 0) / rs.length / 2 : p.mu); // ploegen vergelijken met het gemiddelde over dezelfde periode
    const rate = (gs, id, mu) => {
      let f = p.prior, g = p.prior;
      for (const r of gs) { const isH = r.h.id === id, me = isH ? r.h : r.a, op = isH ? r.a : r.h, e = isH ? p.home : 1 / p.home; f += me[k] / (mu * e); g += op[k] * e / mu; }
      return [f / (gs.length + p.prior), g / (gs.length + p.prior)]; // zelf, tegenstander
    };
    const mh = avg(H), ma = avg(A), rh = rate(gh, homeId, all(H)), ra = rate(ga, awayId, all(A)), mu = Math.sqrt(mh * ma);
    out[k] = [mu * rh[0] * ra[1] * p.home, mu * ra[0] * rh[1] / p.home];
  }
  return { ...out, n: Math.min(gh.length, ga.length) };
}

const PRIOR = { F: 0.36, M: 0.13, D: 0.05, G: 0 };
/** Aandeel van elke speler in de doelpunten, assists, schoten en kaarten van zijn ploeg, per wedstrijd die hij speelt. */
export function playerShares(players, avg) {
  const k = 6;
  return players.filter((p) => p.apps >= 3 && p.pos !== 'G').map((p) => {
    const pr = PRIOR[p.pos] ?? 0.1, per = (v, prior) => ((v || 0) + k * prior) / (p.apps + k);
    return { id: p.id, name: p.name, pos: p.pos, apps: p.apps, g: per(p.goals, pr) / avg.goals, as: per(p.assists, pr * 0.6) / avg.goals, s: per(p.sot, pr * 2.6) / avg.sot, c: per(p.cards, p.pos === 'F' ? 0.12 : 0.18) / avg.cards };
  });
}

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const tools = (seed) => {
  const u = rng(seed);
  const gauss = () => Math.sqrt(-2 * Math.log(u() || 1e-12)) * Math.cos(2 * Math.PI * u());
  const pois = (l) => { if (l <= 0) return 0; if (l > 40) return Math.max(0, Math.round(l + Math.sqrt(l) * gauss())); const L = Math.exp(-l); let k = 0, p = u(); while (p > L) { k++; p *= u(); } return k; };
  const binom = (n, p) => { let k = 0; for (let i = 0; i < n; i++) if (u() < p) k++; return k; };
  return { u, gauss, binom, pois };
};

/** Trekt een nummer uit cumulatieve kansen. Uitslagen worden gelijkmatig verdeeld in plaats van geloot, zodat ze precies met de voorspelling kloppen. */
const pickFrom = (cum, x) => { let lo = 0, hi = cum.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < x) lo = m + 1; else hi = m; } return lo; };

/** Speelt een wedstrijd n keer na en geeft kolommen met uitkomsten terug. */
export function simulate(pred, { stats = null, home = [], away = [], bestOf = 0, n = RUNS, seed = 2026 } = {}) {
  const base = pred.pre || pred, T = tools(seed), col = () => new Int16Array(n), out = { n };
  if (bestOf || pred.sets) { // sets: zoek de kans per set die bij de winstkans hoort
    const need = ((bestOf || 5) + 1) / 2, win = (q) => { let s = 0, c = 1; for (let l = 0; l < need; l++) { s += c * q ** need * (1 - q) ** l; c = c * (need + l) / (l + 1); } return s; };
    let lo = 0.01, hi = 0.99; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (win(m) < base.home) lo = m; else hi = m; }
    out.h = col(); out.a = col(); out.first = col();
    for (let i = 0; i < n; i++) { let h = 0, a = 0; while (h < need && a < need) { const w = T.u() < lo; if (!h && !a) out.first[i] = w ? 1 : 0; if (w) h++; else a++; } out.h[i] = h; out.a[i] = a; }
    return { ...out, type: 'sets', need };
  }
  if (base.grid) {
    const cum = []; let s = 0; for (const c of base.grid) cum.push(s += c.p);
    for (const k of ['h', 'a', 'h1', 'a1', 'ot']) out[k] = col();
    const pOt = base.score[0] / (base.score[0] + base.score[1]);
    if (stats) for (const k of ['hc', 'ac', 'hy', 'ay', 'hsot', 'asot', 'hsh', 'ash']) out[k] = col();
    const team = (list) => list.map((p) => ({ ...p, goals: new Uint8Array(n), assists: new Uint8Array(n), shots: new Uint8Array(n), card: new Uint8Array(n) }));
    const HP = team(home), AP = team(away);
    const cumOf = (l, k, max = 0.97) => { const t = l.reduce((x, p) => x + p[k], 0), f = t > max ? max / t : 1; let c = 0; return l.map((p) => (c += p[k] * f)); };
    const hand = (l, cums, key, times, i) => { for (let t = 0; t < times; t++) { const x = T.u(); if (cums.length && x < cums.at(-1)) l[pickFrom(cums, x)][key][i]++; } };
    const C = [HP, AP].map((l) => ({ g: cumOf(l, 'g'), as: cumOf(l, 'as', 0.75), s: cumOf(l, 's'), c: cumOf(l, 'c') }));
    // schoten op doel hangen samen met doelpunten: elk doelpunt is er ook één
    const extra = stats && [0, 1].map((j) => Math.max(0.3, stats.sot[j] - base.score[j]));
    const wide = stats && [0, 1].map((j) => Math.max(1, stats.shots[j] - stats.sot[j]));
    for (let i = 0; i < n; i++) {
      const g = base.grid[pickFrom(cum, (i + 0.5) / n * s)];
      out.h[i] = g.h; out.a[i] = g.a; out.h1[i] = T.binom(g.h, FIRST_HALF); out.a1[i] = T.binom(g.a, FIRST_HALF);
      out.ot[i] = g.h > g.a || (g.h === g.a && T.u() < pOt) ? 1 : 0;
      for (const [l, c, goals] of [[HP, C[0], g.h], [AP, C[1], g.a]]) { hand(l, c.g, 'goals', goals, i); hand(l, c.as, 'assists', goals, i); }
      if (stats) {
        const z = T.gauss(), up = (k) => Math.exp(z * STATS[k].spread - STATS[k].spread ** 2 / 2), dn = (k) => Math.exp(-z * STATS[k].spread - STATS[k].spread ** 2 / 2);
        out.hc[i] = T.pois(stats.corners[0] * up('corners')); out.ac[i] = T.pois(stats.corners[1] * dn('corners'));
        out.hy[i] = T.pois(stats.cards[0]); out.ay[i] = T.pois(stats.cards[1]);
        const eh = T.pois(extra[0] * up('sot')), ea = T.pois(extra[1] * dn('sot'));
        out.hsot[i] = g.h + eh; out.asot[i] = g.a + ea;
        out.hsh[i] = out.hsot[i] + T.pois(wide[0] * up('shots')); out.ash[i] = out.asot[i] + T.pois(wide[1] * dn('shots'));
        for (const [l, c, sv, y] of [[HP, C[0], eh, out.hy[i]], [AP, C[1], ea, out.ay[i]]]) { for (const p of l) p.shots[i] = p.goals[i]; hand(l, c.s, 'shots', sv, i); hand(l, c.c, 'card', y, i); }
      }
    }
    return { ...out, type: pred.hasDraw ? 'soccer' : 'goals', home: HP, away: AP, stats: !!stats };
  }
  if (pred.kind === 'normal') {
    out.h = col(); out.a = col();
    for (let i = 0; i < n; i++) {
      const m = base.margin + base.sigma * T.gauss(), t = base.total + base.sigmaTotal * T.gauss();
      let h = Math.max(0, Math.round((t + m) / 2)), a = Math.max(0, Math.round((t - m) / 2));
      if (h === a) { if (m > 0) h++; else a++; }
      out.h[i] = h; out.a[i] = a;
    }
    return { ...out, type: 'points' };
  }
  out.h = col(); out.a = col(); // alleen een winnaar
  for (let i = 0; i < n; i++) { const w = (i + 0.5) / n < base.home; out.h[i] = w ? 1 : 0; out.a[i] = w ? 0 : 1; }
  return { ...out, type: 'winner' };
}

const race = (q, to) => { let s = 0, c = 1; for (let l = 0; l < to; l++) { s += c * q ** to * (1 - q) ** l; c = c * (to + l) / (l + 1); } return s; };
/**
 * Darts: speel alle legs na. Het aantal 180'ers volgt uit het aantal legs en het tempo per leg.
 * Een speler heeft betere en mindere dagen (spreiding 18%), en wie die dag meer 180'ers gooit wint ook iets vaker legs.
 */
export function simulateDarts(pred, { format, rates, n = RUNS, seed = 180 }) {
  const T = tools(seed), out = { n, type: 'darts', format }, keys = ['h', 'a', 'lh', 'la', 'xh', 'xa', 'x1', 'first'];
  for (const k of keys) out[k] = new Int16Array(n);
  const win = (q) => (format.sets ? race(race(q, format.legs), format.to) : race(q, format.to));
  let lo = 0.02, hi = 0.98; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (win(m) < pred.home) lo = m; else hi = m; }
  const lg = Math.log(lo / (1 - lo)), S = 0.18;
  for (let i = 0; i < n; i++) {
    const za = T.gauss() * S, zb = T.gauss() * S, q = 1 / (1 + Math.exp(-lg - 0.3 * (za - zb)));
    let h = 0, a = 0, lh = 0, la = 0, l1 = 0;
    while (h < format.to && a < format.to) {
      if (!format.sets) { if (T.u() < q) h++; else a++; if (h + a === 1) out.first[i] = h; continue; }
      let x = 0, y = 0; const last = format.legs === 3 && h === format.to - 1 && a === h; // beslissende set: twee legs verschil, tot 6-5
      while (!((x >= format.legs || y >= format.legs) && (!last || Math.abs(x - y) > 1 || x + y >= 11))) if (T.u() < q) x++; else y++;
      if (!h && !a) { l1 = x + y; out.first[i] = x > y ? 1 : 0; }
      if (x > y) h++; else a++; lh += x; la += y;
    }
    if (!format.sets) { lh = h; la = a; }
    const N = lh + la, ra = rates[0] * Math.exp(za - S * S / 2), rb = rates[1] * Math.exp(zb - S * S / 2), f = [T.pois(l1 * ra), T.pois(l1 * rb)];
    out.h[i] = h; out.a[i] = a; out.lh[i] = lh; out.la[i] = la; out.x1[i] = f[0] + f[1];
    out.xh[i] = f[0] + T.pois((N - l1) * ra); out.xa[i] = f[1] + T.pois((N - l1) * rb);
  }
  return out;
}

// --- markten -------------------------------------------------------------
const nlNum = (x) => String(x).replace('.', ',');
const bits = (n, f) => { const b = new Uint32Array(Math.ceil(n / 32)); for (let i = 0; i < n; i++) if (f(i)) b[i >> 5] |= 1 << (i & 31); return b; };
const pop = (v) => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };
export function joint(options, n) {
  if (!options.length) return 0;
  let c = 0; const w = options[0].bits.length;
  for (let i = 0; i < w; i++) { let v = options[0].bits[i]; for (let j = 1; j < options.length; j++) v &= options[j].bits[i]; c += pop(v); }
  return c / n;
}

/** Alle markten met kansen: [{ cat, name, options: [{ id, label, full, p, bits }] }]. */
export function markets(sim, H, A, unit = 'doelpunten') {
  const list = [], { n, h, a } = sim;
  const add = (cat, name, key, opts, { min = 0.01, max = 0.99, note = '' } = {}) => {
    const options = opts.map(([k, label, f, full]) => { const b = bits(n, f); return { id: `${key}:${k}`, group: key, cat, label, full: full || `${name}: ${label}`, bits: b, p: joint([{ bits: b }], n) }; }).filter((o) => o.p >= min && o.p <= max);
    if (options.length) list.push({ cat, name, note, options });
  };
  const ou = (cat, name, key, f, lines, what) => add(cat, name, key, lines.flatMap((l) => [[`o${l}`, `Meer dan ${nlNum(l)}`, (i) => f(i) > l, `Meer dan ${nlNum(l)} ${what}`], [`u${l}`, `Minder dan ${nlNum(l)}`, (i) => f(i) < l, `Minder dan ${nlNum(l)} ${what}`]]), { min: 0.03, max: 0.97 });
  const half = (c, k) => Array.from({ length: k }, (_, i) => Math.max(0, Math.floor(c - k / 2) + i) + 0.5).filter((x, i, l) => l.indexOf(x) === i);
  const mean = (f) => { let s = 0; for (let i = 0; i < n; i++) s += f(i); return s / n; };

  if (sim.type === 'winner') { add('Uitslag', 'Winnaar', 'win', [['h', H, (i) => h[i] > a[i], `${H} wint`], ['a', A, (i) => a[i] > h[i], `${A} wint`]]); return list; }
  if (sim.type === 'darts') {
    const { lh, la, xh, xa, x1, format: { to, sets } } = sim, w = sets ? 'sets' : 'legs', C = '180’s';
    const around = (f, k) => half(mean(f), k), tot = (i) => xh[i] + xa[i], N = (i) => lh[i] + la[i];
    ou(C, 'Totaal aantal 180’s', 'x', tot, around(tot, 8), '180’s');
    add(C, 'Meeste 180’s', 'xm', [['1', H, (i) => xh[i] > xa[i], `${H} gooit de meeste 180’s`], ['x', 'Evenveel', (i) => xh[i] === xa[i], 'Evenveel 180’s'], ['2', A, (i) => xa[i] > xh[i], `${A} gooit de meeste 180’s`]]);
    ou(C, `180’s van ${H}`, 'xh', (i) => xh[i], around((i) => xh[i], 6), `180’s van ${H}`);
    ou(C, `180’s van ${A}`, 'xa', (i) => xa[i], around((i) => xa[i], 6), `180’s van ${A}`);
    add(C, 'Handicap 180’s', 'xd', [1, 2, 3].flatMap((k) => [[`h-${k}`, `${H} -${k},5`, (i) => xh[i] - xa[i] > k, `${H} gooit er minstens ${k + 1} meer`], [`a-${k}`, `${A} -${k},5`, (i) => xa[i] - xh[i] > k, `${A} gooit er minstens ${k + 1} meer`]]));
    add(C, 'Beide spelers gooien er minstens', 'xb', [1, 2, 3, 4, 5].map((k) => [`${k}`, `${k}`, (i) => xh[i] >= k && xa[i] >= k, `Allebei minstens ${k} ${k === 1 ? 'keer 180' : '180’s'}`]));
    add(C, 'Wint en gooit de meeste 180’s', 'xw', [['h', H, (i) => h[i] > a[i] && xh[i] > xa[i], `${H} wint en gooit de meeste 180’s`], ['a', A, (i) => a[i] > h[i] && xa[i] > xh[i], `${A} wint en gooit de meeste 180’s`]]);
    if (sets) ou(C, '180’s in de eerste set', 'x1', (i) => x1[i], [0.5, 1.5, 2.5, 3.5], '180’s in de eerste set');
    add('Uitslag', 'Winnaar', 'win', [['h', H, (i) => h[i] > a[i], `${H} wint`], ['a', A, (i) => a[i] > h[i], `${A} wint`]]);
    const R = Array.from({ length: to }, (_, l) => l);
    add('Uitslag', `Uitslag in ${w}`, 'setscore', [...R.map((l) => [`${to}-${l}`, `${to}-${l}`, (i) => h[i] === to && a[i] === l]), ...R.map((l) => [`${l}-${to}`, `${l}-${to}`, (i) => a[i] === to && h[i] === l])]);
    add('Uitslag', sets ? 'Eerste set' : 'Eerste leg', 'set1', [['h', H, (i) => sim.first[i] === 1, `${H} wint de eerste ${sets ? 'set' : 'leg'}`], ['a', A, (i) => sim.first[i] === 0, `${A} wint de eerste ${sets ? 'set' : 'leg'}`]]);
    const K = Array.from({ length: Math.min(5, to - 1) }, (_, k) => k + 1);
    add('Handicap', `Handicap in ${w}`, 'hcp', K.flatMap((k) => [[`h-${k}`, `${H} -${k},5`, (i) => h[i] - a[i] > k], [`a+${k}`, `${A} +${k},5`, (i) => h[i] - a[i] <= k], [`a-${k}`, `${A} -${k},5`, (i) => a[i] - h[i] > k], [`h+${k}`, `${H} +${k},5`, (i) => a[i] - h[i] <= k]]), { min: 0.03, max: 0.97 });
    if (sets) ou('Legs en sets', 'Aantal sets', 'sets', (i) => h[i] + a[i], Array.from({ length: to - 1 }, (_, i) => to + i + 0.5), 'sets');
    ou('Legs en sets', 'Aantal legs', 'lt', N, sets ? around(N, 7) : Array.from({ length: to - 1 }, (_, i) => to + i + 0.5).slice(-7), 'legs');
    ou('Legs en sets', `Legs van ${H}`, 'llh', (i) => lh[i], around((i) => lh[i], 5).filter((x) => sets || x < to), `legs van ${H}`);
    ou('Legs en sets', `Legs van ${A}`, 'lla', (i) => la[i], around((i) => la[i], 5).filter((x) => sets || x < to), `legs van ${A}`);
    return list;
  }
  if (sim.type === 'sets') {
    const k = sim.need;
    add('Uitslag', 'Winnaar', 'win', [['h', H, (i) => h[i] > a[i], `${H} wint`], ['a', A, (i) => a[i] > h[i], `${A} wint`]]);
    add('Uitslag', 'Uitslag in sets', 'setscore', [...Array.from({ length: k }, (_, l) => [`${k}-${l}`, `${k}-${l}`, (i) => h[i] === k && a[i] === l]), ...Array.from({ length: k }, (_, l) => [`${l}-${k}`, `${l}-${k}`, (i) => a[i] === k && h[i] === l])]);
    add('Sets', 'Eerste set', 'set1', [['h', H, (i) => sim.first[i] === 1, `${H} wint de eerste set`], ['a', A, (i) => sim.first[i] === 0, `${A} wint de eerste set`]]);
    ou('Sets', 'Aantal sets', 'sets', (i) => h[i] + a[i], Array.from({ length: k - 1 }, (_, i) => k + i + 0.5), 'sets');
    add('Sets', 'Wint minstens één set', 'one', [['h', H, (i) => h[i] > 0, `${H} wint minstens één set`], ['a', A, (i) => a[i] > 0, `${A} wint minstens één set`]]);
    return list;
  }
  if (sim.type === 'points') {
    const m = Math.round(mean((i) => h[i] - a[i])), sd = Math.sqrt(mean((i) => (h[i] - a[i] - m) ** 2)), step = Math.max(1, Math.round(sd / 5));
    add('Uitslag', 'Winnaar', 'win', [['h', H, (i) => h[i] > a[i], `${H} wint`], ['a', A, (i) => a[i] > h[i], `${A} wint`]]);
    const ls = [...new Set([-3, -2, -1, 0, 1, 2, 3].map((x) => m + x * step - 0.5))];
    const sg = (x) => `${x > 0 ? '+' : ''}${nlNum(x)}`;
    add('Handicap', `Handicap (${unit})`, 'hcp', ls.flatMap((l) => [[`h${l}`, `${H} ${sg(-l)}`, (i) => h[i] - a[i] > l], [`a${l}`, `${A} ${sg(l)}`, (i) => h[i] - a[i] < l]]), { min: 0.03, max: 0.97 });
    const lines = (f) => { const c = Math.round(mean(f)), s = Math.max(1, Math.round(Math.sqrt(mean((i) => (f(i) - c) ** 2)) / 4)); return [-3, -2, -1, 0, 1, 2, 3].map((x) => c + x * s + 0.5).filter((x) => x > 0); };
    ou('Totalen', `Totaal ${unit}`, 'tot', (i) => h[i] + a[i], lines((i) => h[i] + a[i]), unit);
    ou('Totalen', `${unit[0].toUpperCase() + unit.slice(1)} ${H}`, 'th', (i) => h[i], lines((i) => h[i]), `${unit} van ${H}`);
    ou('Totalen', `${unit[0].toUpperCase() + unit.slice(1)} ${A}`, 'ta', (i) => a[i], lines((i) => a[i]), `${unit} van ${A}`);
    const w = Math.max(2, Math.round(sd / 2)), mar = (f, l) => [[`${l}1`, `${l === 'h' ? H : A} met 1 tot ${w}`, (i) => f(i) >= 1 && f(i) <= w], [`${l}2`, `${l === 'h' ? H : A} met ${w + 1} tot ${2 * w}`, (i) => f(i) > w && f(i) <= 2 * w], [`${l}3`, `${l === 'h' ? H : A} met meer dan ${2 * w}`, (i) => f(i) > 2 * w]];
    add('Handicap', 'Winstmarge', 'margin', [...mar((i) => h[i] - a[i], 'h'), ...mar((i) => a[i] - h[i], 'a')]);
    return list;
  }
  // doelpuntensporten
  const { h1, a1 } = sim, soccer = sim.type === 'soccer', three = (x, y) => [['1', H, (i) => x(i) > y(i)], ['x', 'Gelijk', (i) => x(i) === y(i)], ['2', A, (i) => x(i) < y(i)]];
  const hh = (i) => h[i], aa = (i) => a[i], gl = unit;
  if (!soccer) add('Uitslag', 'Winnaar, inclusief verlenging', 'win', [['h', H, (i) => sim.ot[i] === 1, `${H} wint`], ['a', A, (i) => sim.ot[i] === 0, `${A} wint`]]);
  add('Uitslag', soccer ? 'Uitslag' : 'Uitslag na reguliere speeltijd', '1x2', [['1', H, (i) => h[i] > a[i], `${H} wint${soccer ? '' : ' in reguliere tijd'}`], ['x', 'Gelijk', (i) => h[i] === a[i], 'Gelijkspel'], ['2', A, (i) => a[i] > h[i], `${A} wint${soccer ? '' : ' in reguliere tijd'}`]]);
  add('Uitslag', 'Dubbele kans', 'dc', [['1x', `${H} of gelijk`, (i) => h[i] >= a[i]], ['12', `${H} of ${A}`, (i) => h[i] !== a[i]], ['x2', `Gelijk of ${A}`, (i) => h[i] <= a[i]]]);
  for (const k of [1, 2]) add('Uitslag', `Handicap ${H} -${k}`, `eh${k}`, [['1', `${H} -${k}`, (i) => h[i] - k > a[i], `${H} wint met ${k + 1} of meer`], ['x', 'Gelijk', (i) => h[i] - k === a[i], `${H} wint met precies ${k}`], ['2', `${A} +${k}`, (i) => h[i] - k < a[i], `${A} +${k}`]]);
  for (const k of [1, 2]) add('Uitslag', `Handicap ${A} -${k}`, `ea${k}`, [['1', `${H} +${k}`, (i) => h[i] + k > a[i], `${H} +${k}`], ['x', 'Gelijk', (i) => h[i] + k === a[i], `${A} wint met precies ${k}`], ['2', `${A} -${k}`, (i) => h[i] + k < a[i], `${A} wint met ${k + 1} of meer`]]);
  if (soccer) add('Uitslag', 'Wint zonder tegendoelpunt', 'nil', [['h', H, (i) => h[i] > 0 && !a[i], `${H} wint zonder tegendoelpunt`], ['a', A, (i) => a[i] > 0 && !h[i], `${A} wint zonder tegendoelpunt`]]);
  ou('Doelpunten', `Totaal ${gl}`, 'tot', (i) => h[i] + a[i], soccer ? [0.5, 1.5, 2.5, 3.5, 4.5, 5.5] : half(mean((i) => h[i] + a[i]), 6), gl);
  add('Doelpunten', 'Beide teams scoren', 'btts', [['j', 'Ja', (i) => h[i] > 0 && a[i] > 0, 'Beide teams scoren'], ['n', 'Nee', (i) => !h[i] || !a[i], 'Niet beide teams scoren']]);
  ou('Doelpunten', `${gl[0].toUpperCase() + gl.slice(1)} ${H}`, 'th', hh, [0.5, 1.5, 2.5, 3.5, 4.5], `${gl} van ${H}`);
  ou('Doelpunten', `${gl[0].toUpperCase() + gl.slice(1)} ${A}`, 'ta', aa, [0.5, 1.5, 2.5, 3.5, 4.5], `${gl} van ${A}`);
  add('Doelpunten', 'Even of oneven', 'oe', [['o', 'Oneven', (i) => (h[i] + a[i]) % 2 === 1, `Oneven aantal ${gl}`], ['e', 'Even', (i) => (h[i] + a[i]) % 2 === 0, `Even aantal ${gl}`]]);
  if (!soccer) return list;
  const cs = []; for (let x = 0; x < 6; x++) for (let y = 0; y < 6; y++) cs.push([`${x}-${y}`, `${x}-${y}`, (i) => h[i] === x && a[i] === y]);
  add('Exacte uitslag', 'Exacte uitslag', 'cs', cs);
  list.at(-1).options.sort((x, y) => y.p - x.p);
  const h2 = (i) => h[i] - h1[i], a2 = (i) => a[i] - a1[i], tag = (l, s) => l.map(([k, n_, f]) => [k, n_, f, `${n_ === 'Gelijk' ? 'Gelijk' : `${n_} wint`} ${s}`]);
  add('Helften', 'Ruststand', 'ht', [['1', H, (i) => h1[i] > a1[i], `${H} leidt bij rust`], ['x', 'Gelijk', (i) => h1[i] === a1[i], 'Gelijk bij rust'], ['2', A, (i) => a1[i] > h1[i], `${A} leidt bij rust`]]);
  add('Helften', 'Tweede helft', '2h', tag(three(h2, a2), 'in de tweede helft'));
  const nm = { 1: H, x: 'Gelijk', 2: A }, r = (x, y) => (x > y ? '1' : x < y ? '2' : 'x');
  add('Helften', 'Rust en eindstand', 'htft', ['1', 'x', '2'].flatMap((x) => ['1', 'x', '2'].map((y) => [`${x}${y}`, `${nm[x]} / ${nm[y]}`, (i) => r(h1[i], a1[i]) === x && r(h[i], a[i]) === y])));
  ou('Helften', 'Doelpunten eerste helft', 't1', (i) => h1[i] + a1[i], [0.5, 1.5, 2.5], 'doelpunten voor rust');
  ou('Helften', 'Doelpunten tweede helft', 't2', (i) => h2(i) + a2(i), [0.5, 1.5, 2.5], 'doelpunten na rust');
  add('Helften', 'Helft met de meeste doelpunten', 'mh', [['1', 'Eerste helft', (i) => h1[i] + a1[i] > h2(i) + a2(i)], ['x', 'Evenveel', (i) => h1[i] + a1[i] === h2(i) + a2(i)], ['2', 'Tweede helft', (i) => h1[i] + a1[i] < h2(i) + a2(i)]]);
  add('Helften', 'Scoort in beide helften', 'sb', [['h', H, (i) => h1[i] > 0 && h2(i) > 0, `${H} scoort in beide helften`], ['a', A, (i) => a1[i] > 0 && a2(i) > 0, `${A} scoort in beide helften`]]);
  const ps = [...sim.home.map((p) => [p, H, 'h']), ...sim.away.map((p) => [p, A, 'a'])];
  const who = (cat, name, key, f, label, note) => { add(cat, name, key, ps.map(([p, t, s]) => [`${s}${p.id}`, `${p.name} (${t})`, (i) => f(p, i), `${p.name} ${label}`]), { min: 0.015, note }); const l = list.at(-1); if (l?.name === name) { l.options.sort((x, y) => y.p - x.p); l.options = l.options.slice(0, 24); l.options.forEach((o) => { o.group = `${key}${o.id}`; }); } };
  if (ps.length) {
    const nt = 'Kans als de speler meedoet. Kijk dus naar de opstelling.';
    who('Spelers', 'Doelpunt', 'gs', (p, i) => p.goals[i] > 0, 'scoort', nt);
    who('Spelers', 'Twee of meer doelpunten', 'g2', (p, i) => p.goals[i] > 1, 'scoort 2 of meer', nt);
    who('Spelers', 'Assist', 'as', (p, i) => p.assists[i] > 0, 'geeft een assist', nt);
    who('Spelers', 'Doelpunt of assist', 'ga', (p, i) => p.goals[i] + p.assists[i] > 0, 'scoort of geeft een assist', nt);
    if (sim.stats) {
      who('Spelers', 'Schot op doel', 's1', (p, i) => p.shots[i] > 0, 'heeft een schot op doel', nt);
      who('Spelers', 'Twee of meer schoten op doel', 's2', (p, i) => p.shots[i] > 1, 'heeft 2 of meer schoten op doel', nt);
      who('Kaarten', 'Speler krijgt een kaart', 'pc', (p, i) => p.card[i] > 0, 'krijgt een kaart', nt);
    }
  }
  if (sim.stats) {
    const three2 = (key, cat, name, x, y, what) => add(cat, name, key, [['1', H, (i) => x[i] > y[i], `${H} meeste ${what}`], ['x', 'Evenveel', (i) => x[i] === y[i], `Evenveel ${what}`], ['2', A, (i) => y[i] > x[i], `${A} meeste ${what}`]]);
    const block = (cat, what, key, x, y, kT, kP) => {
      ou(cat, `Totaal ${what}`, key, (i) => x[i] + y[i], half(mean((i) => x[i] + y[i]), kT), what);
      three2(`${key}m`, cat, `Meeste ${what}`, x, y, what);
      ou(cat, `${H}: ${what}`, `${key}h`, (i) => x[i], half(mean((i) => x[i]), kP), `${what} voor ${H}`);
      ou(cat, `${A}: ${what}`, `${key}a`, (i) => y[i], half(mean((i) => y[i]), kP), `${what} voor ${A}`);
    };
    block('Corners', 'corners', 'co', sim.hc, sim.ac, 7, 5);
    block('Kaarten', 'kaarten', 'ca', sim.hy, sim.ay, 6, 4);
    block('Schoten', 'schoten op doel', 'so', sim.hsot, sim.asot, 7, 5);
    block('Schoten', 'schoten', 'sh', sim.hsh, sim.ash, 7, 5);
  }
  return list;
}

/** Voorbeeldcombinaties rond een gewenste kans: keuzes uit verschillende markten die elkaar versterken. */
export function suggest(list, n, targets = [0.5, 0.25, 0.1], must = null) {
  const groups = ['x', 'xh', 'xa', 'xm', 'lt', '1x2', 'win', 'dc', 'tot', 'btts', 'th', 'ta', 'hcp', 'co', 'ca', 'so', 'setscore', 'sets', 'set1'];
  const all = list.flatMap((m) => m.options);
  const pool = all.filter((o) => groups.includes(o.group) && o.p >= 0.3 && o.p <= 0.86).concat(all.filter((o) => /^(gs|s1)/.test(o.group) && o.p >= 0.25).sort((a, b) => b.p - a.p).slice(0, 6));
  const pairs = new Map(), key = (i, j) => i * 1000 + j;
  for (let i = 0; i < pool.length; i++) for (let j = i + 1; j < pool.length; j++) {
    if (pool[i].group === pool[j].group) continue;
    const q = joint([pool[i], pool[j]], n);
    if (q > 0.05 && q < 0.94 * Math.min(pool[i].p, pool[j].p)) pairs.set(key(i, j), q); // de een mag niet al uit de ander volgen
  }
  const best = targets.map(() => null);
  for (const k of pairs.keys()) {
    const i = Math.floor(k / 1000), j = k % 1000;
    for (let l = j + 1; l < pool.length; l++) {
      if (!pairs.has(key(i, l)) || !pairs.has(key(j, l))) continue;
      const legs = [pool[i], pool[j], pool[l]], prod = legs.reduce((s, o) => s * o.p, 1);
      if (prod > 0.62 || prod < 0.025) continue;
      if (must && !legs.some((o) => must.test(o.group))) continue;
      const q = joint(legs, n);
      targets.forEach((t, x) => { const off = Math.abs(Math.log(q / t)); if (off > 0.22) return; const cats = new Set(legs.map((o) => o.cat)).size, sc = Math.min(q / prod, 1.5) + 0.25 * cats - off - 0.2 * legs.filter((o) => /:u|^btts:n/.test(o.id)).length + (legs.some((o) => /^(gs|s1)/.test(o.group)) ? 0.15 : 0); if (!best[x] || sc > best[x].sc) best[x] = { sc, legs, p: q, prod }; });
    }
  }
  return best.filter(Boolean);
}
