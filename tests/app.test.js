import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../js/model.js';
import * as P from '../js/parse.js';
import { html, raw, safeUrl, sameName, metric, sourceDays, addDays } from '../js/util.js';

const near = (a, b, e = 1e-3) => assert.ok(Math.abs(a - b) < e, `${a} is niet ${b}`);
const DATE = '2026-12-26T15:00:00Z';
const run = (gf, ga, n = 20) => Array.from({ length: n }, (_, i) => ({ date: new Date(Date.parse(DATE) - (i + 1) * 7 * 864e5).toISOString(), opp: `x${i}`, venue: i % 2 ? 'home' : 'away', gf, ga }));

test('kansen tellen op tot 1 en de sterkere ploeg is favoriet', () => {
  for (const [profile, hi, lo] of [['soccer', 3, 1], ['hockey', 4, 2], ['basketball', 120, 105], ['football', 30, 17]]) {
    const p = M.predictTeams({ profile, homeGames: run(hi, lo), awayGames: run(lo, hi), table: {}, date: DATE });
    near(p.home + p.draw + p.away, 1); assert.ok(p.home > 0.6, profile);
    if (profile !== 'soccer') assert.equal(p.draw, 0);
  }
});
test('gelijke ploegen op neutraal terrein zijn symmetrisch', () => {
  for (const profile of Object.keys(M.PARAMS)) {
    const mu = Math.round(M.PARAMS[profile].mu), p = M.predictTeams({ profile, homeGames: run(mu, mu), awayGames: run(mu, mu), table: {}, date: DATE, neutral: true });
    near(p.home, p.away);
  }
});
test('kijkt niet in de toekomst', () => {
  const later = [{ date: '2026-12-26T15:00:00Z', opp: 'z', venue: 'home', gf: 99, ga: 0 }, { date: '2027-01-01T15:00:00Z', opp: 'z', venue: 'home', gf: 99, ga: 0 }];
  const a = M.predictTeams({ profile: 'soccer', homeGames: run(1, 1), awayGames: run(1, 1), table: {}, date: DATE });
  const b = M.predictTeams({ profile: 'soccer', homeGames: [...run(1, 1), ...later], awayGames: run(1, 1), table: {}, date: DATE });
  assert.equal(a.home, b.home);
});
test('te weinig wedstrijden geeft geen voorspelling', () => assert.equal(M.predictTeams({ profile: 'soccer', homeGames: run(1, 1, 2), awayGames: run(1, 1), table: {}, date: DATE }), null));
test('live: voorsprong kort voor tijd is bijna zeker, afgelopen is zeker', () => {
  const q = (profile, live) => M.predictTeams({ profile, homeGames: run(1, 1), awayGames: run(1, 1), table: {}, date: DATE, live });
  assert.ok(q('soccer', { home: 2, away: 0, remaining: 0.05 }).home > 0.98);
  near(q('soccer', { home: 1, away: 1, remaining: 0 }).draw, 1);
  near(q('basketball', { home: 90, away: 80, remaining: 0 }).home, 1);
});
test('competitiesterkte werkt in het voordeel van de sterkere competitie', () => {
  const b = { profile: 'soccer', homeGames: run(1, 1), awayGames: run(1, 1), table: {}, date: DATE };
  assert.ok(M.predictTeams({ ...b, strength: { home: 1, away: 1.7 } }).home < M.predictTeams(b).home);
});
test('hulpfuncties van het model', () => {
  near(M.normCdf(1.96), 0.975); near(M.normCdf(0), 0.5);
  near(M.americanToDecimal(105), 2.05); near(M.americanToDecimal(-200), 1.5);
  near(M.impliedFromDecimal([2, 4, 4]).reduce((a, b) => a + b), 1);
  assert.ok(M.predictRanked(1, 50).home > 0.8); assert.equal(M.predictRanked(0, 3), null);
  near(M.predictManual(60, 50).home, 0.64, 0.005);
  const f = M.predictField([{ id: 1, points: 300 }, { id: 2, points: 100 }, { id: 3, points: 10 }, { id: 4, points: 0 }]);
  near(f.reduce((s, x) => s + x.win, 0), 1); assert.equal(f[0].id, 1);
});
test('resterende speeltijd', () => {
  near(P.remaining({ sport: 'soccer', state: 'in', clockSec: 2700, period: 2 }), 0.5);
  near(P.remaining({ sport: 'basketball', league: 'nba', state: 'in', clockSec: 0, period: 2 }), 0.5);
  near(P.remaining({ sport: 'basketball', league: 'mens-college-basketball', state: 'in', clockSec: 1200, period: 2 }), 0.5);
  assert.equal(P.remaining({ sport: 'soccer', state: 'post' }), 0);
});
test('bookmaker: voetbal zonder gelijkspel wordt genegeerd', () => {
  const o = { homeTeamOdds: { moneyLine: 105 }, awayTeamOdds: { moneyLine: 260 } };
  assert.equal(P.market(o, 'soccer'), null); assert.equal(P.market({ ...o, drawOdds: { moneyLine: 255 } }, 'soccer').draw, 255); assert.ok(P.market(o, 'basketball'));
});
test('stand zonder kolom voor verlies gebruikt het totaal', () => {
  const d = { standings: { entries: [{ team: { id: '1', displayName: 'A' }, stats: [{ name: 'wins', value: 11 }, { name: 'pointsFor', value: 425 }, { name: 'pointsAgainst', value: 392 }, { name: 'overall', displayValue: '11-3' }] }] } };
  assert.deepEqual(P.standings(d).table['1'], { gp: 14, gf: 425, ga: 392 });
});
test('externe tekst kan geen HTML worden', () => {
  assert.equal(String(html`<b>${'<img onerror=x>'}</b>${raw('<i>')}`), '<b>&lt;img onerror=x&gt;</b><i>');
  assert.equal(safeUrl('javascript:alert(1)'), null); assert.equal(safeUrl('www.psv.nl'), 'https://www.psv.nl/'); assert.equal(safeUrl(''), null);
});
test('namen, maten en dagen', () => {
  assert.ok(sameName('PSV Eindhoven', 'PSV (voetbalclub) Eindhoven')); assert.ok(!sameName('Feyenoord Rotterdam', 'Sparta Praag')); assert.ok(!sameName('FC Twente', 'FC Utrecht'));
  assert.equal(metric.height("6' 9\""), '206 cm'); assert.equal(metric.weight('250 lbs'), '113 kg');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01'); assert.ok(sourceDays('2026-12-26').includes('20261226'));
});

