import { api } from './api.js';
import * as P from './parse.js';
import { predictMatch, predictRace } from './data.js';
import { predictLeaderboard, impliedFromDecimal, overLine } from './model.js';
import { leagueOf, sportOf } from './leagues.js';
import { html, date, pct, num, signed, nl } from './util.js';
import { logo, bar, banner, statusText, hasScore, scoreOf, matchHref, fromCompact, factors, matrix, odds, gameRow, formDots, compare, facts, card, skeleton, note, failure, news, standingsTable } from './ui.js';
import { dartsDay } from './darts-data.js';
import { darter, dartsPath } from './view-darts.js';
import { tabBuilder } from './view-bet.js';
import { dossier } from './view-profile.js';
import { bookFor, usable, oddsKey, oddsSport } from './book.js';
import { pickRow, totalRow, source } from './picks.js';

const etDay = (iso, off = 0) => new Date(+new Date(iso) - 5 * 36e5 + off * 864e5).toISOString().slice(0, 10).replaceAll('-', '');

async function load({ sport, league, event, id, when }) {
  const iso = fromCompact(when);
  if (sport === 'darts') { const m = (await dartsDay(iso.slice(0, 10))).find((x) => x.id === id); return m ? { m, sum: null } : null; }
  if (sportOf(sport)?.kind === 'teams') {
    try {
      const sum = await api.summary(sport, league, event);
      const c = sum.header?.competitions?.[0];
      if (c) {
        const m = P.match(c, { id: event, season: sum.header.season, date: c.date }, sport, league);
        m.venue ||= sum.gameInfo?.venue?.fullName; m.city ||= sum.gameInfo?.venue?.address?.city;
        // de quotering in de kop mist soms het gelijkspel, die in pickcenter niet
        m.market = (sum.pickcenter || []).map((x) => P.market(x, sport)).find(Boolean) || m.market;
        // de samenvatting mist soms de klok; het speelschema heeft die wel
        if (m.state === 'in') { const x = (await api.scoreboard(sport, league, etDay(iso)).catch(() => null)); const l = P.matches(x, sport, league).find((y) => y.id === m.id); if (l) Object.assign(m, { clock: l.clock, clockSec: l.clockSec, period: l.period, home: { ...m.home, score: l.home.score }, away: { ...m.away, score: l.away.score } }); }
        return { m, sum };
      }
    } catch (e) { if (sport !== 'rugby') console.warn('Samenvatting ontbreekt', e.message); }
  }
  let ok = 0;
  for (const off of [0, -1, 1]) {
    const sb = await api.scoreboard(sport, league, etDay(iso, off)).catch(() => null); if (!sb) continue; ok++;
    const all = P.matches(sb, sport, league), m = all.find((x) => x.id === id);
    if (m) return { m, sum: null, siblings: all };
  }
  if (!ok) throw new Error('bron onbereikbaar');
  return null;
}

