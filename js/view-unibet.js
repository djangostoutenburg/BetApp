// Pagina om de quoteringen van Unibet te koppelen met een eigen sleutel van The Odds API.
import { html } from './util.js';
import { card, note } from './ui.js';
import { connect, disconnect, oddsKey, oddsLeft } from './book.js';

const WHY = { INVALID_KEY: 'Deze sleutel wordt niet herkend. Controleer of je hem helemaal hebt gekopieerd.', MISSING_KEY: 'Vul eerst je sleutel in.', DEACTIVATED_KEY: 'Deze sleutel is uitgeschakeld.', OUT_OF_USAGE_CREDITS: 'Het tegoed van deze sleutel is op. Het wordt elke maand aangevuld.' };
export function unibet(el) {
  let msg = '';
  const paint = () => {
    const k = oddsKey(), left = oddsLeft();
    el.innerHTML = html`<div class="mast"><h1>Quoteringen van Unibet</h1><p class="mute">Zet de echte quoteringen van Unibet Nederland in de app.</p></div>${msg ? note(msg) : ''}<div class="grid">
    ${k ? card('Gekoppeld', html`<p>Bij wedstrijden die Unibet aanbiedt zie je nu de quotering van Unibet. Staat er een andere naam bij, dan heeft Unibet die wedstrijd niet doorgegeven.</p>${left === null ? '' : html`<p>Nog <b>${left}</b> verzoeken over deze maand.</p>`}<p class="small mute">Een competitie bekijken kost 2 verzoeken. Daarna bewaart de app de quoteringen 12 uur. Op de wedstrijdpagina kun je ze eerder verversen.</p><button class="btn" data-off>Ontkoppelen</button>`)
      : card('Zo koppel je het', html`<ol class="steps"><li>Ga naar <a href="https://the-odds-api.com/#get-access" target="_blank" rel="noopener noreferrer">the-odds-api.com</a> en kies het gratis abonnement (Starter, 500 verzoeken per maand).</li><li>Je krijgt een sleutel per e-mail.</li><li>Plak de sleutel hieronder.</li></ol><form id="f"><label class="lab">Jouw sleutel<input class="field" id="key" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="80"></label><button class="btn main" style="margin-top:12px">Koppelen</button></form>`)}
    ${card('Goed om te weten', html`<ul class="plain"><li>De sleutel blijft in deze browser. De app stuurt hem alleen naar The Odds API.</li><li>Je krijgt de winnaar en het totaal aantal doelpunten of punten. Bet builders, spelers en 180’s geeft Unibet niet door.</li><li>Darts en tennis zitten niet in deze koppeling. Daar rekent de app zelf een quotering uit.</li><li>Quoteringen veranderen steeds. Kijk altijd bij Unibet zelf voordat je inzet.</li><li>Deze app is niet van Unibet en heeft er geen band mee.</li></ul>`)}</div>`.toString();
  };
  el.addEventListener('submit', async (e) => {
    e.preventDefault(); const b = el.querySelector('form button'), v = el.querySelector('#key').value.trim(); if (!v) return;
    b.disabled = true; b.textContent = 'Controleren…';
    try { await connect(v); msg = oddsKey() ? 'Gelukt. De quoteringen van Unibet worden nu opgehaald als je wedstrijden bekijkt.' : 'Je browser staat opslaan niet toe, dus de sleutel kan niet worden bewaard.'; } catch (x) { msg = WHY[x.code] || 'The Odds API is nu niet bereikbaar. Probeer het later opnieuw.'; }
    paint();
  });
  el.addEventListener('click', (e) => { if (e.target.closest('[data-off]')) { disconnect(); msg = 'Ontkoppeld. De sleutel is uit deze browser verwijderd.'; paint(); } });
  paint();
}
