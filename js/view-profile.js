// Alles over een club of sporter: ESPN, TheSportsDB en Wikipedia samengevoegd.
import { api } from './api.js';
import * as P from './parse.js';
import { teamGames, table } from './data.js';
import { leagueOf, sportOf } from './leagues.js';
import { html, date, num, nl, metric, safeUrl, sameName, clubColors } from './util.js';
import { logo, facts, card, skeleton, note, failure, news, gameRow, formDots, matchCard } from './ui.js';
import { fights } from './view-match.js';
import { slug } from './darts.js';
import { isFav, toggleFav } from './fav.js';

const soft = (p) => p.catch(() => null);
const SDB_SPORT = { soccer: 'Soccer', basketball: 'Basketball', hockey: 'Ice Hockey', football: 'American Football', baseball: 'Baseball', tennis: 'Tennis', racing: 'Motorsport', mma: 'Fighting', golf: 'Golf', darts: 'Darts', volleyball: 'Volleyball', 'field-hockey': 'Field Hockey', 'rugby-league': 'Rugby', lacrosse: 'Lacrosse', cricket: 'Cricket', rugby: 'Rugby', 'australian-football': 'Australian Football' };
const HINT = { soccer: 'voetbal', basketball: 'basketbal', hockey: 'ijshockey', football: 'American football', baseball: 'honkbal', tennis: 'tennis', racing: 'autocoureur', mma: 'vechter', golf: 'golf', darts: 'darter', volleyball: 'volleybal', 'field-hockey': 'hockey', 'rugby-league': 'rugby league', lacrosse: 'lacrosse', cricket: 'cricket', rugby: 'rugby', 'australian-football': 'Australian football' };

export async function wiki(name, sport) {
  const d = await soft(api.wiki(`${name} ${HINT[sport] || ''}`.trim()));
  const pages = Object.values(d?.query?.pages || {}).sort((a, b) => a.index - b.index).filter((p) => p.extract && !/doorverwijs|kan verwijzen naar/i.test(p.extract.slice(0, 200)) && sameName(name, p.title) && !/^(lijst|seizoen)|\d{4}/i.test(p.title));
  const p = pages[0];
  return p ? { text: p.extract.slice(0, 1800), url: p.fullurl, img: p.thumbnail?.source } : null;
}
export const about = (w, sdb) => {
  const text = w?.text || sdb?.strDescriptionNL || sdb?.strDescriptionEN; if (!text) return '';
  const first = text.length > 700 ? `${text.slice(0, text.lastIndexOf(' ', 700))}…` : text;
  return card('Achtergrond', html`<div class="bio" ${!w && !sdb.strDescriptionNL ? html`lang="en"` : ''}>${first}</div>${text.length > 700 ? html`<details><summary>Lees verder</summary><div class="bio">${text.slice(first.length - 1)}</div></details>` : ''}<p class="small mute">Bron: ${w ? html`<a href="${safeUrl(w.url)}" target="_blank" rel="noopener noreferrer">Wikipedia</a> (CC BY-SA)` : 'TheSportsDB (Engels)'}</p>`, 'wide');
};
const ext = (u, t) => { const s = safeUrl(u); return s ? html`<a href="${s}" target="_blank" rel="noopener noreferrer">${t}</a>` : null; };

function star(o) { return html`<button class="star" data-star aria-pressed="${isFav(o.sport, o.league, o.id)}">${isFav(o.sport, o.league, o.id) ? '★ Volg je' : '☆ Volgen'}</button>`; }
function bindStar(el, o) { el.querySelector('[data-star]')?.addEventListener('click', (e) => { const on = toggleFav(o); e.target.textContent = on ? '★ Volg je' : '☆ Volgen'; e.target.setAttribute('aria-pressed', on); }); }

/** Tabblad op de wedstrijdpagina. */
export function dossier(el, m, s, alive) { return (s.person ? athlete : club)(el, { sport: m.sport, league: m.league, id: s.id, name: s.name, logo: s.logo, sub: true }, alive); }

