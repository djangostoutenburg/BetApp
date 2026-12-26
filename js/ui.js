// Bouwstenen die op meer schermen terugkomen.
import { html, raw, date, pct, num, signed, safeUrl, nl, clubColors } from './util.js';
import { fairOdds } from './model.js';

export const initials = (n) => String(n || '?').split(/\s+/).map((w) => w[0]).join('').slice(0, 3).toUpperCase();
export function logo(o, cls = '') {
  const u = safeUrl(o?.logo);
  const txt = initials(o?.name || o?.short);
  return u ? html`<img class="logo ${cls}" src="${u}" alt="" loading="lazy" data-ini="${txt}">` : html`<span class="logo txt ${cls}" aria-hidden="true">${txt}</span>`;
}
/** Ontbrekende plaatjes worden initialen. */
export function fixImages(root) {
  root.addEventListener('error', (ev) => {
    const i = ev.target; if (i.tagName !== 'IMG') return;
    const s = document.createElement('span'); s.className = `${i.className} txt`; s.setAttribute('aria-hidden', 'true'); s.textContent = i.dataset.ini || '?'; i.replaceWith(s);
  }, true);
}
export const teamHref = (m, s) => (s.person && m.sport === 'darts' ? `#/darter/${s.id}` : s.person ? `#/sporter/${m.sport}/${m.league}/${s.id}/${encodeURIComponent(s.name)}` : `#/club/${m.sport}/${m.league}/${s.id}/${encodeURIComponent(s.name)}`);
const compact = (d) => new Date(d).toISOString().slice(0, 16).replace(/[-:]/g, '');
export const matchHref = (m) => `#/wedstrijd/${m.sport}/${m.league}/${m.eventId}/${m.id}/${compact(m.date)}`;
export const fromCompact = (s) => `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}T${s.slice(9, 11)}:${s.slice(11, 13)}Z`;

export const bar = (p, big = '') => html`<div class="bar ${big}" role="img" aria-label="Thuis ${pct(p.home)}${p.draw ? `, gelijk ${pct(p.draw)}` : ''}, uit ${pct(p.away)}"><i class="h" style="flex:${p.home.toFixed(4)}"></i>${p.draw > 0 ? html`<i class="d" style="flex:${p.draw.toFixed(4)}"></i>` : ''}<i class="a" style="flex:${p.away.toFixed(4)}"></i></div>`;

export function statusText(m) {
  if (/POSTPONED|CANCEL|ABANDON|SUSPEND/.test(m.statusName)) return nl(m.detail);
  if (m.state === 'in') return m.sport === 'soccer' ? (/HALF/.test(m.statusName) ? 'Rust' : `Live ${m.clock}`) : m.sport === 'baseball' ? `Live, inning ${m.period}` : m.period ? `Live, ${m.sport === 'tennis' ? 'set' : m.sport === 'mma' ? 'ronde' : 'periode'} ${m.period}${m.clock && m.sport !== 'tennis' && m.clock !== '0:00' ? ` · ${m.clock}` : ''}` : 'Live';
  if (m.state === 'post') return 'Afgelopen';
  return date(m.date, 'time');
}
export const hasScore = (m) => m.state !== 'pre' && (m.home.score !== null || m.home.text || m.home.sets.length > 0) && !/POSTPONED|CANCEL/.test(m.statusName);
const sets = (s) => s.sets.map((x) => x.v).join(' ');
export const scoreOf = (m, s) => (!hasScore(m) ? '' : m.sport === 'tennis' ? sets(s) : m.sport === 'mma' ? (s.winner ? 'Winst' : '') : s.text ?? s.score ?? '');

export function matchCard(m, extra = '') {
  const lost = (s, o) => (m.completed && o.winner && !s.winner ? 'lost' : '');
  return html`<div class="match" data-match="${m.sport}/${m.league}/${m.id}"><a class="mlink" href="${matchHref(m)}">
    <div class="meta"><span>${extra || (m.round && nl(m.round)) || m.city || ''}</span><span class="when ${m.state === 'in' ? 'live' : ''}">${statusText(m)}</span></div>
    ${[[m.home, m.away], [m.away, m.home]].map(([s, o]) => html`<div class="side ${lost(s, o)}">${logo(s)}<span class="nm">${s.name}</span><span class="sc">${scoreOf(m, s)}</span></div>`)}
    </a><div class="right" data-tip><div class="tip mute">${m.state === 'post' ? '' : 'Laden…'}</div></div></div>`;
}
export function tip(m, p) {
  if (!p) return html`<div class="tip mute">${m.sport === 'cricket' ? 'Alleen programma, geen voorspelling' : 'Te weinig gegevens voor een voorspelling'}</div>`;
  const best = p.home >= p.away && p.home >= p.draw ? [m.home.short, p.home] : p.away >= p.draw ? [m.away.short, p.away] : ['Gelijkspel', p.draw];
  const cell = (v) => html`<span class="${v === best[1] ? 'top' : ''}">${pct(v)}</span>`;
  return html`${bar(p)}<div class="trio" aria-hidden="true">${cell(p.home)}${p.draw ? cell(p.draw) : ''}${cell(p.away)}</div><span class="sr">Favoriet: ${best[0]} ${pct(best[1])}</span>`;
}

