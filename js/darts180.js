// 180'ers per leg en de speelwijze per toernooi. Pure functies.
//
// Bekende aantallen: [180'ers, gespeelde legs, waar]. De aantallen komen uit openbare berichtgeving
// (Wikipedia, DartsNews, Darts Rankings met cijfers van TheRedBit); de legs van het WK uit ons eigen archief.
const WK = 'WK 2025/26', PL = 'Premier League 2026', PT = 'Pro Tour 2026';
export const KNOWN = {
  'luke-littler': [194, 474, `${WK} en ${PL}`], 'luke-humphries': [135, 385, `${WK} en ${PL}`], 'gian-van-veen': [117, 378, `${WK} en ${PL}`],
  'jonny-clayton': [88, 293, PL], 'gerwyn-price': [82, 270, PL], 'stephen-bunting': [73, 218, PL], 'michael-van-gerwen': [73, 234, PL], 'josh-rock': [59, 178, PL],
  'gary-anderson': [59, 121, WK], 'justin-hood': [39, 105, WK],
  'kevin-doets': [531, 1487, PT], 'chris-dobey': [473, 1318, PT], 'wessel-nijman': [411, 1188, 'Players Championships 2026'], 'ross-smith': [370, 1072, 'Players Championships 2025'],
};
/** Schatting voor wie geen eigen cijfers heeft: sterkere spelers gooien er meer. Geijkt op het gemiddelde van twee WK's en de spelers hierboven. */
export const typical = (elo) => Math.min(0.42, Math.max(0.12, 0.236 * Math.exp(0.0022 * (elo - 1530))));
export function rate180(id, elo = 1500) {
  const base = typical(elo), k = KNOWN[id];
  if (!k) return { rate: base, source: null };
  return { rate: (k[0] + 80 * base) / (k[1] + 80), source: `${k[0]} keer in ${k[1].toLocaleString('nl-NL')} legs (${k[2]})` }; // weinig legs: iets naar het gemiddelde
}

const legs = (to) => ({ sets: false, to }), sets = (to, l = 3) => ({ sets: true, to, legs: l });
/** Speelwijze volgens de toernooinaam: eerste tot hoeveel legs of sets. */
export function formatOf(title = '', round = '') {
  const t = `${title} ${round}`, stage = /quarter|kwart/i.test(t) ? 'q' : /semi|halve/i.test(t) ? 's' : /\bfinals?\b(?!.*\bday\b)/i.test(t.replace(/(championship|series of darts|premier) finals/i, '')) ? 'f' : '', r = +(/round (\d)/i.exec(t)?.[1] || 0), day = +(/day (\d+)/i.exec(title)?.[1] || 0);
  const at = (q, s, f, rest) => ({ q, s, f }[stage] ?? rest);
  if (/world darts championship/i.test(t)) return sets(at(5, 6, 7, r >= 3 ? 4 : 3));
  if (/world grand prix/i.test(t)) return sets(at(3, 5, 6, r === 1 ? 2 : 3));
  if (/world masters/i.test(t)) return sets(at(4, 5, 6, day >= 3 ? 4 : 3), 2);
  if (/world matchplay/i.test(t)) return legs(at(16, 17, 18, day >= 9 ? 18 : day === 8 ? 17 : day >= 6 ? 16 : day >= 4 ? 11 : 10));
  if (/grand slam/i.test(t)) return legs(at(16, 16, 16, /stage 1|group/i.test(t) ? 5 : 10));
  if (/uk open/i.test(t)) return legs(at(10, 11, 11, day >= 2 ? 10 : 6));
  if (/european championship/i.test(t)) return legs(at(10, 11, 11, day >= 3 ? 10 : 6));
  if (/world series of darts/i.test(t)) return legs(at(10, 11, 11, day >= 3 ? 10 : 6));
  if (/players championship finals/i.test(t)) return legs(at(10, 11, 11, day >= 3 ? 10 : 6));
  if (/premier final/i.test(t)) return legs(10);
  return legs(at(6, 7, 8, 6));
}
export const formatKey = (f) => (f.sets ? `s${f.to}-${f.legs}` : `l${f.to}`);
export const parseFormat = (k) => { const s = /^s(\d+)-(\d+)$/.exec(k), l = /^l(\d+)$/.exec(k); return s ? sets(+s[1], +s[2]) : l ? legs(+l[1]) : null; };
export const formatName = (f) => (f.sets ? `Eerste tot ${f.to} sets (${f.legs} legs per set)` : `Eerste tot ${f.to} legs`);
