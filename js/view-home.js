import { api } from './api.js';
import * as P from './parse.js';
import { predictMatch, table } from './data.js';
import { SPORTS, FEATURED, sportOf, leagueOf } from './leagues.js';
import { html, date, dayKey, addDays, keyDate, sourceDays } from './util.js';
import { matchCard, feature, tip, skeleton, failure, note, logo, standingsTable, card } from './ui.js';
import { favs } from './fav.js';
import { bookFor } from './book.js';
import { pickRow, source } from './picks.js';
import { dartsDay, nextDay } from './darts-data.js';
import { dartsTable } from './view-darts.js';

const ICON = { soccer: '⚽', basketball: '🏀', darts: '🎯', tennis: '🎾', racing: '🏎️', football: '🏈', hockey: '🏒', baseball: '⚾', mma: '🥊', golf: '⛳', rugby: '🏉', volleyball: '🏐', 'field-hockey': '🏑', 'rugby-league': '🏉', lacrosse: '🥍', cricket: '🏏', 'australian-football': '🏉' };
const calendarSport = (s) => ['racing', 'golf', 'mma'].includes(s);

function sportChips(cur, href, all = true) {
  return html`<div class="chips sports" role="group" aria-label="Sport">${all ? html`<a class="chip" href="${href('')}" ${cur ? '' : html`aria-current="true"`}><span aria-hidden="true">⭐</span>Alles</a>` : ''}${SPORTS.map((s) => html`<a class="chip" href="${href(s.id)}" ${cur === s.id ? html`aria-current="true"` : ''}><span aria-hidden="true">${ICON[s.id] || ''}</span>${s.name}</a>`)}${all ? html`<a class="chip" href="#/meer/Handball"><span aria-hidden="true">➕</span>Meer</a>` : ''}</div>`;
}

const fieldCard = (f) => html`<a class="match" href="#/veld/${f.sport}/${f.league}/${f.id}/${new Date(f.date).toISOString().slice(0, 10).replaceAll('-', '')}"><div class="meta"><span>${[f.city, f.country].filter(Boolean).join(', ')}</span><span class="${f.state === 'in' ? 'live' : ''}">${f.state === 'in' ? 'Bezig' : f.state === 'post' ? 'Afgelopen' : 'Gepland'}</span></div><h3>${f.name}</h3><div class="tip"><span>${dayKey(f.date) === dayKey(f.end) ? date(f.date) : `${date(f.date, 'short')} t/m ${date(f.end, 'short')}`}</span></div></a>`;

/** Kaarten krijgen hun voorspelling pas als ze in beeld komen. */
function lazyTips(root, byKey, alive) {
  const io = new IntersectionObserver((es) => es.forEach(async (en) => {
    if (!en.isIntersecting) return;
    io.unobserve(en.target);
    const m = byKey.get(en.target.dataset.match), box = en.target.querySelector('[data-tip]');
    try { const [{ pred }, book] = await Promise.all([predictMatch(m), bookFor(m)]); if (!alive()) return; if (m.state === 'pre' && pred) box.innerHTML = html`${pickRow(m, pred, book, en.target.className === 'feature')}<div class="src ${book ? 'real' : ''}">${source(book)}</div>`; else box.innerHTML = tip(m, pred?.pre ? { ...pred, ...(m.state === 'post' ? pred.pre : {}) } : pred); } catch { if (alive()) box.innerHTML = html`<div class="tip mute">Voorspelling nu niet beschikbaar</div>`; }
  }), { rootMargin: '150px' });
  return (el) => el.querySelectorAll('[data-match]').forEach((c) => byKey.has(c.dataset.match) && io.observe(c));
}