export async function match(el, params, alive) {
  el.innerHTML = skeleton(3);
  let data; try { data = await load(params); } catch { if (alive()) el.innerHTML = failure('De wedstrijd'); return; }
  if (!alive()) return;
  if (!data) { el.innerHTML = note('Deze wedstrijd is niet gevonden. Mogelijk is hij verplaatst.'); return; }
  const { m, sum, siblings } = data;
  document.title = `${m.home.short} - ${m.away.short} | BetApp`;
  const lg = leagueOf(m.sport, m.league);
  const mid = html`${m.sport === 'cricket' && hasScore(m) ? html`<span style="font-size:1.3rem">${m.home.text || '–'}<br>${m.away.text || '–'}</span>` : hasScore(m) && m.sport !== 'tennis' && m.sport !== 'mma' ? `${m.home.score ?? 0}-${m.away.score ?? 0}` : m.state === 'pre' ? date(m.date, 'time') : m.sport === 'tennis' && m.completed && m.home.sets.length ? setsWon(m) : '–'}<small class="${m.state === 'in' ? 'live' : ''}">${m.state === 'pre' ? date(m.date) : statusText(m)}</small>${m.sport === 'tennis' && hasScore(m) ? html`<small class="num">${scoreOf(m, m.home)}<br>${scoreOf(m, m.away)}</small>` : ''}${m.completed && (m.sport === 'mma' || m.sport === 'tennis') ? html`<small>Winnaar: ${m.home.winner ? m.home.name : m.away.winner ? m.away.name : 'geen'}</small>` : ''}`;
  const top = html`<span>${[m.sport === 'tennis' || m.sport === 'mma' || m.sport === 'darts' ? m.title : lg?.name, m.round && nl(m.round)].filter(Boolean).join(' · ')}</span><span>${date(m.date)} · ${date(m.date, 'time')}</span>`;
  el.innerHTML = html`<article><div class="card hero">${banner(m, mid, top)}<div id="pred" class="pad"><p class="mute">Voorspelling berekenen…</p></div></div>
    <div class="tabs" role="tablist"></div><div id="tab" role="tabpanel"></div></article>`;
  const box = el.querySelector('#pred');
  let r = {}, book = null;
  await Promise.all([predictMatch(m).then((x) => { r = x; }, (e) => { console.warn(e); r = { failed: true }; }), bookFor(m).then((x) => { book = x; }, () => {})]);
  if (!alive()) return;
  book = usable(book, r.pred);
  const p = r.pred, shown = p && m.state === 'post' ? { ...p, ...p.pre } : p;
  box.innerHTML = shown ? verdict(m, shown, p) : note(r.failed ? 'De gegevens voor de voorspelling konden niet worden opgehaald.' : m.sport === 'cricket' ? 'Voor cricket levert de bron geen ploegcijfers waarmee het model kan rekenen. Hieronder staat wat er wel bekend is.' : 'Er zijn te weinig vergelijkbare uitslagen om eerlijk te kunnen voorspellen. Hieronder staat wat er wel bekend is.');

  const tabs = [['Voorspelling', () => tabPrediction(m, shown, r, book)], ...(m.state === 'pre' && p ? [['Bet builder', (t) => tabBuilder(t, m, r, sum, alive, book)]] : []), ...(m.kind === 'teams' ? [['Vorm en onderling', () => tabForm(m, r, sum)]] : [['Eerdere partijen', (t) => tabPath(t, m, siblings, r)]]),
    ...(sum ? [['Cijfers', () => tabStats(m, sum)], ['Spelers', () => tabPlayers(m, sum)]] : []), ...[m.home, m.away].map((s) => [s.short, (t) => (m.sport === 'darts' ? darter(t, { id: s.id, name: s.name, sub: true }, alive) : dossier(t, m, s, alive))]), ...(sum ? [['Stand en nieuws', (t) => tabTable(t, m, sum, alive)]] : [])];
  const bar_ = el.querySelector('.tabs'), panel = el.querySelector('#tab');
  bar_.innerHTML = tabs.map(([n], i) => html`<button role="tab" id="t${i}" aria-controls="tab" data-i="${i}">${n}</button>`).join('');
  const show = (i) => {
    bar_.querySelectorAll('button').forEach((b, j) => { b.setAttribute('aria-selected', j === i); b.tabIndex = j === i ? 0 : -1; });
    panel.setAttribute('aria-labelledby', `t${i}`);
    const t = document.createElement('div'); panel.replaceChildren(t); // verse container: trage antwoorden van een vorig tabblad landen nergens
    const out = tabs[i][1](t); if (out && !(out instanceof Promise)) t.innerHTML = out;
  };
  if (m.state === 'pre' && p) {
    const wrap = document.createElement('div'); wrap.className = 'buy'; box.append(wrap);
    const buy = (t = '') => { wrap.innerHTML = html`<div class="row between"><h3>Winnaar</h3><span class="src ${book ? 'real' : ''}">${source(book)}${book?.at ? `, ${date(book.at, 'time')}` : ''}</span></div>${pickRow(m, p, book, true)}${book?.total ? html`<h3>Totaal ${p.unit || ''}</h3>${totalRow(m, p, book, overLine(p, book.total.line))}` : ''}
      <div class="row" style="margin-top:14px"><button class="btn main" data-build>Maak een bet builder</button>${oddsSport(m.sport, m.league) ? (oddsKey() ? html`<button class="btn" data-fresh>Quotering verversen</button>` : html`<a class="btn" href="#/unibet">Unibet koppelen</a>`) : ''}</div>${t ? html`<p class="small" role="status">${t}</p>` : ''}`.toString(); };
    buy();
    wrap.addEventListener('click', async (e) => {
      if (e.target.closest('[data-build]')) { show(1); bar_.scrollIntoView({ block: 'start' }); return; }
      const b = e.target.closest('[data-fresh]'); if (!b) return; b.disabled = true; b.textContent = 'Ophalen…';
      try { book = usable(await bookFor(m, { fresh: true }), p); if (alive()) { buy(book?.src === 'Unibet' ? 'Bijgewerkt.' : 'Unibet heeft voor deze wedstrijd geen quotering doorgegeven.'); if (bar_.querySelector('[aria-selected=true]')?.dataset.i === '0') show(0); } } catch (x) { if (alive()) buy(x.code === 'OUT_OF_USAGE_CREDITS' ? 'Je tegoed bij The Odds API is op voor deze maand.' : 'Verversen lukt nu niet. Probeer het later opnieuw.'); }
    });
  }
  bar_.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) show(+b.dataset.i); });
  bar_.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const i = (+document.activeElement.dataset.i + d + tabs.length) % tabs.length; show(i); bar_.children[i].focus(); });
  show(0);
}

