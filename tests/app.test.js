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
