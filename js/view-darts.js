import { api } from './api.js';
import { player, ranking } from './darts-data.js';
import { html, date, pct, nl, sameName } from './util.js';
import { logo, facts, card, skeleton, failure, note } from './ui.js';
import { wiki, about } from './view-profile.js';

const link = (id, name) => html`<a href="#/darter/${id}">${name}</a>`;
const games = (l) => html`<ul class="list">${l.map((g) => html`<li><div class="row between"><span><b>${g.gf > g.ga ? 'Winst op' : 'Verlies van'}</b> ${g.opp}</span><b class="num">${g.gf}-${g.ga}</b></div><div class="small mute">${date(g.date, 'full')} · ${g.title}</div></li>`)}</ul>`;

export async function dartsTable() {
  const { list, until } = await ranking();
  return card('Sterkste darters volgens het model', html`<p class="small mute">Dit is niet de officiële PDC-ranglijst op prijzengeld, maar een beoordeling op uitslagen. Archief bijgewerkt tot en met ${date(until, 'full')}.</p><div class="scroll"><table><thead><tr><th class="l">#</th><th class="l">Speler</th><th class="opt">Partijen</th><th>Winst</th><th>Punten</th></tr></thead><tbody>${list.slice(0, 100).map((p, i) => html`<tr><td class="l">${i + 1}</td><td class="l">${link(p.id, p.name)}</td><td class="opt">${p.n}</td><td>${pct(p.w / p.n)}</td><td><b>${Math.round(p.elo)}</b></td></tr>`)}</tbody></table></div>`);
}

export function dartsPath(m, r) {
  const last = (p) => (p ? games(p.games.slice(-10).reverse()) : html`<p class="mute">Geen eerdere partijen gevonden.</p>`);
  return html`<div class="grid">${card('Onderlinge duels', r.meetings?.length ? html`<p class="small mute">Gezien vanuit ${m.home.name}.</p>${games(r.meetings.slice(0, 10))}` : html`<p class="mute">Geen onderlinge duels in het archief.</p>`, 'wide')}${card(m.home.name, last(r.homePlayer))}${card(m.away.name, last(r.awayPlayer))}</div>`;
}

export async function darter(el, { id, name, sub }, alive) {
  el.innerHTML = skeleton(2);
  let d; try { d = await player(id); } catch { if (alive()) el.innerHTML = failure('De dartsgegevens'); return; }
  const nm = d.p?.name || name || id.split('-').map((w) => w[0]?.toUpperCase() + w.slice(1)).join(' ');
  const [s, w] = await Promise.all([api.sdbPlayer(nm).catch(() => null), wiki(nm, 'darts')]);
  if (!alive() || !el.isConnected) return;
  const x = (s?.player || []).find((y) => y.strSport === 'Darts' && sameName(nm, y.strPlayer)), p = d.p;
  if (!p && !x && !w) { el.innerHTML = note(`Geen gegevens gevonden over ${nm}.`); return; }
  if (!sub) document.title = `${nm} | BetApp`;
  const l20 = p?.games.slice(-20) || [], wins = (l) => l.filter((g) => g.gf > g.ga).length;
  let run = 0; if (p) { const g = p.games, won = (y) => y.gf > y.ga; while (run < g.length && won(g.at(-1 - run)) === won(g.at(-1))) run++; }
  const opp = {}; for (const g of p?.games || []) { const o = (opp[g.opp] ??= [0, 0]); o[g.gf > g.ga ? 0 : 1]++; }
  const rivals = Object.entries(opp).sort((a, b) => b[1][0] + b[1][1] - a[1][0] - a[1][1]).slice(0, 8);
  el.innerHTML = html`<div class="stack"><div class="card hero profile solid"><span class="crest round">${logo({ name: nm, logo: x?.strCutout || x?.strThumb || w?.img }, 'big photo')}</span><div>${sub ? html`<h2>${link(id, nm)}</h2>` : html`<h1>${nm}</h1>`}<p class="mute" style="margin:4px 0">Darts${x?.strNationality ? ` · ${nl(x.strNationality)}` : ''}</p></div></div><div class="grid">
  ${p ? card('Prestaties', facts([['Plaats volgens het model', d.pos ? `${d.pos} van ${d.of}` : null], ['Beoordeling', `${Math.round(p.elo)} punten`], ['Partijen in archief', p.n], ['Gewonnen', pct(p.w / p.n)], ['Laatste 20 partijen', l20.length ? `${wins(l20)} gewonnen` : null], ['Huidige reeks', run ? `${run}x ${p.games.at(-1).gf > p.games.at(-1).ga ? 'gewonnen' : 'verloren'}` : null], ['Geboren', x?.dateBorn ? date(x.dateBorn, 'full') : null]])) : ''}
  ${rivals.length ? card('Vaakst tegen', facts(rivals.map(([o, [a, b]]) => [o, `${a}-${b}`]))) : ''}
  ${p ? card('Laatste partijen', games(p.games.slice(-12).reverse())) : ''}${about(w, x)}</div></div>`;
}