function verdict(m, p, full) {
  const cells = [[m.home.short, p.home, 'h'], ...(p.draw ? [['Gelijk', p.draw, 'd']] : []), [m.away.short, p.away, 'a']];
  const top = p.draw > p.home && p.draw > p.away ? null : p.home >= p.away ? m.home : m.away, q = Math.max(p.home, p.away);
  const lead = !top ? 'Een gelijkspel is de waarschijnlijkste afloop' : q > 0.75 ? `${top.name} is duidelijk favoriet` : q > 0.55 || (p.draw && q > 0.5) ? `${top.name} is favoriet` : `${top.name} heeft een kleine voorsprong, het kan alle kanten op`;
  let s = `${lead}.`;
  if (p.grid) { const b = p.grid.reduce((x, y) => (y.p > x.p ? y : x)); s += ` Meest voorkomende losse uitslag: ${b.h}-${b.a} (${pct(b.p)}).`; } else if (p.sets) s += p.home > 0.8 || p.away > 0.8 ? ' Een overwinning in drie of vier sets ligt voor de hand.' : ' Reken op een lange wedstrijd.'; else if (p.kind === 'normal') s += ` Verwachte uitslag: ongeveer ${Math.round(p.score[0])}-${Math.round(p.score[1])}.`;
  let look = '';
  if (m.completed && (m.home.score !== null || m.home.winner || m.away.winner)) {
    const res = m.home.score !== null && m.home.score !== undefined && (m.kind === 'teams' || m.sport === 'darts') ? Math.sign(m.home.score - m.away.score) : m.home.winner ? 1 : m.away.winner ? -1 : 0;
    const best = Math.max(p.home, p.draw, p.away), mine = p.home === best ? 1 : p.away === best ? -1 : 0;
    look = html`<p class="small"><b>Achteraf: ${res === mine ? 'het model had het goed' : 'het model zat ernaast'}.</b> <span class="mute">${m.kind === 'teams' || m.sport === 'darts' ? 'De voorspelling gebruikt alleen uitslagen van vóór deze wedstrijd.' : `Berekend met ${m.sport === 'tennis' ? 'de ranglijst' : 'de cijfers'} van nu, dus niet precies de kans van toen.`}</span></p>`;
  }
  return html`<div class="odds3">${cells.map(([n, v, k]) => html`<div><b>${pct(v)}</b><span><span class="key ${k}"></span>${n}</span></div>`)}</div>${bar(p, 'big')}<p class="verdict">${s}</p>${look}
  <p class="small mute">${m.state === 'in' && full.pre ? `Live bijgewerkt met de stand. Vooraf: ${pct(full.pre.home)}${full.pre.draw ? ` · ${pct(full.pre.draw)}` : ''} · ${pct(full.pre.away)}. ` : m.state === 'in' ? 'Berekend zonder de actuele stand. ' : ''}${{ hoog: 'Gebaseerd op ruim voldoende gegevens', gemiddeld: 'Gebaseerd op een beperkte hoeveelheid gegevens', laag: 'Let op: weinig of slecht vergelijkbare gegevens, dus een ruwe schatting' }[full.confidence]}.</p>`;
}

