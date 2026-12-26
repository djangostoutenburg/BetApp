# BetApp

Webapp met voorspellingen, statistieken en achtergrond bij wedstrijden in alle grote sporten. Nederlandstalig, voor telefoon en computer.

## Wat zit erin

- **Wedstrijden** per dag en per sport: voetbal, basketbal, tennis, Formule 1, American football, ijshockey, honkbal, MMA, golf, rugby en Aussie rules.
- **Voorspelling** per wedstrijd: winstkansen, kans per uitslag, de redenen erachter en een vergelijking met de bookmaker.
- **Dossier** van elke club en sporter: vorm, onderlinge duels, selectie, blessures, statistieken, geschiedenis en nieuws.
- **Meer sporten** (darts, volleybal, handbal en andere): een deel van het programma, plus een rekenhulp om zelf kansen te bepalen.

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