export async function club(el, { sport, league, id, name, logo: lg0, sub }, alive) {
  el.innerHTML = skeleton(3);
  const year = new Date().getFullYear();
  const [sched, next, roster, st, sdbR, w] = await Promise.all([
    soft(api.schedule(sport, sport === 'soccer' ? 'all' : league, id)), sport === 'soccer' ? soft(api.schedule(sport, 'all', id, { fixture: 'true' })) : null,
    soft(api.roster(sport, league, id)), soft(table(sport, league)), soft(api.sdbTeam(name)), wiki(name, sport)]);
  if (!alive() || !el.isConnected) return;
  if (!sched && !roster && !st && !sdbR && !w) { el.innerHTML = failure('De clubinformatie'); return; }
  const t = sched?.team || roster?.team || {};
  let gs = sched ? P.games(sched, id).sort((a, b) => new Date(b.date) - new Date(a.date)) : [];
  if (!gs.length) gs = await soft(teamGames(sport, league, id, year)) || [];
  if (!alive() || !el.isConnected) return;
  const sdb = (sdbR?.teams || []).find((x) => x.strSport === SDB_SPORT[sport] && sameName(name, `${x.strTeam} ${x.strTeamAlternate || ''}`) && !(sport === 'soccer' && x.strGender === 'Female' && !/women|vrouwen/i.test(name)));
  const o = { sport, league, id, name: t.displayName || name, logo: lg0 || t.logo || sdb?.strBadge };
  const g = st?.groups.find((x) => x.rows.some((r) => r.id === id)), row = g?.rows.find((r) => r.id === id), pos = g ? g.rows.indexOf(row) + 1 : 0;
  const up = P.upcoming(next || sched, sport, league).filter((x) => new Date(x.date) > Date.now() - 864e5).slice(0, 4);
  const plain = gs.filter((x) => !/friendly/.test(x.league || ''));
  const part = (v) => { const l = plain.filter((x) => x.venue === v); return l.length ? `${l.filter((x) => x.gf > x.ga).length} van ${l.length} gewonnen` : null; };
  const streak = (() => { const k = (x) => Math.sign(x.gf - x.ga); if (!plain[0]) return null; let n = 0; while (plain[n] && k(plain[n]) === k(plain[0])) n++; return n > 1 ? `${n}x ${k(plain[0]) > 0 ? 'gewonnen' : k(plain[0]) < 0 ? 'verloren' : 'gelijk'}` : null; })();
  const zero = plain.filter((x) => x.ga === 0).length;
  const people = (roster?.athletes || []).flatMap((x) => x.items || [x]).filter((x) => x?.displayName);
  const groups = {}; for (const p of people) (groups[p.position?.displayName || 'Overig'] ??= []).push(p);
  const stat = (p, k) => p.statistics?.splits?.categories?.flatMap((c) => c.stats).find((s) => s.name === k)?.value || 0;
  const scorers = sport === 'soccer' ? people.map((p) => ({ p, g: stat(p, 'totalGoals'), a: stat(p, 'goalAssists') })).filter((x) => x.g + x.a > 0).sort((x, y) => y.g - x.g || y.a - x.a).slice(0, 8) : [];
  const ages = people.map((p) => p.age).filter(Boolean);
  const coach = sport !== 'soccer' && roster?.coach?.[0] ? `${roster.coach[0].firstName} ${roster.coach[0].lastName}` : null; // bij voetbal is dit veld in de bron verouderd
  const who = (p) => html`<a href="#/sporter/${sport}/${league}/${p.id}/${encodeURIComponent(p.displayName)}">${p.displayName}</a>`;
  if (!sub) document.title = `${o.name} | BetApp`;
  el.innerHTML = html`<div class="stack"><div class="card hero profile solid" style="--c1:${clubColors({ color: t.color, alt: t.alternateColor })[0]}"><span class="crest">${logo(o, 'big')}</span><div>${sub ? html`<h2><a href="#/club/${sport}/${league}/${id}/${encodeURIComponent(o.name)}">${o.name}</a></h2>` : html`<h1>${o.name}</h1>`}<p class="mute" style="margin:4px 0 8px">${[leagueOf(sport, league)?.name || sportOf(sport)?.name, sdb?.strLocation].filter(Boolean).join(' · ')}</p>${formDots(plain)}</div>${star(o)}</div>
  <div class="grid">
    ${card('Dit seizoen', facts([['Positie', row ? `${pos} van ${g.rows.length}${st.groups.length > 1 ? ` (${g.name})` : ''}` : null], ['Gespeeld', row?.gp], ['Winst, gelijk, verlies', row ? `${row.w}, ${row.t}, ${row.l + row.otl}` : null], ['Gemiddeld voor', row?.gp ? num(row.gf / row.gp) : null], ['Gemiddeld tegen', row?.gp ? num(row.ga / row.gp) : null], ['Thuis, alle competities', part('home')], ['Uit, alle competities', part('away')], ['Huidige reeks', streak], ['Zonder tegentreffer', ['soccer', 'hockey'].includes(sport) && plain.length ? `${zero} van ${plain.length}` : null]]))}
    ${card('Over de club', facts([['Opgericht', sdb?.intFormedYear > 0 ? sdb.intFormedYear : null], ['Bijnaam', sdb?.strKeywords], ['Stadion', sdb?.strStadium], ['Plaats', sdb?.strLocation], ['Coach', coach], ['Selectie', people.length ? `${people.length} spelers` : null], ['Gemiddelde leeftijd', ages.length ? `${num(ages.reduce((a, b) => a + b, 0) / ages.length)} jaar` : null], ['Website', ext(sdb?.strWebsite, 'Officiële site')], ['Instagram', ext(sdb?.strInstagram, 'Instagram')]]))}
    ${up.length ? card('Komende wedstrijden', html`<div class="stack">${up.map((m) => matchCard({ ...m }, `${date(m.date)}${leagueOf(m.sport, m.league) ? `, ${leagueOf(m.sport, m.league).name}` : ''}`))}</div>`) : ''}
    ${gs.length ? card('Laatste uitslagen', html`<ul class="list">${gs.slice(0, 10).map((x) => gameRow(x, sport, league))}</ul>`) : ''}
    ${scorers.length ? card('Doelpunten en assists', html`<table><thead><tr><th class="l">Speler</th><th>Goals</th><th>Assists</th></tr></thead><tbody>${scorers.map((x) => html`<tr><td class="l">${who(x.p)}</td><td><b>${x.g}</b></td><td>${x.a}</td></tr>`)}</tbody></table>`) : ''}
    ${about(w, sdb)}
    ${people.length ? card('Selectie', html`<div class="grid">${Object.entries(groups).map(([k, l]) => html`<div><h3>${nl(k)}</h3><ul class="list small" style="margin-top:8px">${l.map((p) => html`<li>${who(p)} <span class="mute">${[p.jersey && `#${p.jersey}`, p.age && `${p.age} jaar`, nl(p.citizenship)].filter(Boolean).join(' · ')}</span>${p.injuries?.length ? html` <b>${nl(p.injuries[0].status)}</b>` : ''}</li>`)}</ul></div>`)}</div>`, 'wide') : ''}
  </div></div>`;
  el.querySelectorAll('[data-tip]').forEach((x) => x.remove());
  bindStar(el, o);
}