function tabPrediction(m, p, r, book) {
  if (!p) return book ? html`<div class="grid">${marketCard(m, null, book)}${infoCard(m)}</div>` : html`<div class="grid">${infoCard(m)}</div>`;
  const live = m.state === 'in';
  const extra = p.grid ? card('Doelpunten', facts([[`Verwacht ${m.home.short}`, num(p.score[0])], [`Verwacht ${m.away.short}`, num(p.score[1])], [`Meer dan ${num(p.line)} ${p.unit}`, pct(p.over)], [`Minder dan ${num(p.line)} ${p.unit}`, pct(1 - p.over)], ...(m.sport === 'soccer' ? [['Beide ploegen scoren', pct(p.both)], [`${m.home.short} of gelijk`, pct(p.home + p.draw)], [`${m.away.short} of gelijk`, pct(p.away + p.draw)]] : [])]))
    : p.kind === 'normal' && !p.sets ? card('Verwachte score', facts([[m.home.short, num(p.score[0])], [m.away.short, num(p.score[1])], ['Totaal', num(p.total)], ['Verschil', `${num(Math.abs(p.margin))} voor ${p.margin >= 0 ? m.home.short : m.away.short}`], ['Verschil ligt meestal tussen', `${signed(p.margin - p.sigma)} en ${signed(p.margin + p.sigma)}`], ...(m.market?.total && !live ? [[`Meer dan ${num(m.market.total)} ${p.unit}`, pct(overLine(p, m.market.total))]] : [])])) : '';
  const el_ = (x) => (x ? `${Math.round(x.elo)} punten, ${pct(x.w / x.n)} van ${x.n} partijen gewonnen` : 'onbekend');
  const basis = p.basis === 'elo' ? card('Waarop is dit gebaseerd', html`${facts([[m.home.name, el_(r.homePlayer)], [m.away.name, el_(r.awayPlayer)], ['Onderling', r.meetings.length ? `${r.meetings.filter((g) => g.gf > g.ga).length}-${r.meetings.filter((g) => g.gf < g.ga).length}` : 'nog niet tegen elkaar']])}<p class="small mute">Elke speler heeft een beoordeling die stijgt bij winst en daalt bij verlies. Winnen van een sterke tegenstander levert meer op. Gemiddelden en uitgooipercentages heeft de bron niet.</p>`) : p.basis === 'ranking' ? card('Waarop is dit gebaseerd', html`${facts([[m.home.name, r.homeRank ? `nr. ${r.homeRank.rank}, ${Number(r.homeRank.points).toLocaleString('nl-NL')} punten` : 'buiten de top 150'], [m.away.name, r.awayRank ? `nr. ${r.awayRank.rank}, ${Number(r.awayRank.points).toLocaleString('nl-NL')} punten` : 'buiten de top 150']])}<p class="small mute">Het model kijkt alleen naar de actuele wereldranglijst. Ondergrond, fitheid en onderlinge duels tellen niet mee.</p>`)
    : p.basis === 'record' ? card('Waarop is dit gebaseerd', html`${facts([[m.home.name, m.home.record], [m.away.name, m.away.record]])}<p class="small mute">Winst, verlies en gelijk uit de hele loopbaan. Het niveau van eerdere tegenstanders zit er niet in, dus lees dit als een ruwe schatting.</p>`) : '';
  return html`<div class="grid">${p.factors ? card('Waarom deze voorspelling', factors(m, p)) : ''}${basis}${p.grid ? card('Kans per uitslag', matrix(m, p)) : ''}${extra}${marketCard(m, p, book)}${infoCard(m)}</div>`;
}

function marketCard(m, p, k) {
  const keys = [['home', m.home.short], ...(k?.draw || p?.draw ? [['draw', 'Gelijk']] : []), ['away', m.away.short]];
  if (!k && !p) return '';
  const imp = k && impliedFromDecimal(keys.map(([x]) => k[x] || 0)), move = (x) => { const o = k.open?.[x]; return o && Math.abs(o / k[x] - 1) > 0.01 ? html`<span class="${k[x] < o ? 'down' : 'up'}">${num(o, 2)} ${k[x] < o ? '▼' : '▲'}</span>` : o ? num(o, 2) : '–'; };
  return card(k ? `Model naast ${k.src}` : 'Eerlijke quotering', html`<div class="scroll"><table><thead><tr><th class="l">Uitkomst</th>${p ? html`<th>Model</th><th>Eerlijk</th>` : ''}${k ? html`<th>${k.src}</th><th>Kans ${k.src}</th>${k.open ? html`<th>Opening</th>` : ''}` : ''}</tr></thead><tbody>${keys.map(([x, n], i) => html`<tr><td class="l">${n}</td>${p ? html`<td>${pct(p[x])}</td><td>${odds(p[x])}</td>` : ''}${k ? html`<td><b>${k[x] ? num(k[x], 2) : '–'}</b></td><td>${pct(imp[i])}</td>${k.open ? html`<td>${move(x)}</td>` : ''}` : ''}</tr>`)}</tbody></table></div><p class="small mute">${p ? 'Eerlijk is de quotering zonder winstmarge. ' : ''}${k ? 'De kans is berekend zonder de winstmarge van de bookmaker. Wijkt het model sterk af, dan weet de markt meestal iets wat het model mist, zoals blessures of een reservestelftal.' : 'Voor deze wedstrijd is geen echte quotering beschikbaar.'}${k?.open ? ' Opening is de eerste quotering: ▼ betekent dat de uitkomst sindsdien waarschijnlijker is geworden.' : ''}</p>`);
}
const infoCard = (m) => card('Wedstrijd', facts([['Datum', date(m.date, 'long')], ['Aanvang', date(m.date, 'time')], ['Competitie', leagueOf(m.sport, m.league)?.name || m.title], ['Ronde', m.round && nl(m.round)], ['Locatie', [m.venue, m.city].filter(Boolean).join(', ')], ['Neutraal terrein', m.neutral && m.kind === 'teams' ? 'Ja' : null]]));

