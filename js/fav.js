const KEY = 'betapp.fav';
export const favs = () => { try { const x = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(x) ? x : []; } catch { return []; } };
export const isFav = (s, l, id) => favs().some((f) => f.sport === s && f.id === id && (s === 'soccer' || f.league === l));
export function toggleFav(f) {
  const all = favs(), rest = all.filter((x) => !(x.sport === f.sport && x.id === f.id && (f.sport === 'soccer' || x.league === f.league)));
  const on = rest.length === all.length; if (on) rest.push(f);
  try { localStorage.setItem(KEY, JSON.stringify(rest)); } catch { /* opslag uitgeschakeld */ }
  return on;
}