const birth = (s) => { const m = /^(\d+)\/(\d+)\/(\d{4})/.exec(s || ''); return m ? date(new Date(+m[3], m[2] - 1, +m[1]), 'full') : null; };
function statTable(ov) {
  const s = ov?.statistics; if (!s?.splits?.length || !s.labels) return '';
  return card('Statistieken', html`<div class="scroll"><table><thead><tr><th class="l">Periode</th>${s.labels.map((l, i) => html`<th title="${nl(s.names?.[i], s.displayNames?.[i])}">${l}</th>`)}</tr></thead><tbody>${s.splits.slice(0, 6).map((x) => html`<tr><td class="l">${{ 'Regular Season': 'Dit seizoen', Career: 'Loopbaan', Projected: 'Prognose' }[x.displayName] || x.displayName}</td>${x.stats.map((v) => html`<td>${v}</td>`)}</tr>`)}</tbody></table></div><details class="small"><summary>Wat betekenen de afkortingen?</summary><p>${s.labels.map((l, i) => `${l}: ${nl(s.names?.[i], s.displayNames?.[i])}`).join(', ')}</p></details>`, 'wide');
}
function gameLog(ov, sport, league) {
  const l = ov?.gameLog?.statistics?.[0], ev = ov?.gameLog?.events; if (!l?.events?.length || !ev) return '';
  const rows = l.events.map((e) => ({ e: ev[e.eventId], s: e.stats })).filter((x) => x.e).sort((a, b) => new Date(b.e.gameDate) - new Date(a.e.gameDate)).slice(0, 8);
  return rows.length ? card('Laatste wedstrijden', html`<div class="scroll"><table><thead><tr><th class="l">Datum</th><th class="l">Tegen</th><th>Uitslag</th>${l.labels.map((x, i) => html`<th title="${nl(l.names?.[i], l.displayNames?.[i])}">${x}</th>`)}</tr></thead><tbody>${rows.map(({ e, s }) => html`<tr><td class="l">${date(e.gameDate, 'short')}</td><td class="l">${e.opponent?.abbreviation || e.opponent?.displayName}</td><td>${{ W: 'W', L: 'V', D: 'G' }[e.gameResult] || ''} ${e.score}</td>${s.map((v) => html`<td>${{ Started: 'Basis', Sub: 'Inval' }[v] || v}</td>`)}</tr>`)}</tbody></table></div>`, 'wide') : '';
}