const avg = (gs, k) => gs.reduce((s, g) => s + g[k], 0) / gs.length;
function tabForm(m, r, sum) {
  const cut = (gs) => (gs || []).filter((g) => new Date(g.date) < new Date(m.date) - 36e5);
  const h = cut(r.homeGames), a = cut(r.awayGames);
  const rest = (gs) => (gs[0] ? Math.max(0, Math.round((new Date(m.date) - new Date(gs[0].date)) / 864e5)) : null);
  const l10 = [h.slice(0, 10), a.slice(0, 10)], H = h.filter((g) => g.venue === 'home').slice(0, 10), A = a.filter((g) => g.venue === 'away').slice(0, 10);
  const win = (gs) => gs.filter((g) => g.gf > g.ga).length / gs.length;
  const h2h = (sum?.seasonseries || []).filter((s) => /head|season|total/.test(s.type || '')).sort((x) => (x.type === 'head-to-head' ? -1 : 1))[0];
  const played = (h2h?.events || []).filter((e) => e.statusType?.completed && String(e.id) !== m.id);
  const meet = played.length ? played.map((e) => { const c = e.competitors, x = c.find((y) => y.homeAway === 'home') || c[0], y = c.find((z) => z !== x); return { id: e.id, date: e.date, x, y }; })
    : h.filter((g) => g.opp === m.away.id).map((g) => ({ id: g.id, date: g.date, own: g }));
  return html`<div class="grid">
    ${l10[0].length && l10[1].length ? card('Laatste 10 wedstrijden', html`${compare([['Gewonnen', win(l10[0]), win(l10[1]), pct(win(l10[0])), pct(win(l10[1]))], ['Gemiddeld gescoord', avg(l10[0], 'gf'), avg(l10[1], 'gf'), num(avg(l10[0], 'gf')), num(avg(l10[1], 'gf'))], ['Gemiddeld tegen', avg(l10[0], 'ga'), avg(l10[1], 'ga'), num(avg(l10[0], 'ga')), num(avg(l10[1], 'ga'))], ...(H.length > 2 && A.length > 2 ? [[`Winst ${m.home.short} thuis, ${m.away.short} uit`, win(H), win(A), pct(win(H)), pct(win(A))]] : []), ['Dagen sinds vorige duel', rest(h), rest(a)]])}`, 'wide') : ''}
    ${[[m.home, h], [m.away, a]].map(([s, gs]) => card(s.name, gs.length ? html`${formDots(gs)}<ul class="list" style="margin-top:12px">${gs.slice(0, 8).map((g) => gameRow(g, m.sport, m.league))}</ul>` : html`<p class="mute">Geen eerdere uitslagen gevonden.</p>`))}
    ${card('Onderlinge duels', meet.length ? html`<ul class="list">${meet.slice(0, 8).map((e) => html`<li class="between row"><span class="small mute">${date(e.date, 'full')}</span><span>${e.own ? (e.own.venue === 'away' ? html`${m.away.short} <b class="num">${e.own.ga}-${e.own.gf}</b> ${m.home.short}` : html`${m.home.short} <b class="num">${e.own.gf}-${e.own.ga}</b> ${m.away.short}`) : html`${e.x.team?.displayName} <b class="num">${e.x.score}-${e.y.score}</b> ${e.y.team?.displayName}`}</span></li>`)}</ul>` : html`<p class="mute">Geen recente onderlinge duels gevonden.</p>`, 'wide')}</div>`;
}