test('dartsuitslagen worden uit tekst gelezen', async () => {
  const D = await import('../js/darts.js');
  const ev = (strResult) => ({ idEvent: '9', strEvent: 'WK', dateEvent: '2026-12-23', strResult });
  const a = D.parseEvent(ev('Afternoon Session (1230 GMT)\r\n1 Niko Springer 3-1 Ryuta Arihara (3-0, 1-3, 3-0, 3-2)\r\n2 Luke Woodhouse 2-4 Man Lok Leung (2-3, 3-0 2-4)\r\n\r\nEvening Session (1900 GMT)\r\n3 Luke Littler v Scott Williams'));
  assert.deepEqual(a.map((m) => [m.home, m.hs, m.as, m.away]), [['Niko Springer', 3, 1, 'Ryuta Arihara'], ['Luke Woodhouse', 2, 4, 'Man Lok Leung'], ['Luke Littler', null, null, 'Scott Williams']]);
  assert.equal(a[0].date, '2026-12-23T12:30:00.000Z'); assert.equal(a[2].date, '2026-12-23T19:00:00.000Z'); assert.equal(a[2].round, 'Evening Session');
  assert.deepEqual(D.parseEvent({ strResult: null }), []);
});
test('dartsbeoordeling: winnaar stijgt, toekomst telt niet, gelijkspel telt niet', async () => {
  const D = await import('../js/darts.js');
  const ms = Array.from({ length: 10 }, (_, i) => ({ date: `2026-01-${String(i + 1).padStart(2, '0')}T12:00:00Z`, home: 'Anna Aa', away: 'Bob Bb', hs: 6, as: 3 }));
  const p = D.rate(ms); assert.ok(p.get('anna-aa').elo > 1500); assert.ok(D.predict(p, 'Anna Aa', 'Bob Bb').pred.home > 0.6);
  assert.equal(D.rate(ms, '2026-01-03T00:00:00Z').get('anna-aa').n, 2);
  assert.equal(D.rate([{ ...ms[0], hs: 2, as: 2 }]).size, 0);
  assert.equal(D.predict(p, 'Anna Aa', 'Onbekende Speler').pred, null);
});
test('stand zonder scores wordt niet als nul meegerekend', () => {
  const d = { standings: { entries: [{ team: { id: '1', displayName: 'A' }, stats: [{ name: 'gamesPlayed', value: 20 }, { name: 'wins', value: 12 }] }] } };
  assert.deepEqual(P.standings(d).table, {});
});

