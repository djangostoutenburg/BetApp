// Kleine hulpjes: veilige HTML, datums, getallen, vertalingen.
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = (s) => new Raw(s);
const put = (v) => v instanceof Raw ? v.s : Array.isArray(v) ? v.map(put).join('') : v === null || v === undefined || v === false ? '' : esc(v);
/** Alles wat je invoegt wordt ontsnapt, behalve stukken die zelf met html`` gemaakt zijn. */
export const html = (parts, ...vals) => new Raw(parts.reduce((s, p, i) => s + put(vals[i - 1]) + p));
export const safeUrl = (u) => { if (!u) return null; try { const x = new URL(/^https?:/i.test(u) ? u : `https://${u}`); x.protocol = 'https:'; return x.href; } catch { return null; } };

const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;
const fmt = (o) => new Intl.DateTimeFormat('nl-NL', o);
const F = { time: fmt({ hour: '2-digit', minute: '2-digit' }), day: fmt({ weekday: 'short', day: 'numeric', month: 'short' }), long: fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), short: fmt({ day: 'numeric', month: 'short' }), full: fmt({ day: 'numeric', month: 'short', year: 'numeric' }), wd: fmt({ weekday: 'short' }) };
export const date = (d, k = 'day') => { const x = new Date(d); return Number.isNaN(+x) ? '' : F[k].format(x); };
export const dayKey = (d, tz = TZ) => { const p = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(d)); return p.slice(0, 10); };
export const addDays = (key, n) => { const [y, m, d] = key.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
export const keyDate = (key) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d, 12); };
/** Een Nederlandse dag beslaat in de bron (Amerikaanse oostkusttijd) meestal twee dagen. */
export function sourceDays(key) {
  const [y, m, d] = key.split('-').map(Number);
  return [...new Set([new Date(y, m - 1, d, 0, 0), new Date(y, m - 1, d, 23, 59)].map((x) => dayKey(x, 'America/New_York').replaceAll('-', '')))];
}

const lum = (h) => { const [r, g, b] = [0, 2, 4].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const darken = (h) => { let x = h; for (let i = 0; i < 40 && lum(x) > 0.14; i++) x = [0, 2, 4].map((k) => Math.round(parseInt(x.slice(k, k + 2), 16) * 0.94).toString(16).padStart(2, '0')).join(''); return x; }; // witte tekst blijft leesbaar
const dist = (a, b) => Math.hypot(...[0, 2, 4].map((i) => parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)));
/** Achtergrondkleuren voor twee clubs: herkenbaar, donker genoeg voor witte tekst en onderling verschillend. */
export function clubColors(h, a) {
  const pick = (s, fb) => [s?.color, s?.alt].filter((c) => /^[0-9a-f]{6}$/i.test(c || '') && lum(c) < 0.75 && lum(c) > 0.004).map(darken).concat(fb);
  const H = pick(h, '1b479f')[0], A = pick(a, 'a33f17');
  return [H, A.find((c) => dist(c, H) > 70) || '2b3a47'].map((c) => `#${c}`);
}

export const pct = (p) => (p > 0 && p < 0.01 ? '<1%' : p > 0.99 && p < 1 ? '>99%' : `${Math.round(p * 100)}%`);
export const num = (x, d = 1) => Number(x).toLocaleString('nl-NL', { minimumFractionDigits: d, maximumFractionDigits: d });
export const signed = (x, d = 0) => (x > 0 ? '+' : '') + num(x, d);