const setsWon = (m) => { const w = (a, b) => a.sets.filter((x, i) => x.v > (b.sets[i]?.v ?? 0)).length; return `${w(m.home, m.away)}-${w(m.away, m.home)}`; };
const sideOf = (list, id, i) => (list || []).find((x) => String(x.team?.id) === String(id)) || (list || [])[i];
function tabStats(m, sum) {
  const bx = sum.boxscore?.teams || [], h = sideOf(bx, m.home.id, 0), a = sideOf(bx, m.away.id, 1);
  const skip = /^(streak|Last|shotPct|passPct|crossPct|longballPct|tacklePct|avgTeamTurnovers|penaltyKick)/;
  const rows = (h?.statistics || []).filter((s) => !skip.test(s.name)).map((s) => { const o = (a?.statistics || []).find((x) => x.name === s.name); const x = parseFloat(s.displayValue), y = parseFloat(o?.displayValue); return o && Number.isFinite(x) && Number.isFinite(y) ? [nl(s.name, s.label), x, y, s.displayValue, o.displayValue] : null; }).filter(Boolean).slice(0, 18);
  const ev = (sum.keyEvents || []).filter((e) => e.scoringPlay || /card/i.test(e.type?.text || ''));
  return html`<div class="grid">${card(m.state === 'pre' ? 'Gemiddelden dit seizoen' : 'Wedstrijdcijfers', rows.length ? compare(rows) : html`<p class="mute">Nog geen cijfers beschikbaar.</p>`)}
  ${ev.length ? card('Verloop', html`<ul class="list">${ev.map((e) => html`<li><b class="num">${e.clock?.displayValue}</b> ${nl(e.type?.text)}<div>${e.participants?.[0]?.athlete?.displayName || ''} <span class="mute">${e.team?.displayName || ''}</span></div></li>`)}</ul>`) : ''}</div>`;
}

function tabPlayers(m, sum) {
  const S = [m.home, m.away], who = (x, extra) => html`<a href="#/sporter/${m.sport}/${m.league}/${x.id}/${encodeURIComponent(x.displayName)}">${x.displayName}</a>${extra ? html` <span class="mute">${extra}</span>` : ''}`;
  const lineup = S.map((s, i) => { const r = sideOf(sum.rosters, s.id, i); const st = (r?.roster || []).filter((x) => x.starter), sub = (r?.roster || []).filter((x) => !x.starter); return st.length ? card(`Opstelling ${s.short}${r.formation ? `, ${r.formation}` : ''}`, html`<ul class="list">${st.map((x) => html`<li><span class="mute num" style="display:inline-block;width:2em">${x.jersey || ''}</span>${who(x.athlete, nl(x.position?.displayName))}</li>`)}</ul>${sub.length ? html`<details><summary>Wisselspelers (${sub.length})</summary><ul class="list">${sub.map((x) => html`<li><span class="mute num" style="display:inline-block;width:2em">${x.jersey || ''}</span>${who(x.athlete, x.subbedIn ? 'ingevallen' : '')}</li>`)}</ul></details>` : ''}`) : ''; });
  const inj = S.map((s, i) => { const l = sideOf(sum.injuries, s.id, i)?.injuries || []; return sum.injuries ? card(`Blessures ${s.short}`, l.length ? html`<ul class="list">${l.map((x) => html`<li>${who(x.athlete, x.athlete.position?.abbreviation)}<div class="small"><b>${nl(x.status)}</b> <span class="mute">${[x.details?.type && nl(x.details.type), x.details?.returnDate && `terug rond ${date(x.details.returnDate, 'short')}`].filter(Boolean).join(', ')}</span></div></li>`)}</ul>` : html`<p class="mute">Geen gemelde blessures.</p>`) : ''; });
  const lead = S.map((s, i) => { const l = (sideOf(sum.leaders, s.id, i)?.leaders || []).filter((x) => x.leaders?.length); return l.length ? card(`Uitblinkers ${s.short}`, html`<ul class="list">${l.map((x) => html`<li><div class="small mute">${nl(x.name, x.displayName)}</div>${x.leaders.slice(0, 2).map((y) => html`<div class="row between"><span>${who(y.athlete)}</span><b class="num">${y.mainStat?.value ?? y.displayValue}</b></div>`)}</li>`)}</ul>`) : ''; });
  const none = ![...lineup, ...inj, ...lead].some(Boolean);
  return none ? note('Nog geen spelersinformatie. Opstellingen verschijnen meestal een uur voor de aftrap.') : html`<div class="grid">${lineup}${inj}${lead}</div>${sum.injuries ? '' : html`<p class="small mute">De bron meldt voor deze competitie geen blessures.</p>`}`;
}