export async function home(el, { sport, day }, alive) {
  const today = dayKey(new Date()); day = /^\d{4}-\d\d-\d\d$/.test(day || '') ? day : today;
  const s = sportOf(sport);
  const to = (sp, d = day) => `#/${sp ? `sport/${sp}` : 'dag'}/${d}`;
  const cal = s && calendarSport(s.id);
  el.innerHTML = html`<div class="mast"><h1>${s ? s.name : 'Wedstrijden'}</h1><p class="mute">${cal ? 'Alle evenementen vanaf deze maand.' : day === today ? 'Tik op een quotering om hem op je bon te zetten. Het percentage is de kans volgens het model.' : date(keyDate(day), 'long')}</p>
    ${sportChips(sport, (x) => to(x))}
    ${cal ? '' : html`<div class="row" style="margin-top:8px;flex-wrap:nowrap"><div class="chips" role="group" aria-label="Dag">${[-2, -1, 0, 1, 2, 3, 4, 5, 6].map((n) => { const k = addDays(today, n); return html`<a class="chip day" href="${to(sport, k)}" ${k === day ? html`aria-current="true"` : ''}><small>${n === 0 ? 'Vandaag' : n === 1 ? 'Morgen' : n === -1 ? 'Gisteren' : date(keyDate(k), 'wd')}</small>${date(keyDate(k), 'short')}</a>`; })}<label class="chip day"><small>Datum</small><input type="date" id="day" value="${day}" aria-label="Andere datum"></label></div></div>`}</div>
    <div id="top"></div><div id="fav"></div><div id="out">${skeleton(3)}</div>`;
  el.querySelector('#day')?.addEventListener('change', (ev) => { if (ev.target.value) location.hash = to(sport, ev.target.value); });
  const out = el.querySelector('#out');
  const byKey = new Map(), watch = lazyTips(el, byKey, alive);
  const add = (ms) => ms.forEach((m) => byKey.set(`${m.sport}/${m.league}/${m.id}`, m));
  if (day === today && !sport) favourites(el.querySelector('#fav'), add, watch, alive);

  const leagues = (s ? s.leagues.map((l) => [s.id, l.id]) : FEATURED).map(([sp, id]) => ({ sp, id, lg: leagueOf(sp, id), sport: sportOf(sp) }));
  const now = new Date();
  const months = [0, 1, 2, 3].map((n) => dayKey(new Date(now.getFullYear(), now.getMonth() + n, 1, 12)).slice(0, 7).replace('-', ''));
  const next = new Set(); let failed = 0, shown = 0;
  const order = new Map(leagues.map((l, i) => [`${l.sp}/${l.id}`, i]));
  const slots = leagues.map(() => ''); let queued = false;
  const paint = () => { queued = false; if (!alive()) return; const all = slots.filter(Boolean); if (all.length) { out.innerHTML = all.map(String).join(''); watch(out); }
    // topper: live of nog te spelen, uit de eerste competitie met programma, met de sterkste ploegen
    const open = [...byKey.values()].filter((m) => m.state !== 'post' && order.has(`${m.sport}/${m.league}`)), rank = (m) => order.get(`${m.sport}/${m.league}`), wins = (m) => [m.home, m.away].reduce((n, x) => n + (parseInt(x.record, 10) || 0), 0);
    const best = open.sort((a, b) => rank(a) - rank(b) || wins(b) - wins(a))[0], box = el.querySelector('#top');
    if (best && !cal && box.dataset.id !== best.id) { box.dataset.id = best.id; box.innerHTML = feature(best, leagueOf(best.sport, best.league)?.name); watch(box); } };
  await Promise.all(leagues.map(async ({ sp, id, lg, sport: so }, i) => {
    try {
      if (sp === 'darts') {
        const ms = await dartsDay(day); add(ms); shown += ms.length;
        if (ms.length) { slots[i] = html`<section class="league panel"><header><h2>${ms[0].title}</h2><a class="small" href="#/standen/darts">Ranglijst</a></header><div class="matches">${ms.map((m) => matchCard(m))}</div></section>`; if (!queued) { queued = true; setTimeout(paint, 60); } } else if (s) { const n = await nextDay().catch(() => null); if (n > day) next.add(n); }
        return;
      }
      const sbs = await Promise.allSettled((cal ? months : sourceDays(day)).map((d) => (cal ? api.month : api.scoreboard)(sp, id, d)));
      const ok = sbs.filter((x) => x.status === 'fulfilled').map((x) => x.value);
      if (!ok.length) throw new Error();
      let body, count;
      if (so.kind === 'field') {
        const seen = new Map(ok.flatMap((x) => x.events || []).map((e) => [e.id, P.field(e, sp, id)]));
        const fs = [...seen.values()].filter((f) => cal || (dayKey(f.date) <= day && dayKey(f.end) >= day)).sort((a, b) => new Date(a.date) - new Date(b.date));
        count = fs.length; body = fs.map(fieldCard);
      } else {
        const seen = new Map(ok.flatMap((x) => P.matches(x, sp, id)).map((m) => [m.id, m]));
        let ms = [...seen.values()].filter((m) => (cal ? m.state !== 'post' || dayKey(m.date) >= addDays(today, -2) : dayKey(m.date) === day)).sort((a, b) => (a.state === 'in' ? 0 : 1) - (b.state === 'in' ? 0 : 1) || new Date(a.date) - new Date(b.date));
        if (sp === 'mma') { // eerstvolgende avond eerst, daarbinnen het hoofdgevecht voorop
          const first = {}; ms = ms.filter((m) => !/\bTBA\b/.test(m.home.name + m.away.name)); ms.forEach((m) => { first[m.eventId] ??= +new Date(m.date); });
          ms.reverse().sort((a, b) => first[a.eventId] - first[b.eventId]);
        }
        add(ms); count = ms.length;
        body = ms.map((m) => matchCard(m, sp === 'tennis' || sp === 'mma' ? `${m.title}${cal ? `, ${date(m.date, 'short')}` : ''}` : ''));
        if (!count) for (const c of ok[0].leagues?.[0]?.calendar || []) if (typeof c === 'string' && c.slice(0, 10) > day) { next.add(c.slice(0, 10)); break; }
      }
      shown += count;
      if (count) {
        slots[i] = html`<section class="league panel"><header><h2>${lg.name} <span class="mute small" style="font-weight:400">${lg.country}</span></h2>${['mma', 'golf'].includes(sp) ? '' : html`<a class="small" href="#/standen/${sp}/${id}">${sp === 'tennis' ? 'Ranglijst' : 'Stand'}</a>`}</header><div class="matches">${body}</div></section>`;
        if (!queued) { queued = true; setTimeout(paint, 60); }
      }
    } catch { failed++; }
  }));
  if (!alive()) return;
  if (shown) { paint(); if (failed) out.insertAdjacentHTML('beforeend', note(`${failed} competities konden niet worden geladen.`)); return; }
  const n = [...next].sort()[0];
  out.innerHTML = failed === leagues.length ? failure('Het programma') : html`<div class="note"><p><b>Geen wedstrijden ${day === today ? 'vandaag' : 'op deze dag'}${s ? ` bij ${s.name.toLowerCase()}` : ''}.</b></p>${n ? html`<a class="btn" href="${to(sport, n)}">Naar de volgende speeldag: ${date(keyDate(n))}</a>` : html`<p>Kies een andere dag of sport.</p>`}</div>`;
}

