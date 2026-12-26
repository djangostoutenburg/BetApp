// Darts: uitslagen uit de tekst van TheSportsDB halen en spelers beoordelen (Elo).
// Pure functies: geen netwerk, geen DOM.

const LINE = /^\s*(?:\d{1,3}[.)]?\s+)?(.+?)\s+(?:(\d{1,2})\s*[-–]\s*(\d{1,2})|v|vs\.?)\s+(.+?)\s*$/i;
const clean = (s) => s.replace(/\s*\((?=[\d\s]).*$/, '').replace(/\s*\((?:[A-Z]{2,3}|\d+)\)\s*/g, ' ').replace(/^\(?\d+\)?\s+(?=[A-Z])/, '').replace(/\s+/g, ' ').trim();
export const slug = (n) => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');

/** Eén evenement (speeldag) naar losse partijen. */
export function parseEvent(ev) {
  if (!ev?.strResult) return [];
  const day = ev.dateEvent || String(ev.strTimestamp || '').slice(0, 10), out = [];
  let hour = 12, minute = 0, known = false, round = '';
  for (const line of ev.strResult.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const m = LINE.exec(line);
    const home = m && clean(m[1]), away = m && clean(m[4]);
    // een speler heeft minstens twee woorden met letters; de rest is een kopje
    if (!m || !/\p{L}{2}.*\s.*\p{L}{2}/u.test(home) || !/\p{L}{2}.*\s.*\p{L}{2}/u.test(away) || home.length > 40 || away.length > 40) {
      const t = /\((\d{2}):?(\d{2})\s*(GMT|BST|CET|CEST)?/.exec(line);
      if (t) { hour = +t[1] - ({ BST: 1, CET: 1, CEST: 2 }[t[3]] || 0); minute = +t[2]; known = true; }
      const r = line.replace(/\(.*$/, '').trim(); if (r && r.length < 50) round = r;
      continue;
    }
    const hs = m[2] === undefined ? null : +m[2], as = m[3] === undefined ? null : +m[3];
    out.push({ id: `${ev.idEvent}-${out.length + 1}`, eventId: String(ev.idEvent), title: ev.strEvent, round, day, date: new Date(Date.UTC(...day.split('-').map((x, i) => +x - (i === 1)), hour, minute)).toISOString(), timeKnown: known, venue: ev.strVenue || null, city: ev.strCity || null, home, away, hs, as });
  }
  return out;
}

export const ELO = { k: 22, scale: 400, start: 1500, newK: 1.6, draw: false };
export const expect = (ra, rb) => 1 / (1 + 10 ** ((rb - ra) / ELO.scale));

/**
 * Loop alle uitslagen op volgorde af en houd per speler een beoordeling bij.
 * matches = [{ date, home, away, hs, as }]; until sluit alles vanaf dat moment uit.
 */
export function rate(matches, until = null, onMatch = null) {
  const players = new Map();
  const get = (n) => { const s = slug(n); if (!players.has(s)) players.set(s, { id: s, name: n, elo: ELO.start, n: 0, w: 0, games: [] }); return players.get(s); };
  for (const m of matches) {
    if (m.hs === null || m.as === null || m.hs === m.as) continue; // nog niet gespeeld, of gelijk (geen winnaar)
    if (until && +new Date(m.date) >= +new Date(until)) continue;
    const a = get(m.home), b = get(m.away), e = expect(a.elo, b.elo), won = m.hs > m.as ? 1 : 0;
    onMatch?.(m, a, b, e, won);
    const margin = Math.log(1 + Math.abs(m.hs - m.as)) / Math.log(4); // ruime zege telt zwaarder
    const step = (p) => ELO.k * margin * (p.n < 15 ? ELO.newK : 1);
    const da = step(a) * (won - e), db = step(b) * (e - won);
    a.elo += da; b.elo += db; a.n++; b.n++; a.w += won; b.w += 1 - won;
    a.games.push({ date: m.date, title: m.title, opp: b.name, gf: m.hs, ga: m.as }); b.games.push({ date: m.date, title: m.title, opp: a.name, gf: m.as, ga: m.hs });
  }
  return players;
}

export function predict(players, home, away) {
  const a = players.get(slug(home)), b = players.get(slug(away));
  if (!a || !b || a.n < 5 || b.n < 5) return { pred: null, a, b };
  const p = expect(a.elo, b.elo), n = Math.min(a.n, b.n);
  return { a, b, pred: { type: 'duel', basis: 'elo', home: p, draw: 0, away: 1 - p, confidence: n >= 60 ? 'hoog' : n >= 20 ? 'gemiddeld' : 'laag' } };
}