async function tabTable(el, m, sum, alive) {
  el.innerHTML = skeleton(1);
  const art = news(sum.news?.articles);
  let st = null; try { st = P.standings(await api.standings(m.sport, m.league, m.season)); } catch { /* geen stand */ }
  if (!alive()) return;
  const gs = (st?.groups || []).filter((g) => g.rows.some((r) => r.id === m.home.id || r.id === m.away.id));
  el.innerHTML = html`<div class="grid">${gs.map((g) => card(gs.length > 1 ? g.name : leagueOf(m.sport, m.league)?.name || g.name, standingsTable(g, m.sport, m.league, [m.home.id, m.away.id]), 'wide'))}${card('Nieuws', art || html`<p class="mute">Geen nieuws gevonden.</p>`, 'wide')}</div>`;
}

async function tabPath(el, m, siblings, r) {
  if (m.sport === 'darts') { el.innerHTML = dartsPath(m, r); return; }
  if (m.sport === 'tennis') {
    const path = (s) => (siblings || []).filter((x) => x.eventId === m.eventId && x.id !== m.id && x.completed && (x.home.id === s.id || x.away.id === s.id) && new Date(x.date) < new Date(m.date)).sort((a, b) => new Date(b.date) - new Date(a.date));
    el.innerHTML = html`<div class="grid">${[m.home, m.away].map((s) => { const l = path(s); return card(`${s.name} in dit toernooi`, l.length ? html`<ul class="list">${l.map((x) => { const me = x.home.id === s.id ? x.home : x.away, op = me === x.home ? x.away : x.home; return html`<li><a href="${matchHref(x)}">${me.winner ? 'Winst op' : 'Verlies van'} ${op.name}</a><div class="small mute num">${nl(x.round || '')} · ${me.sets.map((q, i) => `${q.v}-${op.sets[i]?.v ?? 0}`).join(' ')}</div></li>`; })}</ul>` : html`<p class="mute">Nog geen eerdere partijen in dit toernooi.</p>`); })}</div>`;
    return;
  }
  el.innerHTML = skeleton(2);
  const out = await Promise.all([m.home, m.away].map(async (s) => { const a = await api.athlete(m.sport, m.league, s.id).catch(() => null); return card(s.name, fights(a, m.date) || html`<p class="mute">Geen eerdere partijen gevonden.</p>`); }));
  if (el.isConnected) el.innerHTML = html`<div class="grid">${out}</div>`;
}
export function fights(a, until) {
  const l = Object.values(a?.eventsMap || {}).filter((e) => e.gameResult && (!until || new Date(e.gameDate) < new Date(until))).sort((x, y) => new Date(y.gameDate) - new Date(x.gameDate)).slice(0, 12);
  return l.length ? html`<ul class="list">${l.map((e) => html`<li><b>${{ W: 'Winst op', L: 'Verlies van', D: 'Gelijk tegen' }[e.gameResult] || 'Tegen'}</b> ${e.opponent?.displayName}<div class="small mute">${date(e.gameDate, 'full')} · ${[e.status?.result?.displayName, e.titleFight ? 'titelgevecht' : ''].filter(Boolean).join(' · ') || e.shortName}</div></li>`)}</ul>` : '';
}