async function favourites(el, add, watch, alive) {
  const f = favs(); if (!f.length) return;
  const rows = await Promise.all(f.map(async (t) => {
    try {
      const m = t.sport === 'soccer' ? P.upcoming(await api.schedule('soccer', 'all', t.id, { fixture: 'true' }), t.sport, t.league)[0] : P.upcoming(await api.schedule(t.sport, t.league, t.id), t.sport, t.league)[0];
      return m ? { m } : { t };
    } catch { return { t }; }
  }));
  if (!alive()) return;
  const uniq = new Map(rows.filter((r) => r.m).map((r) => [r.m.id, r.m])); add([...uniq.values()]);
  el.innerHTML = html`<section class="league panel"><header><h2>Jouw clubs</h2></header><div class="matches">${[...uniq.values()].map((m) => matchCard(m, `${date(m.date)}${leagueOf(m.sport, m.league) ? `, ${leagueOf(m.sport, m.league).name}` : ''}`))}</div><p class="row">${rows.filter((r) => r.t).map(({ t }) => html`<a class="chip" href="#/club/${t.sport}/${t.league}/${t.id}/${encodeURIComponent(t.name)}">${logo(t)} ${t.name}</a>`)}</p></section>`;
  watch(el);
}

export async function tables(el, { sport = 'soccer', league }, alive) {
  const s = sportOf(sport) || SPORTS[0]; league ||= s.leagues[0].id;
  const lg = leagueOf(s.id, league);
  el.innerHTML = html`<h1>Standen</h1>${sportChips(s.id, (x) => `#/standen/${x}`, false)}
    <p><label class="lab">Competitie<select class="field" id="lg">${!lg ? html`<option value="${league}" selected>${league}</option>` : ''}${s.leagues.map((l) => html`<option value="${l.id}" ${l.id === league ? html`selected` : ''}>${l.name}${l.country ? ` (${l.country})` : ''}</option>`)}</select></label></p><div id="out">${skeleton(1)}</div>`;
  el.querySelector('#lg').addEventListener('change', (ev) => { location.hash = `#/standen/${s.id}/${ev.target.value}`; });
  const out = el.querySelector('#out');
  try {
    if (s.id === 'darts') { const t = await dartsTable(); if (alive()) out.innerHTML = t; return; }
    if (s.id === 'tennis') {
      const rk = P.rankings(await api.rankings('tennis', league)); if (!alive()) return;
      out.innerHTML = card('Wereldranglijst', html`<div class="scroll"><table><thead><tr><th class="l">#</th><th class="l">Speler</th><th>Leeftijd</th><th>Punten</th></tr></thead><tbody>${[...rk].map(([id, r]) => html`<tr><td class="l">${r.rank}</td><td class="l"><a class="side" style="text-decoration:none" href="#/sporter/tennis/${league}/${id}/${encodeURIComponent(r.name)}">${logo(r, 'photo')}<span class="nm">${r.name}</span></a></td><td>${r.age ?? '–'}</td><td><b>${Number(r.points).toLocaleString('nl-NL')}</b></td></tr>`)}</tbody></table></div>`);
      return;
    }
    if (['mma', 'golf'].includes(s.id)) { out.innerHTML = note('De bron heeft voor deze sport geen stand.'); return; }
    const st = await table(s.id, league); if (!alive()) return;
    const gs = st.groups.filter((g) => g.rows.length);
    out.innerHTML = gs.length ? html`<div class="stack">${gs.map((g) => card(g.name || lg?.name || 'Stand', standingsTable(g, s.id, league)))}</div>` : note('Er is nu geen stand voor deze competitie.');
  } catch { if (alive()) out.innerHTML = failure('De stand'); }
}