export async function athlete(el, { sport, league, id, name, logo: lg0, sub }, alive) {
  el.innerHTML = skeleton(3);
  const [d, ov, rkD, st, sdbR, w] = await Promise.all([soft(api.athlete(sport, league, id)), soft(api.overview(sport, league, id)), sport === 'tennis' ? soft(api.rankings(sport, league)) : null, sport === 'racing' ? soft(table(sport, league)) : null, soft(api.sdbPlayer(name)), wiki(name, sport)]);
  if (!alive() || !el.isConnected) return;
  if (!d && !ov && !sdbR && !w) { el.innerHTML = failure('De informatie over deze sporter'); return; }
  const a = d?.athlete || {}, sdb = (sdbR?.player || []).find((x) => x.strSport === SDB_SPORT[sport] && sameName(name, x.strPlayer));
  const rk = rkD ? P.rankings(rkD).get(id) : null, row = st?.groups[0]?.rows.find((r) => r.id === id);
  const o = { name: a.displayName || name, logo: a.headshot?.href || sdb?.strCutout || sdb?.strThumb || w?.img || lg0 };
  const sum = (a.statsSummary?.statistics || []).slice(0, 6);
  if (!sub) document.title = `${o.name} | BetApp`;
  const T = a.team;
  el.innerHTML = html`<div class="stack"><div class="card hero profile solid" style="--c1:${clubColors(a.team ? { color: a.team.color, alt: a.team.alternateColor } : null)[0]}"><span class="crest round">${logo(o, 'big photo')}</span><div>${sub ? html`<h2><a href="#/sporter/${sport}/${league}/${id}/${encodeURIComponent(o.name)}">${o.name}</a></h2>` : html`<h1>${o.name}</h1>`}<p class="mute" style="margin:4px 0">${[sportOf(sport)?.name, a.position?.displayName && nl(a.position.displayName), a.nickname && `"${a.nickname}"`].filter(Boolean).join(' · ')}</p></div></div>
  <div class="grid">
    ${card('Persoonlijk', facts([['Geboren', birth(a.displayDOB) || (sdb?.dateBorn ? date(sdb.dateBorn, 'full') : null)], ['Leeftijd', a.age ? `${a.age} jaar` : null], ['Geboorteplaats', a.displayBirthPlace], ['Nationaliteit', nl(a.citizenship || a.flag?.alt || sdb?.strNationality)], ['Lengte', metric.height(a.displayHeight)], ['Gewicht', metric.weight(a.displayWeight)], ['Bereik', a.displayReach ? metric.inch(a.displayReach) : null], ['Club', T ? html`<a href="#/club/${sport}/${T.defaultLeague?.slug || league}/${T.id}/${encodeURIComponent(T.displayName)}">${T.displayName}</a>` : sdb?.strTeam], ['Rugnummer', a.jersey], ['Speelt', { Right: 'Rechtshandig', Left: 'Linkshandig' }[a.hand?.displayValue]], ['Gewichtsklasse', a.weightClass?.text], ['Stijl', a.displayFightingStyle], ['Prof sinds', a.debutYear], ['Draft', a.displayDraft]]))}
    ${rk || row || sum.length ? card('Prestaties', facts([['Wereldranglijst', rk ? `nr. ${rk.rank}` : null], ['Punten', rk ? Number(rk.points).toLocaleString('nl-NL') : row?.pts], ['Vorige week', rk?.previous ? `nr. ${rk.previous}` : null], ['Positie kampioenschap', row ? `${row.rank}e` : null], ...sum.map((s) => [nl(s.name, s.displayName), `${s.displayValue}${s.rank ? ` (nr. ${s.rank})` : ''}`])])) : ''}
    ${statTable(ov)}${gameLog(ov, sport, league)}${sport === 'mma' ? card('Eerdere gevechten', fights(d)) : ''}${about(w, sdb)}
    ${card('Nieuws', news(ov?.news), 'wide')}
  </div></div>`;
}