/** Race of golftoernooi. */
export async function fieldView(el, { sport, league, id, when }, alive) {
  el.innerHTML = skeleton(2);
  let ev, ok = 0;
  try { for (const q of [when.slice(0, 6), when]) { const sb = await api.scoreboard(sport, league, q).catch(() => null); if (sb) ok++; ev = sb?.events?.find((e) => String(e.id) === id); if (ev) break; } if (!ok) throw new Error(); } catch { if (alive()) el.innerHTML = failure('Het evenement'); return; }
  if (!alive()) return;
  if (!ev) { el.innerHTML = note('Dit evenement is niet gevonden.'); return; }
  const f = P.field(ev, sport, league), golf = sport === 'golf';
  document.title = `${f.name} | BetApp`;
  const head = html`<div class="card hero solid"><div class="between row small mute"><span>${leagueOf(sport, league)?.name}</span><span class="${f.state === 'in' ? 'live' : ''}">${f.state === 'in' ? 'Bezig' : f.state === 'post' ? 'Afgelopen' : 'Gepland'}</span></div><h1 style="margin-top:8px">${f.name}</h1><p class="mute">${[f.venue, f.city, f.country].filter(Boolean).join(', ')}${f.venue || f.city ? ' · ' : ''}${date(f.date, 'short')} t/m ${date(f.end, 'full')}</p></div>`;
  const link = (x) => html`<a class="side" style="text-decoration:none" href="#/sporter/${sport}/${league}/${x.id}/${encodeURIComponent(x.name)}">${logo(x)}<span class="nm">${x.name}</span></a>`;
  let pred = '', note_ = '';
  if (golf) {
    const s = f.sessions[0]; const done = s ? Math.min(4, Math.max(0, ...s.entrants.map((e) => e.rounds.length))) : 0;
    const lb = s && f.state === 'in' ? predictLeaderboard(s.entrants.map((e) => ({ ...e, par: e.toPar === 'E' ? 0 : parseInt(e.toPar, 10) })), 4 - done) : null;
    if (lb) pred = card('Kans op de toernooizege', html`<table><thead><tr><th class="l">Speler</th><th>Stand</th><th>Winst</th><th>Top 3</th></tr></thead><tbody>${lb.slice(0, 12).map((x) => html`<tr><td class="l">${link(x)}</td><td>${x.toPar}</td><td><b>${pct(x.win)}</b></td><td>${pct(x.podium)}</td></tr>`)}</tbody></table><p class="small mute">Gesimuleerd vanaf de huidige stand, met ${4 - done} volle ronden te gaan. Alle spelers tellen als even sterk, dus favorieten met achterstand worden onderschat.</p>`);
    else if (f.state === 'pre') note_ = note('Voor golf kan het model pas rekenen als het toernooi bezig is. Vooraf ontbreken vrij beschikbare cijfers over de vorm van spelers.');
  } else if (f.state !== 'post') {
    const r = await predictRace(f).catch(() => null); if (!alive()) return;
    if (r?.list) pred = card('Voorspelling voor de race', html`<table><thead><tr><th class="l">Coureur</th><th>Punten</th><th>Winst</th><th>Podium</th></tr></thead><tbody>${r.list.slice(0, 15).map((x) => html`<tr><td class="l">${link(x)}</td><td>${x.points}</td><td><b>${pct(x.win)}</b></td><td>${pct(x.podium)}</td></tr>`)}</tbody></table><p class="small mute">Gebaseerd op de punten van seizoen ${r.season}, met 4.000 gesimuleerde races. ${r.season !== f.season ? 'Het nieuwe seizoen heeft nog te weinig races, dus teamwissels en nieuwe auto’s zitten er niet in. ' : ''}Kwalificatie, circuit en weer tellen niet mee.</p>`);
    else note_ = note('Er zijn nog geen seizoenscijfers om mee te rekenen.');
  }
  const NM = { FP1: 'Eerste training', FP2: 'Tweede training', FP3: 'Derde training', Qual: 'Kwalificatie', SS: 'Sprintkwalificatie', SQ: 'Sprintkwalificatie', SR: 'Sprint', Sprint: 'Sprint', Race: 'Race' };
  el.innerHTML = html`<div class="stack">${head}${note_}<div class="grid">${pred}${golf ? '' : card('Programma', facts(f.sessions.map((s) => [NM[s.type] || s.type, `${date(s.date)}, ${date(s.date, 'time')}`])))}
  ${f.sessions.slice().reverse().filter((s) => s.entrants.length && s.state !== 'pre').map((s, i) => { const t = html`<table><thead><tr><th class="l">#</th><th class="l">${golf ? 'Speler' : 'Coureur'}</th>${golf ? html`<th>Ronden</th><th>Stand</th>` : ''}</tr></thead><tbody>${s.entrants.slice(0, 60).map((x) => html`<tr><td class="l">${x.order}</td><td class="l">${link(x)}</td>${golf ? html`<td>${x.rounds.join(' ')}</td><td><b>${x.toPar ?? ''}</b></td>` : ''}</tr>`)}</tbody></table>`; return card(golf ? 'Klassement' : NM[s.type] || s.type, i ? html`<details><summary>Toon uitslag</summary>${t}</details>` : t, golf ? 'wide' : ''); })}</div></div>`;
}
