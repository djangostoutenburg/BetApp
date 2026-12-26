// Quoteringsknoppen: één tik zet een uitkomst op de bon.
import { html, num, pct } from './util.js';
import { matchHref } from './ui.js';
import { fairOdds } from './model.js';
import { prices } from './book.js';
import * as S from './slip.js';

const PICKS = new Map();
export const keyOf = (m) => `${m.sport}-${m.league}-${m.id}`;
export const infoOf = (m) => ({ key: keyOf(m), href: matchHref(m), title: `${m.home.short} - ${m.away.short}`, date: m.date });
const on = (key, id) => { const l = S.legsOf(key); return l.length === 1 && l[0].id === id; };

function cell(m, head, id, label, p, real) {
  const o = real?.o || fairOdds(p), k = `${keyOf(m)}|${id}`; if (!o) return html`<span class="pick off"><small>${head}</small><b>–</b></span>`;
  PICKS.set(k, { info: infoOf(m), leg: { id, label, p, ...(real ? { o: real.o, src: real.src } : {}) }, p });
  const sel = on(keyOf(m), id), old = sel && S.legsOf(keyOf(m))[0];
  if (sel && real && (old.o !== real.o || old.src !== real.src)) queueMicrotask(() => { if (on(keyOf(m), id)) S.setMatch(PICKS.get(k).info, [PICKS.get(k).leg], p); }); // nieuwere quotering ook op de bon
  return html`<button class="pick ${real ? '' : 'calc'} ${sel ? 'on' : ''}" data-pick="${k}" aria-pressed="${sel}" aria-label="${label}, ${real ? `quotering ${real.src}` : 'berekende quotering'} ${num(o, 2)}, kans volgens model ${pct(p)}"><small>${head}</small><b>${num(o, 2)}</b><i>${pct(p)}</i></button>`;
}
/** De knoppen voor de winnaar (1 X 2 of 1 2), en op de wedstrijdpagina ook het totaal. */
export function pickRow(m, p, book, wide = false) {
  const P = prices(book, p.draw > 0), H = m.home.short, A = m.away.short, name = (x, n) => (wide ? n : x);
  const rows = p.draw > 0 ? [['1x2:1', '1', H, p.home], ['1x2:x', 'X', 'Gelijk', p.draw], ['1x2:2', '2', A, p.away]] : [['win:h', '1', H, p.home], ['win:a', '2', A, p.away]];
  return html`<div class="picks n${rows.length}">${rows.map(([id, x, n, q]) => cell(m, name(x, n), id, n === 'Gelijk' ? 'Gelijkspel' : `${n} wint`, q, P.get(id)))}</div>`;
}
export function totalRow(m, p, book, over) {
  const t = book?.total; if (!t || !(over > 0) || !(t.line % 1)) return '';
  const P = prices(book, p.draw > 0), l = num(t.line, 1), w = p.unit || 'punten';
  return html`<div class="picks n2">${cell(m, `Meer dan ${l}`, `tot:o${t.line}`, `Meer dan ${l} ${w}`, over, P.get(`tot:o${t.line}`))}${cell(m, `Minder dan ${l}`, `tot:u${t.line}`, `Minder dan ${l} ${w}`, 1 - over, P.get(`tot:u${t.line}`))}</div>`;
}
export const source = (book) => (book ? `Quotering ${book.src}` : 'Berekende quotering');

export function togglePick(k) {
  const x = PICKS.get(k); if (!x) return;
  if (on(x.info.key, x.leg.id)) S.setMatch(x.info, [], 0); else S.setMatch(x.info, [x.leg], x.p);
}
/** Knoppen in beeld gelijk trekken met de bon. */
export function syncPicks(root = document) {
  root.querySelectorAll('[data-pick]').forEach((b) => { const i = b.dataset.pick.lastIndexOf('|'), v = on(b.dataset.pick.slice(0, i), b.dataset.pick.slice(i + 1)); b.classList.toggle('on', v); b.setAttribute('aria-pressed', v); });
}
