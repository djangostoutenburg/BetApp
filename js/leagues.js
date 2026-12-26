// Alle competities die de app kent. profile verwijst naar PARAMS in model.js.
// kind: teams = twee ploegen, duel = twee personen, field = veel deelnemers.
const L = (id, name, country = '', extra = {}) => ({ id, name, country, ...extra });

export const SPORTS = [
  { id: 'soccer', name: 'Voetbal', kind: 'teams', profile: 'soccer', leagues: [
    L('ned.1', 'Eredivisie', 'Nederland'), L('ned.2', 'Keuken Kampioen Divisie', 'Nederland'), L('ned.cup', 'KNVB Beker', 'Nederland', { cup: true }),
    L('uefa.champions', 'Champions League', 'Europa', { cup: true }), L('uefa.europa', 'Europa League', 'Europa', { cup: true }), L('uefa.europa.conf', 'Conference League', 'Europa', { cup: true }),
    L('eng.1', 'Premier League', 'Engeland'), L('esp.1', 'LaLiga', 'Spanje'), L('ger.1', 'Bundesliga', 'Duitsland'), L('ita.1', 'Serie A', 'Italië'), L('fra.1', 'Ligue 1', 'Frankrijk'),
    L('bel.1', 'Pro League', 'België'), L('por.1', 'Primeira Liga', 'Portugal'), L('eng.2', 'Championship', 'Engeland'), L('ger.2', '2. Bundesliga', 'Duitsland'),
    L('tur.1', 'Süper Lig', 'Turkije'), L('sco.1', 'Premiership', 'Schotland'), L('eng.fa', 'FA Cup', 'Engeland', { cup: true }), L('eng.league_cup', 'League Cup', 'Engeland', { cup: true }),
    L('esp.copa_del_rey', 'Copa del Rey', 'Spanje', { cup: true }), L('ger.dfb_pokal', 'DFB-Pokal', 'Duitsland', { cup: true }), L('ita.coppa_italia', 'Coppa Italia', 'Italië', { cup: true }),
    L('usa.1', 'MLS', 'VS'), L('bra.1', 'Brasileirão', 'Brazilië'), L('arg.1', 'Liga Profesional', 'Argentinië'), L('mex.1', 'Liga MX', 'Mexico'), L('ksa.1', 'Saudi Pro League', 'Saudi-Arabië'),
    L('eng.w.1', "Women's Super League", 'Engeland'), L('uefa.wchampions', 'Champions League vrouwen', 'Europa', { cup: true }),
    L('fifa.world', 'WK', '', { cup: true, neutral: true }), L('uefa.euro', 'EK', '', { cup: true, neutral: true }), L('uefa.nations', 'Nations League', '', { cup: true }),
    L('fifa.worldq.uefa', 'WK-kwalificatie Europa', '', { cup: true }), L('caf.nations', 'Afrika Cup', '', { cup: true, neutral: true }), L('fifa.friendly', 'Oefeninterlands', '', { cup: true }),
  ] },
  { id: 'basketball', name: 'Basketbal', kind: 'teams', profile: 'basketball', leagues: [L('nba', 'NBA', 'VS'), L('wnba', 'WNBA', 'VS', { profile: 'wnba' }), L('mens-college-basketball', 'NCAA basketbal mannen', 'VS', { profile: 'college' }), L('womens-college-basketball', 'NCAA basketbal vrouwen', 'VS', { profile: 'college' }), L('nbl', 'NBL', 'Australië', { profile: 'nbl' }), L('nba-development', 'G League', 'VS', { profile: 'gleague' })] },
  { id: 'darts', name: 'Darts', kind: 'duel', own: true, leagues: [L('pdc', 'PDC Darts')] },
  { id: 'tennis', name: 'Tennis', kind: 'duel', leagues: [L('atp', 'ATP mannen'), L('wta', 'WTA vrouwen')] },
  { id: 'racing', name: 'Autosport', kind: 'field', leagues: [L('f1', 'Formule 1'), L('irl', 'IndyCar', 'VS'), L('nascar-premier', 'NASCAR', 'VS')] },
  { id: 'football', name: 'American football', kind: 'teams', profile: 'football', leagues: [L('nfl', 'NFL', 'VS'), L('college-football', 'NCAA football', 'VS', { profile: 'cfb' })] },
  { id: 'hockey', name: 'IJshockey', kind: 'teams', profile: 'hockey', leagues: [L('nhl', 'NHL', 'VS'), L('mens-college-hockey', 'NCAA ijshockey mannen', 'VS', { profile: 'chockey' })] },
  { id: 'baseball', name: 'Honkbal', kind: 'teams', profile: 'baseball', leagues: [L('mlb', 'MLB', 'VS')] },
  { id: 'mma', name: 'MMA', kind: 'duel', leagues: [L('ufc', 'UFC'), L('pfl', 'PFL')] },
  { id: 'golf', name: 'Golf', kind: 'field', leagues: [L('pga', 'PGA Tour'), L('eur', 'DP World Tour'), L('lpga', 'LPGA'), L('liv', 'LIV Golf'), L('champions-tour', 'PGA Tour Champions')] },
  { id: 'rugby', name: 'Rugby', kind: 'teams', profile: 'rugby', leagues: [L('180659', 'Six Nations', 'Europa'), L('271937', 'Champions Cup', 'Europa', { cup: true }), L('267979', 'Premiership', 'Engeland'), L('270559', 'Top 14', 'Frankrijk', { profile: 'top14' }), L('270557', 'United Rugby Championship'), L('164205', 'WK rugby', '', { cup: true, neutral: true })] },
  { id: 'volleyball', name: 'Volleybal', kind: 'teams', profile: 'volleyball', leagues: [L('womens-college-volleyball', 'NCAA volleybal vrouwen', 'VS'), L('mens-college-volleyball', 'NCAA volleybal mannen', 'VS')] },
  { id: 'field-hockey', name: 'Hockey', kind: 'teams', profile: 'fieldhockey', leagues: [L('womens-college-field-hockey', 'NCAA hockey vrouwen', 'VS')] },
  { id: 'rugby-league', name: 'Rugby league', kind: 'teams', profile: 'league13', leagues: [L('3', 'NRL', 'Australië')] },
  { id: 'lacrosse', name: 'Lacrosse', kind: 'teams', profile: 'lacrosse', leagues: [L('nll', 'NLL', 'Noord-Amerika')] },
  { id: 'cricket', name: 'Cricket', kind: 'teams', leagues: [L('8044', 'Big Bash League', 'Australië'), L('8048', 'Indian Premier League', 'India'), L('8604', 'WK T20'), L('8039', 'WK'), L('19430', 'WK testcricket'), L('8623', 'Caribbean Premier League'), L('8053', 'T20 Blast', 'Engeland')] },
  { id: 'australian-football', name: 'Aussie rules', kind: 'teams', profile: 'afl', leagues: [L('afl', 'AFL', 'Australië')] },
];
export const sportOf = (id) => SPORTS.find((s) => s.id === id);
export const leagueOf = (sport, id) => sportOf(sport)?.leagues.find((l) => l.id === id);
export const profileOf = (sport, league) => leagueOf(sport, league)?.profile || sportOf(sport)?.profile;
/** Wat de startpagina laat zien als er geen sport gekozen is. */
export const FEATURED = [['soccer', 'ned.1'], ['soccer', 'uefa.champions'], ['soccer', 'uefa.europa'], ['soccer', 'eng.1'], ['soccer', 'esp.1'], ['soccer', 'ger.1'], ['soccer', 'ita.1'], ['soccer', 'fra.1'], ['soccer', 'fifa.world'], ['darts', 'pdc'], ['tennis', 'atp'], ['tennis', 'wta'], ['racing', 'f1'], ['basketball', 'nba'], ['football', 'nfl'], ['hockey', 'nhl'], ['baseball', 'mlb'], ['mma', 'ufc'], ['golf', 'pga'], ['rugby', '180659'], ['cricket', '8044'], ['basketball', 'nbl'], ['lacrosse', 'nll']];

/**
 * Relatieve sterkte van voetbalcompetities, geschat uit 794 Europese duels (2024-2026).
 * Een ploeg uit een competitie met 1,72 scoort tegen een ploeg uit een competitie met 0,98
 * naar verwachting 1,72/0,98 keer zoveel als de cijfers uit de eigen competities zeggen.
 */
export const LEAGUE_STRENGTH = { 'eng.1': 1.72, 'esp.1': 1.36, 'ger.1': 1.36, 'ita.1': 1.32, 'fra.1': 1.31, 'por.1': 1.05, 'bel.1': 1.03, 'ned.1': 0.98, 'den.1': 0.96, 'cyp.1': 0.96, 'tur.1': 0.96, 'nor.1': 0.91, 'swe.1': 0.87, 'rou.1': 0.87, 'gre.1': 0.83, 'sco.1': 0.82, 'aut.1': 0.79, 'sui.1': 0.73, 'isr.1': 0.71 };
