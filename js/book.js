// Echte quoteringen van bookmakers. Twee bronnen:
// 1. ESPN geeft bij een deel van de wedstrijden de quotering van DraftKings mee (geen sleutel nodig).
// 2. The Odds API geeft de quotering van Unibet Nederland, met een eigen gratis sleutel van de gebruiker.
// Alles hier is in decimale quoteringen (2,50 = inzet keer 2,5).
import { americanToDecimal } from './model.js';

const API = 'https://api.the-odds-api.com/v4', KEY = 'betapp.oddskey', LEFT = 'betapp.oddsleft', CACHE = 'betapp.odds.';
export const FRESH = 12 * 36e5; // zo lang hergebruiken we een antwoord: het gratis tegoed is 500 per maand, elke competitie kost 2
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* opslag uit */ } } };
export const oddsKey = () => store.get(KEY) || '';
export const oddsLeft = () => { const v = store.get(LEFT); return v === null ? null : +v; };

/** Sleutels van The Odds API per competitie. Darts zit daar niet in. */
const SPORT = {
  'ned.1': 'soccer_netherlands_eredivisie', 'uefa.champions': 'soccer_uefa_champs_league', 'uefa.europa': 'soccer_uefa_europa_league', 'uefa.europa.conf': 'soccer_uefa_europa_conference_league',
  'eng.1': 'soccer_epl', 'esp.1': 'soccer_spain_la_liga', 'ger.1': 'soccer_germany_bundesliga', 'ita.1': 'soccer_italy_serie_a', 'fra.1': 'soccer_france_ligue_one', 'bel.1': 'soccer_belgium_first_div', 'por.1': 'soccer_portugal_primeira_liga',
  'eng.2': 'soccer_efl_champ', 'ger.2': 'soccer_germany_bundesliga2', 'tur.1': 'soccer_turkey_super_league', 'sco.1': 'soccer_spl', 'eng.fa': 'soccer_fa_cup', 'eng.league_cup': 'soccer_england_efl_cup', 'esp.copa_del_rey': 'soccer_spain_copa_del_rey',
  'ger.dfb_pokal': 'soccer_germany_dfb_pokal', 'ita.coppa_italia': 'soccer_italy_coppa_italia', 'usa.1': 'soccer_usa_mls', 'bra.1': 'soccer_brazil_campeonato', 'arg.1': 'soccer_argentina_primera_division', 'mex.1': 'soccer_mexico_ligamx', 'ksa.1': 'soccer_saudi_arabia_pro_league',
  'uefa.wchampions': 'soccer_uefa_champs_league_women', 'fifa.world': 'soccer_fifa_world_cup', 'uefa.euro': 'soccer_uefa_european_championship', 'uefa.nations': 'soccer_uefa_nations_league', 'fifa.worldq.uefa': 'soccer_fifa_world_cup_qualifiers_europe', 'caf.nations': 'soccer_africa_cup_of_nations',
  nba: 'basketball_nba', wnba: 'basketball_wnba', 'mens-college-basketball': 'basketball_ncaab', 'womens-college-basketball': 'basketball_wncaab', nbl: 'basketball_nbl', nfl: 'americanfootball_nfl', 'college-football': 'americanfootball_ncaaf',
  nhl: 'icehockey_nhl', mlb: 'baseball_mlb', ufc: 'mma_mixed_martial_arts', pfl: 'mma_mixed_martial_arts', afl: 'aussierules_afl',
};
export const oddsSport = (sport, league) => (sport === 'rugby' && league === '180659' ? 'rugbyunion_six_nations' : sport === 'rugby-league' ? 'rugbyleague_nrl' : SPORT[league] || null);

/** De quotering uit ESPN in de vorm van de app. */
export function fromMarket(k) {
  if (!k) return null;
  const d = (x) => (x ? americanToDecimal(x) : null);
  return { src: k.provider, home: d(k.home), draw: d(k.draw), away: d(k.away), total: k.over && k.under && k.total ? { line: k.total, over: d(k.over), under: d(k.under) } : null, open: k.open ? { home: d(k.open.home), draw: d(k.open.draw), away: d(k.open.away) } : null, at: null };
}

const DROP = new Set(['fc', 'sc', 'cf', 'ac', 'afc', 'sv', 'cd', 'ud', 'rc', 'as', 'ss', 'us', 'vfl', 'vfb', 'tsg', 'bv', 'club', 'de', 'the', 'and', 'st', 'nk', 'fk', 'kv', 'kvc', 'krc', 'rsc', 'calcio']);
const ALIAS = { internazionale: 'inter', munchen: 'munich', cologne: 'koln', lisbon: 'lisboa', sporting: 'sporting', hotspur: '', wanderers: '', psg: 'paris', bruges: 'brugge', nec: 'nijmegen', utd: 'united', la: 'los', 'saint-germain': '' };
export function words(name) {
  const w = String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ø/gi, 'o').replace(/ß/g, 'ss').toLowerCase().split(/[^a-z0-9]+/).map((x) => (x in ALIAS ? ALIAS[x] : x)).filter((x) => x.length > 1 && !/^\d+$/.test(x));
  const k = w.filter((x) => !DROP.has(x)); return new Set(k.length ? k : w);
}
/** 1 = de ene naam zit helemaal in de andere, 0 = niets gemeen. */
export function alike(a, b) { const x = words(a), y = words(b), n = [...x].filter((w) => y.has(w)).length; return Math.min(x.size, y.size) ? n / Math.min(x.size, y.size) : 0; }

