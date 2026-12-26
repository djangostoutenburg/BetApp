// Bet builder op de wedstrijdpagina en de pagina "Mijn bon".
import { html, raw, date, pct, num } from './util.js';
import { simulate, simulateDarts, markets, joint, suggest } from './builder.js';
import { rate180, formatOf, formatKey, parseFormat, formatName } from './darts180.js';
import { soccerInput } from './bet-data.js';
import { card, skeleton, note, odds, facts } from './ui.js';
import * as S from './slip.js';
import { infoOf } from './picks.js';
import { prices, oddsKey } from './book.js';

const euro = (x) => `${x < 0 ? '-' : ''}€\u00a0${num(Math.abs(x), 2)}`;
const SLAM = /australian open|roland|french open|wimbledon|us open/i;
const fine = (p) => (p > 0 && p < 0.1 ? `${num(p * 100, 1)}%` : pct(p));

export async function tabBuilder(el, m, r, sum, alive, book = null) {
  const p = r.pred;
  if (!p) { el.innerHTML = note('Voor deze wedstrijd zijn er te weinig gegevens om weddenschappen door te rekenen.'); return; }
  el.innerHTML = html`<p class="mute">Wedstrijd 40.000 keer naspelen…</p>${skeleton(2)}`;
  let extra = {};
  if (m.sport === 'soccer') try { extra = await soccerInput(m, r, sum); } catch (e) { console.warn(e); }
  await new Promise((ok) => setTimeout(ok, 30)); // eerst tekenen, dan rekenen
  if (!alive() || !el.isConnected) return;
  const info = infoOf(m), real = prices(book, p.draw > 0), saved = S.slip().matches.find((x) => x.key === info.key);
  const darts = m.sport === 'darts' ? { own: [rate180(m.home.id, r.homePlayer?.elo), rate180(m.away.id, r.awayPlayer?.elo)] } : null;
  if (darts) { darts.format = parseFormat(saved?.opts?.format || '') || formatOf(m.title, m.round); darts.rates = saved?.opts?.rates || darts.own.map((x) => +x.rate.toFixed(2)); }
  let sim, list, n, all, cats, tips;
  const play = () => {
    sim = darts ? simulateDarts(p, darts) : simulate(p, { ...extra, bestOf: m.sport === 'tennis' ? (m.league === 'atp' && SLAM.test(m.title || '') ? 5 : 3) : 0 });
    list = markets(sim, m.home.short, m.away.short, p.unit); n = sim.n; all = new Map(list.flatMap((x) => x.options).map((o) => [o.id, o]));
    cats = [...new Set(list.map((x) => x.cat))]; tips = suggest(list, n, undefined, darts ? /^x/ : null);
    if (darts) info.opts = { format: formatKey(darts.format), rates: darts.rates };
  };
  play();
  let chosen = S.legsOf(info.key).map((l) => all.get(l.id)).filter(Boolean), cat = cats[0];
  const store = () => S.setMatch(info, chosen.map((o) => ({ id: o.id, label: o.full, p: o.p, ...(real.get(o.id) || {}) })), joint(chosen, n));
  if (chosen.length) { // kansen kunnen sinds de vorige keer zijn bijgewerkt
    const old = S.slip().matches.find((x) => x.key === info.key), q = joint(chosen, n); if (old && Math.abs(old.p - q) > 0.002) store();
  }
  const frame = () => { el.innerHTML = html`<div class="bb">
    ${darts ? dartsForm(m, darts) : ''}
    ${tips.length ? html`<section><h2>Voorbeelden</h2><p class="small mute">Combinaties waarvan de keuzes bij elkaar passen. Geen advies: ook de veiligste gaat vaak mis.</p><div class="tips">${tips.map((t, i) => html`<button class="tipcard" data-tipset="${i}"><span class="row between"><b>${t.p > 0.38 ? 'Voorzichtig' : t.p > 0.17 ? 'Gemiddeld' : 'Gewaagd'}</b><b class="big">${odds(t.p)}</b></span>${t.legs.map((o) => html`<span class="leg">${o.full}</span>`)}<span class="small mute">Kans ${fine(t.p)}. Tik om over te nemen.</span></button>`)}</div></section>` : ''}
    <section><h2>Zelf samenstellen</h2><p class="small mute">Het grote getal is de eerlijke quotering: wat de kans waard is zonder winstmarge. Een bookmaker geeft meestal iets minder.${real.size ? ` Bij de winnaar en het totaal staat ook de echte quotering van ${book.src}.` : ''}${darts ? ' Kansen op 180’s zijn een schatting: er is geen openbare bron om ze per partij te toetsen.' : ''}${m.sport === 'soccer' && !sim.stats ? ' Corners, kaarten en schoten ontbreken, want de bron heeft die hier niet.' : ''}${extra.lineup ? ' De opstelling is bekend: alleen basisspelers staan in de lijst.' : ''}</p>
    <div class="chips" id="cats">${cats.map((c) => html`<button class="chip" data-cat="${c}">${c}</button>`)}</div><div id="mk"></div></section></div><div class="dock" id="dock" aria-live="polite"></div>`; };
  frame();
  const paint = () => {
    const mk = el.querySelector('#mk'), dock = el.querySelector('#dock');
    el.querySelectorAll('[data-cat]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.cat === cat));
    mk.innerHTML = html`<div class="markets">${list.filter((x) => x.cat === cat).map((x) => html`<div class="card mk"><h3>${x.name}</h3>${x.note ? html`<p class="small mute">${x.note}</p>` : ''}<div class="opts ${x.options.length === 3 || x.name === 'Exacte uitslag' ? 'three' : ''}">${x.options.map((o) => {
      const on = chosen.includes(o), rest = chosen.filter((c) => c.group !== o.group), no = !on && rest.length > 0 && joint([...rest, o], n) === 0;
      return html`<button class="opt_ ${on ? 'on' : ''}" data-o="${o.id}" aria-pressed="${on}" ${no ? raw('disabled title="Kan niet samen met je andere keuzes"') : ''}><span>${o.label}</span><b>${odds(o.p)}</b><small>${fine(o.p)}</small>${real.has(o.id) ? html`<em>${book.src} ${num(real.get(o.id).o, 2)}</em>` : ''}</button>`;
    })}</div></div>`)}</div>`.toString();
    const q = joint(chosen, n), prod = chosen.reduce((s, o) => s * o.p, 1);
    dock.hidden = !chosen.length;
    dock.innerHTML = chosen.length ? html`<div class="row between"><div><b>${chosen.length} ${chosen.length === 1 ? 'keuze' : 'keuzes'}</b> <span class="small">kans ${fine(q)}</span></div><b class="big">${odds(q)}</b></div>
      <ul>${chosen.map((o) => html`<li><span>${o.full}</span><button data-del="${o.id}" aria-label="Verwijder ${o.full}">×</button></li>`)}</ul>
      ${chosen.length > 1 && Math.abs(q / prod - 1) > 0.05 ? html`<p class="small">${q > prod ? 'Deze keuzes versterken elkaar' : 'Deze keuzes werken elkaar tegen'}: los vermenigvuldigd zou de kans ${fine(prod)} zijn.</p>` : ''}
      <a class="btn" href="#/bon">Naar mijn bon</a>`.toString() : '';
  };
  const toggle = (o) => { chosen = chosen.includes(o) ? chosen.filter((c) => c !== o) : [...chosen.filter((c) => c.group !== o.group), o]; if (chosen.length > 1 && joint(chosen, n) === 0) chosen = [o]; store(); paint(); };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.cat) { cat = b.dataset.cat; paint(); }
    else if (b.dataset.o) { const id = b.dataset.o; toggle(all.get(id)); el.querySelector(`[data-o="${CSS.escape(id)}"]`)?.focus({ preventScroll: true }); }
    else if ('reset' in b.dataset) { darts.format = formatOf(m.title, m.round); darts.rates = darts.own.map((x) => +x.rate.toFixed(2)); redo(); }
    else if (b.dataset.del) toggle(all.get(b.dataset.del));
    else if (b.dataset.tipset) { chosen = tips[+b.dataset.tipset].legs.slice(); store(); paint(); }
  });
  const redo = () => {
    const y = scrollY, had = chosen; play(); chosen = chosen.map((o) => all.get(o.id)).filter(Boolean); if (chosen.length > 1 && joint(chosen, n) === 0) chosen = [];
    const gone = had.filter((o) => !chosen.some((c) => c.id === o.id));
    if (!cats.includes(cat)) cat = cats[0]; store(); frame(); paint();
    if (gone.length) el.querySelector('.bb > .card').insertAdjacentHTML('beforeend', html`<p class="note" role="status">Van je bon gehaald, want dit past niet meer bij de nieuwe cijfers: ${gone.map((o) => o.full).join(', ')}.</p>`.toString());
    scrollTo(0, y);
  };
  el.addEventListener('change', (e) => {
    const t = e.target; if (!darts || !['fmt', 'r0', 'r1'].includes(t.id)) return;
    if (t.id === 'fmt') darts.format = parseFormat(t.value) || darts.format;
    else { const v = S.parse(t.value); if (v) darts.rates[+t.id[1]] = Math.min(1.5, Math.max(0.02, v)); }
    redo(); el.querySelector(`#${t.id}`)?.focus({ preventScroll: true });
  });
  paint();
}