/** Kop in clubkleuren met schuine scheidslijn. mid is het middenstuk (tijd of stand). */
export function banner(m, mid, top, link = true) {
  const [c1, c2] = clubColors(m.home, m.away);
  const team = (s) => html`<${raw(link ? 'a' : 'span')} class="team" ${link ? html`href="${teamHref(m, s)}"` : ''}><span class="crest ${s.person ? 'round' : ''}">${logo(s, s.person ? 'big photo' : 'big')}</span><strong>${s.name}</strong>${s.record ? html`<span class="small num">${s.record}</span>` : ''}</${raw(link ? 'a' : 'span')}>`;
  return html`<div class="banner" style="--c1:${c1};--c2:${c2}"><div class="row between small bt">${top}</div><div class="versus">${team(m.home)}<div class="mid">${mid}</div>${team(m.away)}</div></div>`;
}
/** Uitgelichte wedstrijd op de startpagina. */
export function feature(m, name) {
  return html`<div class="feature" data-match="${m.sport}/${m.league}/${m.id}"><a class="mlink" href="${matchHref(m)}">${banner(m, html`${m.state === 'in' && hasScore(m) && m.home.score !== null ? `${m.home.score}-${m.away.score}` : date(m.date, 'time')}<small>${m.state === 'in' ? statusText(m) : date(m.date)}</small>`, html`<b>Uitgelicht</b><span>${name}</span>`, false)}</a><div class="fbody" data-tip><div class="tip mute">Laden…</div></div></div>`;
}

const FACTOR = { attack: 'Aanval', defence: 'Verdediging', home: 'Thuisvoordeel', form: 'Vorm (laatste 5)', league: 'Niveau competitie' };
export function factors(m, p) {
  const rows = p.factors.slice().sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  const max = Math.max(0.1, ...rows.map((r) => Math.abs(r.delta)));
  return html`<p class="small mute"><span class="key h"></span>in het voordeel van ${m.home.short} &nbsp; <span class="key a"></span>in het voordeel van ${m.away.short}</p>
  ${rows.map((r) => { const w = (Math.abs(r.delta) / max * 50).toFixed(1); return html`<div class="fac"><span>${FACTOR[r.key]}</span><span class="trk"><i class="${r.delta >= 0 ? 'h' : 'a'}" style="width:${w}%"></i></span><span class="num">${Math.abs(r.delta) < 0.005 ? '0' : `${num(Math.abs(r.delta) * 100, 0)} punten`}</span></div>`; })}
  <p class="small mute">Zoveel procentpunt schuift het verschil tussen beide winstkansen op door dit onderdeel. De onderdelen tellen niet precies op tot het totaal.</p>`;
}

export function matrix(m, p) {
  const sh = Math.max(0, Math.floor(p.score[0]) - 2), sa = Math.max(0, Math.floor(p.score[1]) - 2);
  const live = m.state === 'in'; const H = live ? Math.max(sh, m.home.score) : sh, A = live ? Math.max(sa, m.away.score) : sa;
  const n = 6; const at = (h, a) => p.grid.find((c) => c.h === h && c.a === a)?.p || 0;
  const max = Math.max(...p.grid.map((c) => c.p));
  const idx = [...Array(n).keys()];
  return html`<p class="small mute">Rijen: ${m.home.short}. Kolommen: ${m.away.short}. Hoe voller het groen, hoe waarschijnlijker.</p>
  <table class="matrix"><thead><tr><th><span class="sr">Uitslag</span></th>${idx.map((a) => html`<th>${A + a}</th>`)}</tr></thead><tbody>${idx.map((h) => html`<tr><th>${H + h}</th>${idx.map((a) => { const q = at(H + h, A + a); const o = q / max; return html`<td title="${H + h}-${A + a}: ${num(q * 100)}%" style="background:rgb(var(--home-rgb)/${(0.05 + o * 0.95).toFixed(2)});${o > 0.55 ? 'color:#fff' : ''}">${q >= 0.005 ? pct(q) : ''}</td>`; })}</tr>`)}</tbody></table>`;
}