/** Profiel op naam, voor sporten buiten de hoofdbron. */
export async function profile(el, { name }, alive) {
  el.innerHTML = skeleton(2);
  const [t, p, w] = await Promise.all([soft(api.sdbTeam(name)), soft(api.sdbPlayer(name)), wiki(name)]);
  if (!alive()) return;
  const team = (t?.teams || []).find((x) => sameName(name, x.strTeam)), pl = (p?.player || []).find((x) => sameName(name, x.strPlayer)), x = team || pl;
  if (!x && !w) { el.innerHTML = t || p ? note(`Geen informatie gevonden over ${name}.`) : failure('Het profiel'); return; }
  document.title = `${name} | BetApp`;
  el.innerHTML = html`<div class="stack"><div class="card hero profile">${logo({ name, logo: team?.strBadge || pl?.strCutout || pl?.strThumb || w?.img }, 'big')}<div><h1>${team?.strTeam || pl?.strPlayer || name}</h1><p class="mute">${[x?.strSport, x?.strLeague || x?.strTeam].filter(Boolean).join(' · ')}</p></div></div><div class="grid">${card('Gegevens', facts([['Opgericht', team?.intFormedYear > 0 ? team.intFormedYear : null], ['Stadion', team?.strStadium], ['Plaats', team?.strLocation], ['Geboren', pl?.dateBorn ? date(pl.dateBorn, 'full') : null], ['Nationaliteit', pl?.strNationality], ['Positie', pl?.strPosition], ['Website', ext(team?.strWebsite, 'Officiële site')]]))}${about(w, x)}</div><p><a class="btn" href="#/eigen/${encodeURIComponent(name)}/">Zelf een wedstrijd berekenen</a></p></div>`;
}

export async function search(el, { q }, alive) {
  el.innerHTML = html`<h1>Zoeken</h1><form class="row" role="search" style="flex-wrap:nowrap;margin-top:12px"><label class="sr" for="q">Club of sporter</label><input class="field" id="q" type="search" value="${q || ''}" placeholder="Bijvoorbeeld PSV of Verstappen" autocomplete="off"><button class="btn main">Zoek</button></form><div id="out" style="margin-top:16px"></div>`;
  el.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); const v = el.querySelector('#q').value.trim(); if (v) location.hash = `#/zoek/${encodeURIComponent(v)}`; });
  const out = el.querySelector('#out');
  if (!q) { el.querySelector('#q').focus(); out.innerHTML = html`<p class="mute">Zoek op clubs en sporters uit alle sporten.</p>`; return; }
  out.innerHTML = skeleton(1);
  const [e, t, p] = await Promise.all([soft(api.search(q)), soft(api.sdbTeam(q)), soft(api.sdbPlayer(q))]);
  if (!alive()) return;
  if (!e && !t && !p) { out.innerHTML = failure('De zoekresultaten'); return; }
  const hits = (e?.results || []).filter((r) => ['team', 'player'].includes(r.type)).flatMap((r) => (r.contents || []).map((c) => { const id = /~[ta]:(\d+)/.exec(c.uid || '')?.[1]; const lg = c.defaultLeagueSlug; return id && lg && sportOf(c.sport) ? { href: `#/${r.type === 'team' ? 'club' : 'sporter'}/${c.sport}/${lg}/${id}/${encodeURIComponent(c.displayName)}`, name: c.displayName, logo: c.image?.default, sub: [sportOf(c.sport).name, c.subtitle || c.description].filter(Boolean).join(' · '), person: r.type === 'player' } : null; })).filter(Boolean);
  const known = new Set(Object.values(SDB_SPORT)), names = new Set(hits.map((h) => h.name.toLowerCase()));
  const more = [...(t?.teams || []).map((x) => ({ name: x.strTeam, logo: x.strBadge, sport: x.strSport, sub: [x.strSport, x.strLeague] })), ...(p?.player || []).map((x) => ({ name: x.strPlayer, logo: x.strCutout || x.strThumb, sport: x.strSport, sub: [x.strSport, x.strTeam?.replace(/^_/, '')], person: true }))].filter((x) => x.name && !names.has(x.name.toLowerCase()) && (!known.has(x.sport) || x.sport === 'Darts' || !hits.length)).slice(0, 10).map((x) => ({ ...x, sub: x.sub.filter(Boolean).join(' · '), href: x.sport === 'Darts' ? `#/darter/${slug(x.name)}` : `#/profiel/${encodeURIComponent(x.name)}` }));
  const all = [...hits, ...more];
  out.innerHTML = all.length ? html`<div class="matches">${all.map((h) => html`<a class="match" style="contain-intrinsic-size:auto 60px" href="${h.href}"><div class="side">${logo(h, h.person ? 'photo' : '')}<span class="nm">${h.name}</span></div><div class="small mute">${h.sub}</div></a>`)}</div>` : note(`Niets gevonden voor "${q}". Controleer de spelling of probeer alleen de achternaam.`);
}
