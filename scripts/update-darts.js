// Vult data/darts.json aan met nieuwe dartsuitslagen van TheSportsDB.
// Gebruik: npm run darts            haalt alle dagen sinds het archief op
//          npm run darts -- map     bouwt het archief uit bewaarde dagbestanden
import fs from 'node:fs';
import { parseEvent } from '../js/darts.js';

const FILE = new URL('../data/darts.json', import.meta.url), dir = process.argv[2];
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
const plus = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const old = !dir && fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : null;
const rows = old ? old.matches.map(([d, h, t, a, b, hs, as]) => ({ d, h, t: old.titles[t], a: old.players[a], b: old.players[b], hs, as })) : [];
const add = (events) => { for (const m of (events || []).flatMap(parseEvent)) if (m.hs !== null && m.hs !== m.as) rows.push({ d: m.date.slice(0, 10), h: new Date(m.date).getUTCHours(), t: m.title, a: m.home, b: m.away, hs: m.hs, as: m.as }); };
let until = old?.until;
if (dir) {
  const files = fs.readdirSync(dir).filter((f) => /^Darts-.*\.json$/.test(f)).sort();
  for (const f of files) add(JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8')).events);
  until = plus(files.at(-1).slice(6, 16), -1); // de laatste dag kan nog bezig zijn
} else {
  const end = plus(new Date().toISOString().slice(0, 10), -1);
  for (let d = plus(until, 1); d <= end; d = plus(d, 1)) {
    const r = await fetch(`https://www.thesportsdb.com/api/v1/json/123/eventsday.php?d=${d}&s=Darts`);
    if (r.status === 429) { await wait((+r.headers.get('retry-after') || 60) + 2); d = plus(d, -1); continue; }
    if (!r.ok) throw new Error(`${d}: HTTP ${r.status}`);
    add((await r.json()).events); until = d; console.log(d, rows.length);
    await wait(5);
  }
}
const seen = new Set(), uniq = rows.filter((r) => r.d <= until).filter((r) => { const k = [r.d, r.t, r.a, r.b, r.hs, r.as].join('|'); return !seen.has(k) && seen.add(k); }).sort((x, y) => (x.d + String(x.h).padStart(2, '0') < y.d + String(y.h).padStart(2, '0') ? -1 : 1));
const titles = [...new Set(uniq.map((r) => r.t))], players = [...new Set(uniq.flatMap((r) => [r.a, r.b]))];
const ti = new Map(titles.map((x, i) => [x, i])), pi = new Map(players.map((x, i) => [x, i]));
fs.writeFileSync(FILE, JSON.stringify({ source: 'TheSportsDB', until, titles, players, matches: uniq.map((r) => [r.d, r.h, ti.get(r.t), pi.get(r.a), pi.get(r.b), r.hs, r.as]) }));
console.log(`${uniq.length} partijen, ${players.length} spelers, tot en met ${until}`);
