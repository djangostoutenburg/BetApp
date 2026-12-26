// Darts ophalen: meegeleverd archief (data/darts.json) plus de dagen daarna, live.
import { api, get } from './api.js';
import { parseEvent, rate, predict, slug } from './darts.js';
import { addDays, dayKey } from './util.js';

const KEY = 'betapp.darts.';
/** Afgelopen dagen veranderen niet meer en worden bewaard; de gratis bron staat maar weinig verzoeken toe. */
async function day(d) {
  const old = d < addDays(dayKey(new Date()), -1);
  if (old) try { const x = JSON.parse(localStorage.getItem(KEY + d)); if (Array.isArray(x)) return x; } catch { /* geen opslag */ }
  const ms = ((await api.sdbDay(d, 'Darts'))?.events || []).flatMap(parseEvent);
  if (old && (!ms.length || ms.every((m) => m.hs !== null))) try { localStorage.setItem(KEY + d, JSON.stringify(ms)); } catch { /* vol of uitgeschakeld */ }
  return ms;
}

let archive;
function history() {
  archive ??= (async () => {
    const f = await get('data/darts.json', 86400);
    const ms = f.matches.map(([d, h, t, a, b, hs, as]) => ({ date: `${d}T${String(h).padStart(2, '0')}:00:00Z`, title: f.titles[t], home: f.players[a], away: f.players[b], hs, as }));
    const today = dayKey(new Date()), days = [];
    for (let d = today; d > f.until && days.length < 8; d = addDays(d, -1)) days.push(d);
    const extra = await Promise.all(days.map((d) => day(d).catch(() => { archive = null; return []; }))); // later opnieuw proberen
    return { ms: [...ms, ...extra.reverse().flat()].sort((a, b) => new Date(a.date) - new Date(b.date)), until: f.until };
  })();
  archive.catch(() => { archive = null; });
  return archive;
}

const person = (name, score, win) => ({ id: slug(name), name, short: name.split(' ').slice(1).join(' ') || name, person: true, logo: null, country: null, score, winner: win, record: null, form: null, sets: [] });
export async function dartsDay(d) {
  return (await day(d)).map((m) => {
    const done = m.hs !== null;
    return { id: m.id, eventId: m.eventId, sport: 'darts', league: 'pdc', kind: 'duel', date: m.date, title: m.title, round: m.round, neutral: true, state: done ? 'post' : 'pre', completed: done, detail: '', statusName: '', clock: '', clockSec: 0, period: 0, venue: m.venue, city: m.city, home: person(m.home, m.hs, done && m.hs > m.as), away: person(m.away, m.as, done && m.as > m.hs), market: null };
  });
}
export async function predictDarts(m) {
  const { ms } = await history(), players = rate(ms, m.date), r = predict(players, m.home.name, m.away.name);
  return { pred: r.pred, homePlayer: r.a, awayPlayer: r.b, meetings: (r.a?.games || []).filter((g) => slug(g.opp) === m.away.id).reverse() };
}
/** Actieve spelers op volgorde van beoordeling. */
export async function ranking() {
  const { ms, until } = await history(), limit = Date.now() - 200 * 864e5;
  const list = [...rate(ms).values()].filter((p) => p.n >= 20 && +new Date(p.games.at(-1).date) > limit).sort((a, b) => b.elo - a.elo);
  return { list, until };
}
export async function player(id) {
  const { list } = await ranking(), { ms } = await history(), all = rate(ms);
  return { p: all.get(id), pos: list.findIndex((x) => x.id === id) + 1, of: list.length };
}
export const nextDay = async () => ((await api.sdbNext(4554))?.events || []).map((e) => e.dateEvent).sort()[0];
