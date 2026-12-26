// Toetst het voetbalmodel op echte uitslagen: elke wedstrijd wordt voorspeld met
// alleen wat er vóór de aftrap bekend was. Gebruik: npm run backtest [-- map-met-json]
import fs from 'node:fs';
import { predictTeams } from '../js/model.js';

const LEAGUES = ['en.1', 'nl.1', 'de.1', 'es.1', 'it.1'];
const SEASONS = ['2023-24', '2024-25', '2025-26', '2026-27'];
const dir = process.argv[2];
async function load(s, l) {
  if (dir) return JSON.parse(fs.readFileSync(`${dir}/${s}.${l}.json`, 'utf8'));
  const r = await fetch(`https://raw.githubusercontent.com/openfootball/football.json/master/${s}/${l}.json`);
  if (!r.ok) throw new Error(`${s} ${l}: HTTP ${r.status}`);
  return r.json();
}
const tot = {}, bins = Array.from({ length: 10 }, () => [0, 0, 0]);
for (const l of LEAGUES) {
  const games = {};
  const add = (t, g) => (games[t] ??= []).push(g);
  for (const [si, s] of SEASONS.entries()) {
    const table = {};
    const row = (t) => (table[t] ??= { gp: 0, gf: 0, ga: 0 });
    const freq = [0.44, 0.26, 0.30];
    const ms = (await load(s, l)).matches.filter((m) => m.score?.ft).sort((a, b) => a.date < b.date ? -1 : 1);
    let i = 0;
    while (i < ms.length) { // per speeldag: eerst alles voorspellen, dan pas verwerken
      const day = ms.filter((m) => m.date === ms[i].date);
      for (const m of si ? day : []) {
        const p = predictTeams({ profile: 'soccer', homeGames: games[m.team1], awayGames: games[m.team2], table, date: `${m.date}T12:00:00Z` });
        if (!p) continue;
        const [h, a] = m.score.ft, k = h > a ? 0 : h === a ? 1 : 2, q = [p.home, p.draw, p.away];
        const t = (tot[s] ??= { n: 0, hit: 0, ll: 0, br: 0, homeHit: 0, bll: 0, bbr: 0 });
        t.n++; t.hit += q.indexOf(Math.max(...q)) === k; t.homeHit += k === 0;
        t.ll -= Math.log(q[k]); t.bll -= Math.log(freq[k]);
        q.forEach((x, j) => { t.br += (x - (j === k)) ** 2; t.bbr += (freq[j] - (j === k)) ** 2; const b = bins[Math.min(9, Math.floor(x * 10))]; b[0]++; b[1] += x; b[2] += j === k; });
      }
      for (const m of day) {
        const [h, a] = m.score.ft, date = `${m.date}T00:00:00Z`;
        add(m.team1, { date, opp: m.team2, venue: 'home', gf: h, ga: a });
        add(m.team2, { date, opp: m.team1, venue: 'away', gf: a, ga: h });
        const H = row(m.team1), A = row(m.team2);
        H.gp++; H.gf += h; H.ga += a; A.gp++; A.gf += a; A.ga += h;
      }
      i += day.length;
    }
  }
}
console.log('seizoen   n     raak    altijd-thuis  logloss (basis)   brier (basis)');
for (const [s, t] of Object.entries(tot)) {
  console.log(s, String(t.n).padStart(5), (100 * t.hit / t.n).toFixed(1).padStart(6) + '%', (100 * t.homeHit / t.n).toFixed(1).padStart(9) + '%',
    `     ${(t.ll / t.n).toFixed(4)} (${(t.bll / t.n).toFixed(4)})`, `  ${(t.br / t.n).toFixed(4)} (${(t.bbr / t.n).toFixed(4)})`);
}
console.log('\nkalibratie: voorspeld -> werkelijk (aantal)');
for (const b of bins) if (b[0]) console.log(`${(100 * b[1] / b[0]).toFixed(0).padStart(4)}% -> ${(100 * b[2] / b[0]).toFixed(0).padStart(3)}%  (${b[0]})`);
