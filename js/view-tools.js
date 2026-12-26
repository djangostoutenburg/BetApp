import { html, pct } from './util.js';
import { predictManual } from './model.js';
import { bar, odds } from './ui.js';

export function own(el, { a, b }) {
  const sl = (id, label, v, min, max, cls = '') => html`<label class="lab" style="margin-top:14px"><span class="row between"><span>${label}</span><output class="num" id="${id}o">${v}</output></span><input class="${cls}" type="range" id="${id}" min="${min}" max="${max}" value="${v}"></label>`;
  el.innerHTML = html`<h1>Zelf berekenen</h1><p class="mute">Voor elke sport, ook darts, volleybal of je eigen amateurclub. Schat beide kanten in en zie meteen de kansen.</p>
  <div class="grid"><section class="card"><label class="lab">Kant 1<input class="field" id="na" value="${a || ''}" placeholder="Naam" maxlength="60"></label>${sl('sa', 'Sterkte', 60, 0, 100)}<label class="lab" style="margin-top:20px">Kant 2<input class="field" id="nb" value="${b || ''}" placeholder="Naam" maxlength="60"></label>${sl('sb', 'Sterkte', 50, 0, 100, 'away')}${sl('he', 'Thuisvoordeel voor kant 1', 0, 0, 20)}<label class="row" style="margin-top:16px;min-height:42px"><input type="checkbox" id="dr" style="width:20px;height:20px"> Gelijkspel is mogelijk</label></section>
  <section class="card" aria-live="polite" id="res"></section></div>`;
  const $ = (id) => el.querySelector(`#${id}`);
  const calc = () => {
    for (const k of ['sa', 'sb', 'he']) $(`${k}o`).textContent = $(k).value;
    const p = predictManual(+$('sa').value, +$('sb').value, { homeEdge: +$('he').value, draw: $('dr').checked ? 0.27 : 0 });
    const A = $('na').value || 'Kant 1', B = $('nb').value || 'Kant 2';
    $('res').innerHTML = html`<h2>Kansen</h2><div class="odds3">${[[A, p.home, 'h'], ...(p.draw ? [['Gelijk', p.draw, 'd']] : []), [B, p.away, 'a']].map(([n, v, k]) => html`<div><b>${pct(v)}</b><span style="overflow-wrap:anywhere"><span class="key ${k}"></span>${n}</span><div class="small mute">quotering ${odds(v)}</div></div>`)}</div>${bar(p, 'big')}<p class="small mute" style="margin-top:16px">Tien punten verschil betekent ongeveer 64% tegen 36%, twintig punten 76% tegen 24%. De uitkomst is precies zo goed als je eigen inschatting.</p>`;
  };
  el.addEventListener('input', calc); calc();
}

export function explain(el) {
  const rows = [['Voetbal (5 topcompetities)', '3.555', '53%', '44%'], ['Basketbal, NBA', '1.372', '67%', '54%'], ['Basketbal, WNBA', '197', '71%', '58%'], ['American football, NFL', '658', '66%', '54%'], ['Aussie rules, AFL', '141', '67%', '57%'], ['Rugby, Premiership', '174', '74%', '67%'], ['Rugby, Top 14', '352', '78%', '75%'], ['Tennis (ATP en WTA)', '1.273', '64%', '50%'], ['Honkbal, MLB', '1.676', '56%', '53%'], ['IJshockey, NHL', '1.552', '56%', '52%']];
  el.innerHTML = html`<h1>Hoe het model werkt</h1><div class="stack" style="margin-top:16px">
  <section class="card"><h2>De berekening</h2><div class="bio" style="white-space:normal"><p><b>Ploegsporten.</b> Voor elke ploeg schat het model een aanval en een verdediging uit de uitslagen van dit en het vorige seizoen. Recente wedstrijden tellen zwaarder, en winnen van een sterke tegenstander telt meer. Daarna komt het thuisvoordeel erbij. Bij weinig wedstrijden schuift de schatting naar het gemiddelde.</p><p>Bij voetbal en ijshockey volgt daaruit de kans op elke uitslag. Bij sporten met veel punten rekent het model met een verwacht verschil en de normale spreiding daaromheen.</p><p><b>Europees voetbal.</b> Ploegen worden beoordeeld op hun eigen competitie. Het niveauverschil tussen competities is geschat uit 794 Europese duels.</p><p><b>Tennis</b> gaat uit van de wereldranglijst, <b>MMA</b> van winst en verlies, <b>Formule 1</b> van de punten in het kampioenschap. <b>Golf</b> kan pas tijdens het toernooi.</p></div></section>
  <section class="card"><h2>Hoe vaak had het model gelijk?</h2><p>Getoetst op echte uitslagen, waarbij elke wedstrijd is voorspeld met alleen eerdere wedstrijden.</p><div class="scroll"><table><thead><tr><th class="l">Sport</th><th>Wedstrijden</th><th>Model goed</th><th>Altijd thuis</th></tr></thead><tbody>${rows.map((r) => html`<tr><td class="l">${r[0]}</td><td>${r[1]}</td><td><b>${r[2]}</b></td><td>${r[3]}</td></tr>`)}</tbody></table></div><p class="small mute">De instellingen zijn deels op dezelfde wedstrijden gekozen, dus in het echt kan het iets lager uitvallen. Bij tennis is de vergelijking kop of munt, en is de ranglijst van nu gebruikt voor partijen van de maanden ervoor. MMA, Formule 1, golf, universiteitssport en bekerduels zijn niet getoetst.</p></section>
  <section class="card"><h2>Wat het model niet weet</h2><div class="bio" style="white-space:normal"><p>Blessures, schorsingen, opstellingen, transfers en motivatie zie je wel in de app, maar ze tellen niet mee in de kans. Kijk daar dus zelf naar. Bookmakers verwerken dat wel en zijn gemiddeld nauwkeuriger. Dit model is geen manier om structureel van ze te winnen.</p></div></section>
  <section class="card"><h2>Bronnen</h2><p>ESPN (programma, uitslagen, cijfers), TheSportsDB (clubs en sporters) en Wikipedia (achtergrond). De app vraagt de gegevens rechtstreeks op vanaf jouw apparaat. Clubs die je volgt worden alleen in je eigen browser bewaard.</p></section></div>`;
}