export const odds = (p) => { const o = fairOdds(p); return o ? num(o, 2) : '–'; };
export function gameRow(g, sport, league) {
  const r = g.gf > g.ga ? 'W' : g.gf < g.ga ? 'L' : 'D';
  const m = { sport, league: g.league || league, eventId: g.id, id: g.id, date: g.date };
  return html`<li><a class="game" style="font-weight:400" href="${matchHref(m)}"><span class="res ${r}" title="${{ W: 'Winst', L: 'Verlies', D: 'Gelijk' }[r]}">${{ W: 'W', L: 'V', D: 'G' }[r]}</span><span class="small mute">${date(g.date, 'short')}</span><span class="nm">${g.venue === 'home' ? '' : g.venue === 'away' ? 'uit bij ' : 'tegen '}${g.oppName}</span><b class="num">${g.gf}-${g.ga}</b></a></li>`;
}
export const formDots = (games) => html`<span class="row" style="gap:3px;flex-wrap:nowrap">${games.slice(0, 5).reverse().map((g) => { const r = g.gf > g.ga ? 'W' : g.gf < g.ga ? 'L' : 'D'; return html`<span class="res ${r}" title="${date(g.date, 'short')} ${g.oppName} ${g.gf}-${g.ga}">${{ W: 'W', L: 'V', D: 'G' }[r]}</span>`; })}</span>`;

export function compare(rows) {
  return rows.map(([label, a, b, fa, fb]) => { const s = Math.abs(a) + Math.abs(b); return html`<div class="cmp"><span class="t">${label}</span><b>${fa ?? a}</b>${bar({ home: s ? Math.abs(a) / s : 0.5, draw: 0, away: s ? Math.abs(b) / s : 0.5 })}<b>${fb ?? b}</b></div>`; });
}
export const facts = (rows) => { const r = rows.filter(([, v]) => v !== null && v !== undefined && v !== '' && v !== false); return r.length ? html`<dl class="facts">${r.map(([k, v]) => html`<dt>${k}</dt><dd>${v}</dd>`)}</dl>` : ''; };
export const card = (title, body, cls = '') => (body ? html`<section class="card ${cls}"><h2>${title}</h2>${body}</section>` : '');
export const skeleton = (n = 3) => html`<div class="stack" aria-busy="true"><span class="sr">Laden</span>${Array.from({ length: n }, () => raw('<div class="skel"></div>'))}</div>`;
export const note = (t) => html`<p class="note">${t}</p>`;
export const failure = (what) => html`<div class="note" role="alert"><p><b>${what} kon niet worden geladen.</b> Controleer je verbinding en probeer het opnieuw.</p><button class="btn" data-retry>Opnieuw proberen</button></div>`;
export const news = (arts) => { const a = (arts || []).filter((x) => x.headline && safeUrl(x.links?.web?.href)).slice(0, 6); return a.length ? html`<ul class="list">${a.map((x) => html`<li><a lang="en" href="${safeUrl(x.links.web.href)}" target="_blank" rel="noopener noreferrer">${x.headline}</a><div class="small mute">${date(x.published || x.lastModified, 'full')} · ESPN, Engels</div></li>`)}</ul>` : ''; };
export function standingsTable(g, sport, league, mark = [], limit) {
  const race = g.rows[0]?.person, soc = sport === 'soccer' || sport === 'rugby' || sport === 'australian-football' || sport === 'hockey' || sport === 'rugby-league' || sport === 'cricket';
  const draws = g.rows.some((r) => r.t), otl = g.rows.some((r) => r.otl);
  return html`<div class="scroll"><table><thead><tr><th class="l">#</th><th class="l">${race ? 'Coureur' : 'Ploeg'}</th>${race ? '' : html`<th title="Gespeeld">G</th><th class="opt" title="Gewonnen">W</th>${draws ? html`<th class="opt" title="Gelijk">=</th>` : ''}<th class="opt" title="Verloren">V</th>${otl ? html`<th class="opt" title="Verloren na verlenging">VV</th>` : ''}<th title="Saldo">+/-</th>`}<th>${race || soc ? 'Punten' : 'Winst'}</th></tr></thead><tbody>
  ${g.rows.slice(0, limit).map((r, i) => html`<tr class="${mark.includes(r.id) ? 'mark' : ''}"><td class="l">${r.rank || i + 1}</td><td class="l"><a class="side" style="text-decoration:none" href="${teamHref({ sport, league }, r)}">${logo(r)}<span class="nm">${r.name}</span></a></td>${race ? '' : html`<td>${r.gp}</td><td class="opt">${r.w}</td>${draws ? html`<td class="opt">${r.t}</td>` : ''}<td class="opt">${r.l}</td>${otl ? html`<td class="opt">${r.otl}</td>` : ''}<td>${signed(r.gf - r.ga)}</td>`}<td><b>${race || soc ? r.pts ?? 0 : r.gp ? pct(r.w / r.gp) : '–'}</b></td></tr>`)}</tbody></table></div>`;
}