const MORE = ['Handball', 'Volleyball', 'Field Hockey', 'Cycling', 'Snooker', 'Table Tennis', 'Badminton', 'Motorsport', 'Athletics', 'Esports'];
const MORE_NL = { Volleyball: 'Volleybal', Handball: 'Handbal', 'Field Hockey': 'Hockey', Cycling: 'Wielrennen', 'Table Tennis': 'Tafeltennis', Motorsport: 'Motorsport', Athletics: 'Atletiek' };
export async function more(el, { sport = 'Handball', day }, alive) {
  const today = dayKey(new Date()); day ||= today;
  const nm = MORE_NL[sport] || sport;
  el.innerHTML = html`<h1>Meer sporten</h1><p class="mute">Voor deze sporten geeft de gratis bron alleen een deel van het programma. Een voorspelling maak je zelf, met je eigen inschatting van beide kanten.</p>
    <div class="chips">${MORE.map((x) => html`<a class="chip" href="#/meer/${encodeURIComponent(x)}/${day}" ${x === sport ? html`aria-current="true"` : ''}>${MORE_NL[x] || x}</a>`)}</div>
    <div class="chips">${[0, 1, 2, 3, 4, 5, 6].map((n) => { const k = addDays(today, n); return html`<a class="chip day" href="#/meer/${encodeURIComponent(sport)}/${k}" ${k === day ? html`aria-current="true"` : ''}><small>${n === 0 ? 'Vandaag' : date(keyDate(k), 'wd')}</small>${date(keyDate(k), 'short')}</a>`; })}</div><div id="out" style="margin-top:16px">${skeleton(1)}</div>`;
  const out = el.querySelector('#out');
  try {
    const d = await api.sdbDay(day, sport); if (!alive()) return;
    const ev = d?.events || [];
    out.innerHTML = ev.length ? html`<div class="matches">${ev.map((e) => {
      const duel = e.strHomeTeam && e.strAwayTeam, t = e.strTimestamp && !/T00:00:00/.test(e.strTimestamp) ? date(`${e.strTimestamp}Z`, 'time') : '';
      return html`<div class="match"><div class="meta"><span>${e.strLeague}</span><span>${t}</span></div>${duel ? [['strHomeTeam', 'strHomeTeamBadge', 'intHomeScore'], ['strAwayTeam', 'strAwayTeamBadge', 'intAwayScore']].map(([n, b, sc]) => html`<div class="side">${logo({ name: e[n], logo: e[b] })}<a class="nm" href="#/profiel/${encodeURIComponent(e[n])}">${e[n]}</a><span class="sc">${e[sc] ?? ''}</span></div>`) : html`<h3>${e.strEvent}</h3>`}${e.strVenue ? html`<p class="small mute">${[e.strVenue, e.strCity].filter(Boolean).join(', ')}</p>` : ''}${e.strResult ? html`<details class="small"><summary>Programma en uitslagen (Engels)</summary><p class="bio">${e.strResult}</p></details>` : ''}${duel ? html`<p><a class="btn" href="#/eigen/${encodeURIComponent(e.strHomeTeam)}/${encodeURIComponent(e.strAwayTeam)}">Zelf berekenen</a></p>` : ''}</div>`;
    })}</div>` : html`<div class="note"><p><b>Geen ${nm.toLowerCase()} gevonden op deze dag.</b></p><a class="btn" href="#/eigen">Zelf een wedstrijd berekenen</a></div>`;
  } catch { if (alive()) out.innerHTML = failure('Het programma'); }
}
