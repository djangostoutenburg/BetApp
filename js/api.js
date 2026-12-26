// Netwerklaag: tijdelijk geheugen, maximaal 6 verzoeken tegelijk, tijdslimiet.
const SITE = 'https://site.api.espn.com/apis';
const WEB = 'https://site.web.api.espn.com/apis';
const SDB = 'https://www.thesportsdb.com/api/v1/json/123';
const cache = new Map();
let active = 0; const waiting = [];
const slot = () => (active < 6 ? (active++, Promise.resolve()) : new Promise((r) => waiting.push(r)));
const free = () => { const n = waiting.shift(); if (n) n(); else active--; };

export function get(url, ttl = 300) {
  const hit = cache.get(url);
  if (hit && Date.now() < hit.until) return hit.p;
  const p = (async () => {
    await slot();
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { status: r.status });
      return await r.json();
    } finally { free(); }
  })();
  cache.set(url, { p, until: Date.now() + ttl * 1000 });
  p.catch(() => cache.delete(url)); // fouten niet bewaren
  return p;
}
const e = encodeURIComponent;
const base = (s, l) => `${SITE}/site/v2/sports/${e(s)}/${e(l)}`;

export const api = {
  scoreboard: (s, l, dates) => get(`${base(s, l)}/scoreboard?dates=${e(dates)}&limit=400`, 45),
  month: (s, l, yyyymm) => get(`${base(s, l)}/scoreboard?dates=${e(yyyymm)}&limit=400`, 1800),
  summary: (s, l, id) => get(`${base(s, l)}/summary?event=${e(id)}`, 45),
  schedule: (s, l, team, q = {}) => get(`${base(s, l)}/teams/${e(team)}/schedule?${new URLSearchParams(q)}`, 900),
  roster: (s, l, team) => get(`${base(s, l)}/teams/${e(team)}/roster`, 3600),
  rankings: (s, l) => get(`${base(s, l)}/rankings`, 3600),
  standings: (s, l, season) => get(`${SITE}/v2/sports/${e(s)}/${e(l)}/standings${season ? `?season=${e(season)}` : ''}`, 900),
  athlete: (s, l, id) => get(`${WEB}/common/v3/sports/${e(s)}/${e(l)}/athletes/${e(id)}`, 3600),
  overview: (s, l, id) => get(`${WEB}/common/v3/sports/${e(s)}/${e(l)}/athletes/${e(id)}/overview`, 900),
  search: (q) => get(`${WEB}/search/v2?query=${e(q)}&limit=12`, 600),
  sdbTeam: (q) => get(`${SDB}/searchteams.php?t=${e(q)}`, 86400),
  sdbPlayer: (q) => get(`${SDB}/searchplayers.php?p=${e(q)}`, 86400),
  sdbDay: (d, sport) => get(`${SDB}/eventsday.php?d=${e(d)}&s=${e(sport)}`, 600),
  sdbNext: (league) => get(`${SDB}/eventsnextleague.php?id=${e(league)}`, 3600),
  wiki: (q) => get(`https://nl.wikipedia.org/w/api.php?${new URLSearchParams({ action: 'query', generator: 'search', gsrsearch: q, gsrlimit: 4, prop: 'extracts|pageimages|info', exintro: 1, explaintext: 1, exlimit: 4, inprop: 'url', piprop: 'thumbnail', pithumbsize: 400, format: 'json', origin: '*' })}`, 86400),
};
