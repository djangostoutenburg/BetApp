# BetApp

Webapp met voorspellingen, statistieken en achtergrond bij wedstrijden in alle grote sporten. Nederlandstalig, voor telefoon en computer.

## Wat zit erin

- **Wedstrijden** per dag en per sport: onder meer voetbal, basketbal, darts, tennis, autosport, American football, ijshockey, honkbal, MMA, golf, rugby, volleybal, hockey, lacrosse, cricket en Aussie rules.
- **Voorspelling** per wedstrijd: winstkansen, kans per uitslag, de redenen erachter en een vergelijking met de bookmaker.
- **Dossier** van elke club en sporter: vorm, onderlinge duels, selectie, blessures, statistieken, geschiedenis en nieuws.
- **Bet builder**: combineer uitkomsten binnen een wedstrijd, zie de kans en vergelijk die met de quotering van Unibet.
- **Meer sporten** (handbal en andere): een deel van het programma, plus een rekenhulp om zelf kansen te bepalen.

## Starten

Geen installatie of sleutels nodig. Er is wel een webserver nodig; `index.html` dubbelklikken werkt niet.

    python3 -m http.server 8000

Open daarna http://localhost:8000. Online zetten kan met GitHub Pages: Settings, Pages, "Deploy from a branch", map `/ (root)`.

## Testen

    npm test                          # rekenmodel en gegevensverwerking
    npm run backtest                  # voetbalmodel op echte uitslagen
    node scripts/backtest-sports.js   # andere ploegsporten

## Opbouw

| Bestand | Inhoud |
|---|---|
| `js/model.js` | Rekenmodel, zonder netwerk of schermen |
| `js/parse.js` | Zet antwoorden van bronnen om naar één vorm |
| `js/api.js`, `js/data.js` | Ophalen en samenvoegen van gegevens |
| `js/leagues.js` | Sporten en competities; hier voeg je er een toe |
| `js/view-*.js`, `js/ui.js` | Schermen |

## Goed om te weten

De gegevens komen van ESPN, TheSportsDB (gratis testsleutel) en Wikipedia. De ESPN-koppeling is openbaar maar niet officieel gedocumenteerd en kan dus zonder aankondiging veranderen. Voor commercieel gebruik is een betaalde databron met licentie nodig.

Voorspellingen zijn kansen, geen zekerheden. 18+.

## Bet builder

- `js/builder.js` speelt een wedstrijd 40.000 keer na en berekent daaruit alle markten en combinaties. Samenhang tussen keuzes telt mee.
- `js/bet-data.js` haalt corners, kaarten, schoten en spelerscijfers op (ESPN).
- `js/slip.js` bewaart de bon en het overzicht in de browser.
- Getoetst op 1.882 voetbalduels met 22 soorten weddenschappen. Spelerskansen en combinaties bij andere sporten zijn niet getoetst.
- `js/darts180.js`: tempo in 180's per darter (gepubliceerde aantallen, anders geschat) en de speelwijze per toernooi. Alleen het totaal is vergeleken met echte cijfers.
- `js/book.js`: echte quoteringen. DraftKings komt mee met ESPN. Unibet Nederland komt via The Odds API, met een eigen sleutel van de gebruiker die alleen in diens browser staat (`#/unibet`). Zet nooit een sleutel in deze repository: hij is openbaar.
- `js/picks.js`: de quoteringsknoppen die een uitkomst op de bon zetten.
- Voor bet builders, darts en tennis is er geen koppeling met Unibet: daar toont de app een berekende quotering.

`npm run darts` werkt het dartsarchief in `data/darts.json` bij.