function dartsForm(m, d) {
  const keys = new Set([3, 4, 5, 6, 7].map((k) => `s${k}-3`).concat('s2-3', [5, 6, 7, 8, 10, 11, 16, 17, 18].map((k) => `l${k}`), [3, 4, 5, 6].map((k) => `s${k}-2`))), cur = formatKey(d.format); keys.add(cur);
  const who = [m.home, m.away];
  return card('180’s en speelwijze', html`<div class="two">${who.map((s, i) => html`<label class="lab">180’s per leg, ${s.short}<input class="field" id="r${i}" inputmode="decimal" autocomplete="off" value="${num(d.rates[i], 2)}"></label>`)}</div>
    <p class="small mute">${who.map((s, i) => html`${s.short}: ${d.own[i].source || 'geen eigen cijfers gevonden, geschat uit eerdere uitslagen'}. `)}</p>
    <label class="lab">Speelwijze<select class="field" id="fmt">${[...keys].map((k) => html`<option value="${k}" ${k === cur ? raw('selected') : ''}>${formatName(parseFormat(k))}</option>`)}</select></label>
    <p class="small mute">Zie je betere cijfers, bijvoorbeeld in de statistieken van Unibet of op tv? Pas ze hier aan, dan rekent alles opnieuw. Een gemiddelde prof gooit ongeveer 0,25 keer 180 per leg.</p><button class="lnk" data-reset>Terug naar de cijfers van de app</button>`);
}