export const metric = {
  height: (s) => { const m = /(\d+)'\s*(\d+)?/.exec(s || ''); return m ? `${Math.round((+m[1] * 12 + +(m[2] || 0)) * 2.54)} cm` : null; },
  weight: (s) => { const m = /([\d.]+)\s*lbs/.exec(s || ''); return m ? `${Math.round(m[1] * 0.45359)} kg` : null; },
  inch: (s) => { const m = /([\d.]+)/.exec(s || ''); return m ? `${Math.round(m[1] * 2.54)} cm` : null; },
};

const NL = {
  // statistieken
  possessionPct: 'Balbezit %', totalShots: 'Schoten', shotsOnTarget: 'Schoten op doel', wonCorners: 'Hoekschoppen', foulsCommitted: 'Overtredingen', yellowCards: 'Gele kaarten', redCards: 'Rode kaarten', offsides: 'Buitenspel', saves: 'Reddingen', totalPasses: 'Passes', interceptions: 'Onderscheppingen', totalTackles: 'Tackles', totalCrosses: 'Voorzetten', blockedShots: 'Geblokte schoten',
  goalDifference: 'Doelsaldo', totalGoals: 'Doelpunten', goalAssists: 'Assists', goalsConceded: 'Tegendoelpunten',
  avgPoints: 'Punten per wedstrijd', avgPointsAgainst: 'Tegenpunten per wedstrijd', fieldGoalPct: 'Schotpercentage', threePointFieldGoalPct: 'Driepuntspercentage', avgRebounds: 'Rebounds per wedstrijd', avgAssists: 'Assists per wedstrijd', avgBlocks: 'Blocks per wedstrijd', avgSteals: 'Steals per wedstrijd', avgTotalTurnovers: 'Balverlies per wedstrijd', totalRebounds: 'Rebounds', assists: 'Assists', steals: 'Steals', blocks: 'Blocks', turnovers: 'Balverlies', freeThrowPct: 'Vrije worpen %',
  totalPointsPerGame: 'Punten per wedstrijd', yardsPerGame: 'Yards per wedstrijd', totalYards: 'Yards totaal', firstDowns: 'First downs',
  accurateCrosses: 'Geslaagde voorzetten', totalLongBalls: 'Lange ballen', accurateLongBalls: 'Geslaagde lange ballen', effectiveTackles: 'Geslaagde tackles', effectiveClearance: 'Geslaagde ontzettingen', totalClearance: 'Ontzettingen',
  'Afternoon Session': 'Middagsessie', 'Evening Session': 'Avondsessie',
  // rondes
  'Round 1': '1e ronde', 'Round 2': '2e ronde', 'Round 3': '3e ronde', 'Round 4': '4e ronde', 'Round of 16': 'Achtste finale', Quarterfinal: 'Kwartfinale', Semifinal: 'Halve finale', 'Qualifying 1st Round': 'Kwalificatie, 1e ronde', 'Qualifying 2nd Round': 'Kwalificatie, 2e ronde', 'Qualifying Final Round': 'Kwalificatie, slotronde', Finals: 'Finale',
  // leiders
  accuratePasses: 'Geslaagde passes', defensiveInterventions: 'Verdedigende acties', sacks: 'Sacks',
  passingYardsPerGame: 'Passing yards per wedstrijd', rushingYardsPerGame: 'Rushing yards per wedstrijd', totalPointsPerGameAllowed: 'Tegenpunten per wedstrijd', yardsPerGameAllowed: 'Toegestane yards per wedstrijd',
  goalsLeaders: 'Doelpunten', assistsLeaders: 'Assists', pointsPerGame: 'Punten', assistsPerGame: 'Assists', reboundsPerGame: 'Rebounds', passingYards: 'Passing yards', rushingYards: 'Rushing yards', receivingYards: 'Receiving yards', goals: 'Doelpunten', points: 'Punten', shotsLeaders: 'Schoten', shotsOnTargetLeaders: 'Schoten op doel', accuratePassesLeaders: 'Geslaagde passes', savesLeaders: 'Reddingen', totalShotsLeaders: 'Schoten', defensiveInterventionsLeaders: 'Verdedigende acties',
  // blessures
  Out: 'Afwezig', 'Day-To-Day': 'Twijfel', Doubtful: 'Onwaarschijnlijk', Questionable: 'Onzeker', Probable: 'Waarschijnlijk', 'Injured Reserve': 'Lang geblesseerd', Suspension: 'Geschorst', 'Out For Season': 'Seizoen voorbij',
  Knee: 'Knie', Ankle: 'Enkel', Back: 'Rug', Shoulder: 'Schouder', Hamstring: 'Hamstring', Foot: 'Voet', Hand: 'Hand', Wrist: 'Pols', Hip: 'Heup', Groin: 'Lies', Calf: 'Kuit', Concussion: 'Hersenschudding', Illness: 'Ziekte', Elbow: 'Elleboog', Finger: 'Vinger', Toe: 'Teen', Neck: 'Nek', Achilles: 'Achillespees', Quadriceps: 'Bovenbeen', Thigh: 'Dijbeen', Rib: 'Rib', Ribs: 'Ribben', Undisclosed: 'Niet bekend', 'Not Injury Related': 'Niet door blessure', Personal: 'Persoonlijk', Leg: 'Been', Chest: 'Borst', Head: 'Hoofd', Eye: 'Oog',
  // posities
  Goalkeeper: 'Keeper', Defender: 'Verdediger', Midfielder: 'Middenvelder', Forward: 'Aanvaller', Substitute: 'Wissel', 'Center Back': 'Centrale verdediger', 'Left Back': 'Linksback', 'Right Back': 'Rechtsback', 'Center Defender': 'Centrale verdediger', 'Center Left Defender': 'Centrale verdediger', 'Center Right Defender': 'Centrale verdediger', 'Left Midfielder': 'Middenvelder links', 'Right Midfielder': 'Middenvelder rechts', 'Center Midfielder': 'Centrale middenvelder', 'Center Left Midfielder': 'Centrale middenvelder', 'Center Right Midfielder': 'Centrale middenvelder', 'Defensive Midfielder': 'Verdedigende middenvelder', 'Attacking Midfielder': 'Aanvallende middenvelder', 'Attacking Midfielder Left': 'Aanvaller links', 'Attacking Midfielder Right': 'Aanvaller rechts', 'Left Forward': 'Linksbuiten', 'Right Forward': 'Rechtsbuiten', 'Center Forward': 'Spits', 'Center Left Forward': 'Spits', 'Center Right Forward': 'Spits',
  // gebeurtenissen
  'Yellow Card': 'Gele kaart', 'Red Card': 'Rode kaart', Goal: 'Doelpunt', 'Goal - Header': 'Doelpunt (kopbal)', 'Penalty - Scored': 'Doelpunt (strafschop)', 'Penalty - Missed': 'Strafschop gemist', 'Penalty - Saved': 'Strafschop gestopt', 'Own Goal': 'Eigen doelpunt', 'Goal - Free-kick': 'Doelpunt (vrije trap)', 'Goal - Volley': 'Doelpunt (volley)',
  // landen
  Netherlands: 'Nederland', 'The Netherlands': 'Nederland', Belgium: 'België', Germany: 'Duitsland', France: 'Frankrijk', Spain: 'Spanje', Italy: 'Italië', England: 'Engeland', Scotland: 'Schotland', Ireland: 'Ierland', Portugal: 'Portugal', Denmark: 'Denemarken', Sweden: 'Zweden', Norway: 'Noorwegen', Poland: 'Polen', Austria: 'Oostenrijk', Switzerland: 'Zwitserland', Croatia: 'Kroatië', Serbia: 'Servië', Czechia: 'Tsjechië', Slovakia: 'Slowakije', Slovenia: 'Slovenië', Romania: 'Roemenië', Greece: 'Griekenland', Turkey: 'Turkije', 'Türkiye': 'Turkije', Ukraine: 'Oekraïne', Russia: 'Rusland', Hungary: 'Hongarije', Morocco: 'Marokko', Algeria: 'Algerije', Egypt: 'Egypte', 'Ivory Coast': 'Ivoorkust', 'South Africa': 'Zuid-Afrika', 'United States': 'Verenigde Staten', USA: 'Verenigde Staten', Brazil: 'Brazilië', Argentina: 'Argentinië', 'South Korea': 'Zuid-Korea', Australia: 'Australië', 'New Zealand': 'Nieuw-Zeeland', 'Bosnia and Herzegovina': 'Bosnië en Herzegovina', 'United Kingdom': 'Verenigd Koninkrijk', 'Great Britain': 'Groot-Brittannië',
  // status
  Final: 'Afgelopen', FT: 'Afgelopen', HT: 'Rust', Halftime: 'Rust', Postponed: 'Uitgesteld', Canceled: 'Afgelast', Scheduled: 'Gepland', 'Full Time': 'Afgelopen', AET: 'Na verlenging', Abandoned: 'Gestaakt', Suspended: 'Onderbroken', Delayed: 'Vertraagd',
};
export const nl = (key, fallback) => (key && Object.hasOwn(NL, key) ? NL[key] : fallback ?? key);

const fold = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Lijkt een gevonden titel genoeg op de gezochte naam? Voorkomt een biografie van de verkeerde. */
export function sameName(query, title) {
  const drop = new Set(['fc', 'sc', 'cf', 'ac', 'afc', 'sv', 'de', 'the', 'of', 'club', 'united', 'city', 'real', 'team']);
  const words = (s) => fold(s).split(/[^a-z0-9]+/).filter((w) => w.length > 1);
  const t = new Set(words(title)); let q = words(query);
  if (q.some((w) => !drop.has(w))) q = q.filter((w) => !drop.has(w));
  return q.length > 0 && q.filter((w) => t.has(w)).length >= Math.max(1, Math.ceil(q.length * 0.6));
}