const SOC = () => { const mk = (gf, ga, i) => ({ date: new Date(Date.UTC(2026, 10, 1 + i)).toISOString(), opp: `o${i}`, venue: i % 2 ? 'home' : 'away', gf, ga }); return M.predictTeams({ profile: "soccer", date: "2026-12-20T15:00:00Z", table: {}, homeGames: Array.from({ length: 12 }, (_, i) => mk(2 + (i % 2), i % 2, i)), awayGames: Array.from({ length: 12 }, (_, i) => mk(1, 1 + (i % 3 ? 1 : 0), i)) }); };
test('bet builder: naspelen komt uit op de voorspelling, combinaties kloppen', async () => {
  const B = await import('../js/builder.js'), p = SOC();
  const stats = { corners: [6, 4], cards: [2, 2], sot: [5, 4], shots: [14, 11] };
  const pl = B.playerShares([{ id: '1', name: 'Spits', pos: 'F', apps: 15, goals: 10, assists: 2, sot: 20, cards: 1 }, { id: '2', name: 'Keeper', pos: 'G', apps: 15, goals: 0, assists: 0, sot: 0, cards: 0 }], { goals: 2, sot: 5, cards: 2 });
  assert.equal(pl.length, 1);
  const sim = B.simulate(p, { stats, home: pl, away: [] }), ms = B.markets(sim, 'A', 'B'), all = new Map(ms.flatMap((x) => x.options).map((o) => [o.id, o])), j = (...ids) => B.joint(ids.map((x) => all.get(x)), sim.n);
  assert.ok(Math.abs(j('1x2:1') - p.home) < 0.01); assert.ok(Math.abs(j('tot:o2.5') - p.over) < 0.01); assert.ok(Math.abs(j('btts:j') - p.both) < 0.01);
  assert.ok(Math.abs(j('1x2:1') + j('1x2:x') + j('1x2:2') - 1) < 1e-9);
  assert.ok(j('1x2:1', 'tot:o2.5') > j('1x2:1') * j('tot:o2.5')); // hangt samen
  assert.equal(j('btts:j', 'tot:u1.5'), 0); // kan niet samen
  assert.ok(Math.abs(j('btts:j', 'tot:o1.5') - j('btts:j')) < 1e-9); // volgt eruit
  for (let i = 0; i < 500; i++) { assert.ok(sim.h1[i] <= sim.h[i] && sim.hsot[i] >= sim.h[i] && sim.hsh[i] >= sim.hsot[i] && sim.home[0].goals[i] <= sim.h[i]); }
  const c = ms.flatMap((x) => x.options).find((o) => o.id.startsWith('gs:')); assert.ok(c.p > 0.3 && c.p < 0.7, c.p);
  for (const t of B.suggest(ms, sim.n)) { assert.equal(new Set(t.legs.map((o) => o.group)).size, 3); assert.ok(t.p > 0.05 && t.p < 0.7); }
});
test('bet builder: sets en punten houden de winstkans vast', async () => {
  const B = await import('../js/builder.js');
  const w = (q, o, h) => { const s = B.simulate(q, o), m = B.markets(s, 'A', 'B', 'punten'); assert.ok(Math.abs(m[0].options[0].p - h) < 0.015, `${m[0].options[0].p}`); return m; };
  const t = w({ home: 0.7, away: 0.3, draw: 0 }, { bestOf: 3 }, 0.7); assert.ok(t.some((x) => x.name === 'Aantal sets'));
  w({ home: 0.65, away: 0.35, draw: 0 }, {}, 0.65);
  w({ kind: 'normal', home: 0.6306, margin: 5, sigma: 15, total: 226, sigmaTotal: 19, score: [115.5, 110.5] }, {}, 0.6306);
});
test('bon: waarde en overzicht', async () => {
  const S = await import('../js/slip.js');
  const v = S.value(0.25, 3.6, 10); assert.equal(v.payout, 36); assert.ok(Math.abs(v.expected + 1) < 1e-9); assert.equal(S.value(0.25, 1, 10), null);
  assert.equal(S.parse('4,50'), 4.5); assert.equal(S.parse('abc'), null);
  const t = S.totals([{ status: 'won', stake: 10, odds: 3, p: 0.3 }, { status: 'lost', stake: 5, odds: 2, p: 0.5 }, { status: 'open', stake: 5, odds: 2, p: 0.5 }]);
  assert.deepEqual([t.open, t.done, t.won, t.staked, t.back, t.result], [1, 2, 1, 15, 30, 15]);
});
test('darts: speelwijze, tempo en 180-markten', async () => {
  const D = await import('../js/darts180.js'), B = await import('../js/builder.js');
  const k = (t, r) => D.formatKey(D.formatOf(t, r));
  assert.equal(k('Paddy Power World Darts Championship Round 3 Day 1', 'Middagsessie'), 's4-3'); assert.equal(k('Paddy Power World Darts Championship Day 5'), 's3-3'); assert.equal(k('Paddy Power World Darts Championship Final'), 's7-3'); assert.equal(k('Paddy Power World Darts Championship Quarter Finals'), 's5-3');
  assert.equal(k('Betfred World Matchplay Day 9'), 'l18'); assert.equal(k('Players Championship 12'), 'l6'); assert.equal(k('Ladbrokes Players Championship Finals Day 1'), 'l6'); assert.equal(k('BoyleSports World Grand Prix Round 1 Day 2'), 's2-3');
  assert.deepEqual(D.parseFormat('s4-3'), { sets: true, to: 4, legs: 3 }); assert.equal(D.parseFormat('x'), null);
  assert.ok(D.rate180('luke-littler', 1800).rate > D.rate180('onbekend', 1500).rate); assert.equal(D.rate180('onbekend', 1500).source, null);
  for (const format of [{ sets: true, to: 4, legs: 3 }, { sets: false, to: 10 }]) {
    const s = B.simulateDarts({ home: 0.7 }, { format, rates: [0.4, 0.2] }), all = new Map(B.markets(s, 'A', 'B').flatMap((x) => x.options).map((o) => [o.id, o]));
    assert.ok(Math.abs(all.get('win:h').p - 0.7) < 0.015); assert.ok(all.get('xm:1').p > 0.6);
    let x = 0, n = 0; for (let i = 0; i < s.n; i++) { x += s.xh[i]; n += s.lh[i] + s.la[i]; assert.ok(Math.max(s.h[i], s.a[i]) === format.to && s.x1[i] <= s.xh[i] + s.xa[i]); }
    assert.ok(Math.abs(x / n - 0.4) < 0.01, `${x / n}`);
    assert.ok(B.joint([all.get('win:h'), all.get('xm:1')], s.n) > all.get('win:h').p * all.get('xm:1').p);
  }
});
test('echte quoteringen: ESPN, Unibet koppelen aan de juiste wedstrijd, bon', async () => {
  const K = await import('../js/book.js'), S = await import('../js/slip.js');
  const o = { provider: { name: 'DraftKings' }, overUnder: 2.5, homeTeamOdds: { moneyLine: 370 }, awayTeamOdds: { moneyLine: -155 }, drawOdds: { moneyLine: 330 }, moneyline: { home: { open: { odds: '+285' } }, away: { open: { odds: '-130' } }, draw: { open: { odds: '+300' } } }, total: { over: { close: { line: 'o2.5', odds: '-175' } }, under: { close: { line: 'u2.5', odds: '+140' } } } };
  const b = K.fromMarket(P.market(o, 'soccer'));
  assert.equal(b.home, 4.7); assert.equal(b.draw, 4.3); assert.ok(Math.abs(b.away - 1.645) < 0.001); assert.equal(b.total.under, 2.4); assert.equal(b.open.home, 3.85);
  assert.deepEqual([...K.prices(b, true).keys()], ['1x2:1', '1x2:x', '1x2:2', 'tot:o2.5', 'tot:u2.5']); assert.equal(K.prices(b, false).has('win:h'), false);
  assert.equal(K.fromMarket(P.market({ ...o, total: { over: { close: { line: 'o3.5', odds: '-175' } }, under: { close: { line: 'u3.5', odds: '+140' } } } }, 'soccer')).total, null); // andere lijn: niet tonen

  assert.equal(K.usable(b, { grid: [], draw: 0 }).total, null); assert.ok(K.usable(b, { grid: [], draw: 0.2 }).total);
  const { overLine } = await import('../js/model.js'); assert.equal(overLine({ grid: [{ h: 1, a: 1, p: 0.6 }, { h: 2, a: 1, p: 0.4 }] }, 2.5), 0.4);

  const t = '2026-12-27T15:00:00Z', ev = (h, a, x = {}) => ({ commence_time: t, home_team: h, away_team: a, bookmakers: [{ key: 'unibet_nl', last_update: t, markets: [{ key: 'h2h', outcomes: [{ name: a, price: 3.1 }, { name: h, price: 2.2 }, { name: 'Draw', price: 3.4 }] }, { key: 'totals', outcomes: [{ name: 'Over', price: 1.8, point: 2.5 }, { name: 'Under', price: 2, point: 2.5 }] }] }], ...x });
  const m = (h, a, x = {}) => ({ kind: 'teams', date: t, home: { name: h }, away: { name: a }, ...x });
  const list = [ev('Manchester City', 'Arsenal'), ev('Manchester United', 'Chelsea'), ev('PSV Eindhoven', 'Ajax'), ev('Inter Milan', 'AC Milan'), ev('Paris Saint Germain', 'Marseille'), ev('Bayern Munich', '1. FC Köln')];
  const hit = (h, a, x) => K.findEvent(list, m(h, a, x))?.e.home_team;
  assert.equal(hit('Manchester United', 'Chelsea'), 'Manchester United'); assert.equal(hit('PSV Eindhoven', 'Ajax Amsterdam'), 'PSV Eindhoven'); assert.equal(hit('Internazionale', 'AC Milan'), 'Inter Milan');
  assert.equal(hit('Paris Saint-Germain', 'Marseille'), 'Paris Saint Germain'); assert.equal(hit('Bayern Munich', 'FC Cologne'), 'Bayern Munich');
  assert.equal(hit('Real Madrid', 'Real Sociedad'), undefined); assert.equal(hit('Chelsea', 'Manchester United'), undefined); assert.equal(hit('PSV Eindhoven', 'Ajax', { date: '2026-12-29T15:00:00Z' }), undefined);
  const u = K.fromEvent(K.findEvent(list, m('PSV Eindhoven', 'Ajax')), 'soccer'); assert.deepEqual([u.src, u.home, u.draw, u.away, u.total.line, u.total.over], ['Unibet', 2.2, 3.4, 3.1, 2.5, 1.8]);
  assert.equal(K.fromEvent({ e: list[0], flip: false }, 'hockey'), null); // mét gelijkspel is geen kop-of-staart
  const duel = [ev('Jon Jones', 'Tom Aspinall')], f = K.findEvent(duel, m('Tom Aspinall', 'Jon Jones', { kind: 'duel' })); assert.equal(f.flip, true);

  const one = (id, p, x) => ({ key: id, legs: [{ id: 'win:h', label: 'x', p, ...x }], p });
  assert.deepEqual(S.total([one('a', 0.5, { o: 2, src: 'Unibet' }), one('b', 0.5, { o: 1.5, src: 'Unibet' })]), { real: true, o: 3, src: ['Unibet'] });
  assert.equal(S.total([one('a', 0.5, { o: 2, src: 'Unibet' }), one('b', 0.5)]).o, 4); assert.equal(S.total([]).o, 0);
});