const legList = (ms, edit) => ms.map((m) => html`<div class="bonm"><div class="row between"><a href="${m.href}"><b>${m.title}</b></a><span class="small mute">${date(m.date)} ${date(m.date, 'time')}</span></div><ul>${m.legs.map((l) => html`<li><span>${l.label}</span><span class="num mute">${fine(l.p)}</span>${l.o ? html`<b class="num">${num(l.o, 2)}</b>` : ''}${edit && m.legs.length === 1 ? html`<button data-drop="${m.key}" aria-label="Verwijder ${l.label}">×</button>` : ''}</li>`)}</ul>${edit && m.legs.length > 1 ? html`<div class="row between small mute"><span>Samen ${fine(m.p)}, eerlijk ${odds(m.p)}</span><button class="lnk" data-drop="${m.key}">Wedstrijd verwijderen</button></div>` : ''}</div>`);

export function bon(el) {
  let msg = '';
  const calc = () => {
    const box = el.querySelector('#calc'); if (!box) return;
    const s = S.slip(), p = S.chance(s.matches), o = S.usedOdds(), t = S.total(s.matches), who = S.parse(s.odds) || !t.real ? 'Bookmaker' : t.src.join(' en '), stake = S.parse(s.stake) || 0, v = S.value(p, o, stake);
    box.innerHTML = v ? html`<div class="cmp2"><div><span class="small mute">Model</span><b>${fine(p)}</b><span class="small">eerlijk ${odds(p)}</span></div><div><span class="small mute">${who}</span><b>${fine(v.implied)}</b><span class="small">quotering ${num(o, 2)}</span></div></div>
      ${facts([['Uitbetaling bij winst', euro(v.payout)], ['Winst na aftrek van je inzet', euro(v.payout - stake)], ['Kans dat je je inzet kwijt bent', fine(1 - p)], ['Gemiddeld resultaat volgens het model', html`<b>${euro(v.expected)}</b>`]])}
      <p class="small">${v.edge > 0.15 ? 'Het model schat de kans veel hoger in dan de bookmaker. Meestal weet die dan iets wat het model mist, zoals een blessure of rust voor basisspelers. Kijk dat eerst na.' : v.edge > 0 ? 'Het model schat de kans iets hoger in dan de bookmaker. Zo’n klein verschil valt binnen de foutmarge.' : 'De bookmaker betaalt minder dan de kans volgens het model waard is. Zo gaat het bij de meeste weddenschappen.'}</p>`.toString()
      : html`<p class="mute small">Vul de quotering in die Unibet voor deze combinatie toont. Dan zie je of die past bij de kans.</p>`.toString();
    const b = el.querySelector('[data-save]'); if (b) b.disabled = !v || !stake;
  };
  const paint = () => {
    const s = S.slip(), p = S.chance(s.matches), tot = S.total(s.matches), hist = S.bets(), t = S.totals(hist), k = S.count();
    el.innerHTML = html`<div class="mast"><h1>Mijn bon</h1><p class="mute">Bouw een combinatie, vergelijk hem met de bookmaker en houd bij hoe het afloopt.</p></div>${msg ? note(msg) : ''}
    <div class="grid">${s.matches.length ? card(`${k} ${k === 1 ? 'keuze' : 'keuzes'}`, html`${legList(s.matches, true)}
      <div class="total"><div><span class="small">Kans dat alles uitkomt</span><b>${fine(p)}</b></div><div><span class="small">${tot.real ? `Quotering ${tot.src.join(' en ')}` : 'Eerlijke quotering'}</span><b>${tot.real ? num(tot.o, 2) : odds(p)}</b></div></div>
      ${tot.real && tot.src.length > 1 ? html`<p class="small mute">De quoteringen komen van verschillende bookmakers. Bij één bookmaker krijg je dus een ander totaal.</p>` : ''}
      ${s.matches.length > 1 ? html`<p class="small mute">Je combineert ${s.matches.length} wedstrijden. Unibet staat niet elke combinatie van bet builders toe.</p>` : ''}
      <div class="row" style="margin-top:12px"><a class="btn" href="#/">Wedstrijd toevoegen</a><button class="btn" data-clear>Bon leegmaken</button></div>`)
      : card('Je bon is leeg', html`<p>Kies een wedstrijd en open het tabblad <b>Bet builder</b>. Tik daar op de uitkomsten die je wilt combineren.</p><a class="btn main" href="#/">Kies een wedstrijd</a>`)}
    ${s.matches.length ? card('Inzet en uitbetaling', html`<div class="two"><label class="lab">Quotering<input class="field" id="odds" inputmode="decimal" autocomplete="off" placeholder="${tot.real ? num(tot.o, 2) : 'bijv. 4,50'}" value="${s.odds}"></label><label class="lab">Inzet in euro<input class="field" id="stake" inputmode="decimal" autocomplete="off" value="${s.stake}"></label></div><p class="small mute">${tot.real ? `Ingevuld met de quotering van ${tot.src.join(' en ')}. Zie je bij Unibet een andere? Vul die dan in.` : 'Vul in wat Unibet voor deze combinatie toont.'}</p><div id="calc" aria-live="polite"></div><button class="btn main" data-save>Bewaar in mijn overzicht</button><p class="small mute">De app plaatst geen weddenschap. Dat doe je zelf bij Unibet, vanaf 18 jaar.</p>`) : ''}
    ${hist.length ? card('Mijn overzicht', html`${t.done ? facts([['Afgerond', `${t.done}, waarvan ${t.won} gewonnen`], ['Verwacht volgens het model', `${num(t.expected)} gewonnen`], ['Ingezet', euro(t.staked)], ['Terugbetaald', euro(t.back)], ['Resultaat', html`<b>${euro(t.result)}</b>`]]) : html`<p class="small mute">Geef na afloop aan of je bet gewonnen of verloren is.</p>`}`) : ''}
    ${hist.map((b) => html`<section class="card bet ${b.status}"><div class="row between"><b>${{ open: 'Open', won: 'Gewonnen', lost: 'Verloren' }[b.status]}</b><span class="num">${euro(b.stake)} op ${num(b.odds, 2)}</span></div>${legList(b.matches)}<p class="small mute">Kans vooraf ${fine(b.p)}. ${b.status === 'won' ? `Uitbetaald ${euro(b.stake * b.odds)}.` : b.status === 'open' ? `Bij winst ${euro(b.stake * b.odds)}.` : ''}</p><div class="row">${b.status === 'open' ? html`<button class="btn" data-st="won" data-id="${b.id}">Gewonnen</button><button class="btn" data-st="lost" data-id="${b.id}">Verloren</button>` : html`<button class="btn" data-st="open" data-id="${b.id}">Weer open zetten</button>`}<button class="lnk" data-rm="${b.id}">Verwijderen</button></div></section>`)}
    ${card('Quoteringen van Unibet', html`<p>${oddsKey() ? 'Unibet is gekoppeld met jouw sleutel.' : 'Zet met een gratis sleutel de echte quoteringen van Unibet in de app.'}</p><a class="btn" href="#/unibet">${oddsKey() ? 'Koppeling bekijken' : 'Unibet koppelen'}</a>`)}
    ${card('Zelf een kans berekenen', html`<p>Staat je wedstrijd er niet bij? Schat zelf hoe sterk beide kanten zijn.</p><a class="btn" href="#/eigen">Naar de rekenhulp</a>`)}</div>`.toString();
    calc();
  };
  el.addEventListener('input', (e) => { const s = S.slip(); if (e.target.id === 'odds') S.saveSlip({ ...s, odds: e.target.value }); if (e.target.id === 'stake') S.saveSlip({ ...s, stake: e.target.value }); calc(); });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset; msg = '';
    if (d.drop) S.setMatch({ key: d.drop }, [], 0); else if ('clear' in d) S.clearSlip(); else if ('save' in d) { if (S.saveBet()) msg = 'Bewaard. Je vindt de bet onderaan deze pagina.'; } else if (d.st) S.setStatus(+d.id, d.st); else if (d.rm) S.removeBet(+d.rm); else return;
    paint();
  });
  paint();
}
