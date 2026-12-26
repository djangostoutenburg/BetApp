import { home, tables, more } from './view-home.js';
import { match, fieldView } from './view-match.js';
import { club, athlete, search, profile } from './view-profile.js';
import { darter } from './view-darts.js';
import { own, explain } from './view-tools.js';
import { bon } from './view-bet.js';
import { unibet } from './view-unibet.js';
import { count, total } from './slip.js';
import { togglePick, syncPicks } from './picks.js';
import { num } from './util.js';
import { failure, fixImages, note } from './ui.js';

const main = document.getElementById('main');
fixImages(main);
const ROUTES = {
  '': [home, [], 'home'], dag: [home, ['day'], 'home'], sport: [home, ['sport', 'day'], 'home'], meer: [more, ['sport', 'day'], 'home'],
  wedstrijd: [match, ['sport', 'league', 'event', 'id', 'when'], 'home'], veld: [fieldView, ['sport', 'league', 'id', 'when'], 'home'],
  standen: [tables, ['sport', 'league'], 'standen'], club: [club, ['sport', 'league', 'id', 'name'], ''], sporter: [athlete, ['sport', 'league', 'id', 'name'], ''], profiel: [profile, ['name'], ''],
  darter: [darter, ['id'], ''],
  bon: [bon, [], 'bon'], unibet: [unibet, [], 'bon'],
  zoek: [search, ['q'], 'zoek'], eigen: [own, ['a', 'b'], 'bon'], uitleg: [explain, [], 'uitleg'],
};
const TITLES = { standen: 'Standen', bon: 'Mijn bon', unibet: 'Quoteringen van Unibet', zoek: 'Zoeken', eigen: 'Zelf berekenen', uitleg: 'Uitleg' };
let turn = 0, timer;
const decode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

async function render({ keep = false } = {}) {
  const me = ++turn; clearTimeout(timer);
  const [name, ...rest] = location.hash.replace(/^#\/?/, '').split('/').map(decode);
  const [view, keys, nav] = ROUTES[name] || [];
  document.querySelectorAll('[data-nav]').forEach((a) => (a.dataset.nav === nav ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  document.title = TITLES[name] ? `${TITLES[name]} | BetApp` : 'BetApp: sportvoorspellingen';
  const el = document.createElement('div'); main.replaceChildren(el);
  if (!keep) { scrollTo(0, 0); if (me > 1) main.focus({ preventScroll: true }); }
  if (!view) { el.innerHTML = note('Deze pagina bestaat niet.'); return; }
  const alive = () => me === turn;
  try { await view(el, Object.fromEntries(keys.map((k, i) => [k, rest[i] || undefined])), alive); } catch (e) { console.error(e); if (alive()) el.innerHTML = failure('Deze pagina'); }
  if (alive()) schedule();
}
/** Bij live wedstrijden elke minuut verversen, maar niet terwijl iemand in een tabblad leest. */
function schedule() {
  const list = main.querySelector('.matches .live'), one = main.querySelector('.hero .live');
  if (!list && !one) return;
  timer = setTimeout(() => {
    const tab = main.querySelector('.tabs [aria-selected=true]');
    if (document.hidden || (tab && tab.dataset.i !== '0')) return schedule();
    const y = scrollY; main.style.minHeight = `${main.offsetHeight}px`;
    render({ keep: true }).then(() => { scrollTo(0, y); main.style.minHeight = ''; });
  }, 60000);
}
main.addEventListener('click', (e) => { const b = e.target.closest('[data-pick]'); if (b) { togglePick(b.dataset.pick); return; } if (e.target.closest('[data-retry]')) render(); });
const badge = () => { const b = document.getElementById('bonn'), n = count(); b.textContent = n || ''; b.hidden = !n; syncPicks(); betbar(); };
/** Balk met de bon, op elke pagina behalve de bon zelf en de bet builder. */
function betbar() { const n = count(), t = total(), a = document.getElementById('betbar'); a.hidden = !n || /^#\/bon/.test(location.hash) || !!main.querySelector('.dock:not([hidden])'); if (n) a.innerHTML = `<span><b>${n}</b> ${n === 1 ? 'keuze' : 'keuzes'} op je bon</span><strong>${num(t.o, 2)}</strong>`; }
new MutationObserver(betbar).observe(main, { childList: true, subtree: true });
addEventListener('betapp:bon', badge); badge();
addEventListener('hashchange', () => { betbar(); render(); });
render();