/** Zoek de wedstrijd in het antwoord. Beide namen moeten kloppen, of één naam precies en de ander deels, rond dezelfde tijd. Bij twijfel: geen. */
export function findEvent(events, m) {
  const hours = m.kind === 'duel' ? 14 : 3, near = (events || []).filter((e) => Math.abs(new Date(e.commence_time) - new Date(m.date)) <= hours * 36e5);
  const fit = (e, flip) => { const [h, a] = flip ? [e.away_team, e.home_team] : [e.home_team, e.away_team], x = alike(m.home.name, h), y = alike(m.away.name, a); return Math.max(x, y) === 1 && Math.min(x, y) >= (hours === 3 ? 0.5 : 1) ? x + y : 0; };
  const hit = near.flatMap((e) => [{ e, flip: false, s: fit(e, false) }, ...(m.kind === 'duel' ? [{ e, flip: true, s: fit(e, true) }] : [])]).filter((x) => x.s).sort((a, b) => b.s - a.s);
  return hit.length && !(hit[1] && hit[1].s === hit[0].s) ? hit[0] : null;
}
export function fromEvent({ e, flip }, sport) {
  const b = (e.bookmakers || []).find((x) => x.key === 'unibet_nl'); if (!b) return null;
  const mk = (k) => b.markets?.find((x) => x.key === k)?.outcomes || [], price = (list, n) => { const p = +list.find((o) => o.name === n)?.price; return p > 1 ? p : null; };
  const h2h = mk('h2h'), H = flip ? e.away_team : e.home_team, A = flip ? e.home_team : e.away_team, home = price(h2h, H), away = price(h2h, A), draw = price(h2h, 'Draw');
  if (!home || !away || (sport === 'soccer') !== !!draw) return null; // buiten voetbal is een quotering mét gelijkspel een andere weddenschap
  const t = mk('totals'), line = t.find((o) => o.name === 'Over')?.point, over = t.find((o) => o.name === 'Over' && o.point === line), under = t.find((o) => o.name === 'Under' && o.point === line);
  return { src: 'Unibet', home, draw, away, total: line && over?.price > 1 && under?.price > 1 ? { line, over: over.price, under: under.price } : null, open: null, at: b.last_update || null };
}

const busy = new Map();
export async function call(path, key = oddsKey()) {
  const r = await fetch(`${API}${path}${path.includes('?') ? '&' : '?'}apiKey=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(15000) });
  const left = r.headers.get('x-requests-remaining'); if (left !== null && left !== '') store.set(LEFT, left);
  const j = await r.json().catch(() => null);
  if (!r.ok) throw Object.assign(new Error(j?.error_code || `HTTP ${r.status}`), { status: r.status, code: j?.error_code });
  return j;
}
/** Controleren kost geen tegoed. */
export async function connect(key) { await call('/sports/', key); if (key !== oddsKey()) disconnect(); store.set(KEY, key); }
export function disconnect() { store.set(KEY, null); store.set(LEFT, null); try { Object.keys(localStorage).filter((k) => k.startsWith(CACHE)).forEach((k) => localStorage.removeItem(k)); } catch { /* opslag uit */ } busy.clear(); }

async function league(key, fresh) {
  let old = null; try { old = JSON.parse(store.get(CACHE + key)); } catch { /* onleesbaar: opnieuw halen */ }
  if (old && !fresh && Date.now() - old.at < FRESH) return old;
  if (!busy.has(key)) busy.set(key, call(`/sports/${key}/odds/?bookmakers=unibet_nl&markets=h2h,totals&oddsFormat=decimal`).then((events) => { const x = { at: Date.now(), events }; store.set(CACHE + key, JSON.stringify(x)); return x; }).finally(() => setTimeout(() => busy.delete(key), 60000)));
  try { return await busy.get(key); } catch (e) { if (old && !fresh) return old; throw e; }
}
/** Beste echte quotering voor een wedstrijd: Unibet als er een sleutel is, anders wat ESPN meegeeft. */
export async function bookFor(m, { fresh = false } = {}) {
  const espn = fromMarket(m.market), key = oddsSport(m.sport, m.league);
  if (m.state !== 'pre' || !oddsKey() || !key) return espn;
  try { const x = await league(key, fresh), hit = findEvent(x.events, m), u = hit && fromEvent(hit, m.sport); return u ? { ...u, at: u.at || new Date(x.at).toISOString() } : espn; } catch (e) { if (fresh) throw e; console.warn('Unibet', e.message); return espn; }
}

/** IJshockey en honkbal: het model telt het totaal zonder verlenging, de bookmaker mét. Dan is het totaal niet te vergelijken. */
export const usable = (b, p) => (b?.total && p?.grid && !p.draw ? { ...b, total: null } : b);

/** Welke keuze in de bet builder hoort bij welke echte quotering? */
export function prices(b, draw) {
  const out = new Map(); if (!b) return out; const put = (id, o) => o > 1 && out.set(id, { o, src: b.src });
  if (b.draw && draw) { put('1x2:1', b.home); put('1x2:x', b.draw); put('1x2:2', b.away); } else if (!b.draw && !draw) { put('win:h', b.home); put('win:a', b.away); }
  if (b.total && b.total.line % 1) { put(`tot:o${b.total.line}`, b.total.over); put(`tot:u${b.total.line}`, b.total.under); }
  return out;
}
