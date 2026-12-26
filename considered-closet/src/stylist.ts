import { costPerWear, daysSince } from './lib';
import type { Cat, Outfit, Piece, Prefs, Tone, Wish } from './types';

export const OUTFIT_NAMES = ['Quiet blue', 'Soft layers', 'Weekday ease', 'Paper and ink', 'Slow morning', 'Gallery day', 'Rain walk', 'Linen hour'];
const FAMILY: Record<Tone, string> = { indigo: 'Blues', navy: 'Blues', blue: 'Blues', denim: 'Blues', cream: 'Neutrals', white: 'Neutrals', charcoal: 'Neutrals', brown: 'Neutrals', grey: 'Neutrals', black: 'Neutrals', camel: 'Neutrals', sage: 'Greens', olive: 'Greens' };
const NEUTRAL: Tone[] = ['cream', 'white', 'charcoal', 'brown', 'grey', 'black', 'camel'];
export const keyOf = (ids: string[]) => [...ids].sort().join('|');
export const pairsOf = (ids: string[]) => { const s = [...ids].sort(); return s.flatMap((a, i) => s.slice(i + 1).map(b => `${a}|${b}`)); };
const inCat = (l: Piece[], c: Cat) => l.filter(p => p.cat === c);

export function learn(prefs: Prefs, ids: string[], w: number): Prefs {
  const piece = { ...prefs.piece }, pair = { ...prefs.pair };
  for (const id of ids) piece[id] = (piece[id] ?? 0) + w * .5;
  for (const k of pairsOf(ids)) pair[k] = (pair[k] ?? 0) + w;
  return { piece, pair, choices: prefs.choices + 1 };
}
export function scoreMix(mix: Piece[], prefs: Prefs, rediscover: boolean, rnd: () => number = Math.random) {
  const ids = mix.map(p => p.id), families = new Set(mix.flatMap(p => (p.tone ? [FAMILY[p.tone]] : []))).size;
  let s = rnd() * 1.6 + (families === 2 || families === 3 ? .6 : 0);
  for (const p of mix) { s += Math.tanh((prefs.piece[p.id] ?? 0) / 6) * 1.2; if (rediscover) s += Math.min(1.4, daysSince(p) / 90); }
  for (const k of pairsOf(ids)) s += Math.tanh((prefs.pair[k] ?? 0) / 5) * 1.5;
  return s;
}
export const canSuggest = (l: Piece[]) => (['Tops', 'Bottoms', 'Shoes'] as Cat[]).every(c => inCat(l, c).length);
export function suggest(pieces: Piece[], prefs: Prefs, o: { layer: boolean; rediscover: boolean; avoid: Set<string> }, rnd: () => number = Math.random): string[] | null {
  if (!canSuggest(pieces)) return null;
  const pick = (l: Piece[]) => l[Math.floor(rnd() * l.length)];
  const tops = inCat(pieces, 'Tops'), bottoms = inCat(pieces, 'Bottoms'), outer = inCat(pieces, 'Outerwear'), shoes = inCat(pieces, 'Shoes'), extras = inCat(pieces, 'Accessories');
  let best: string[] | null = null, top = -Infinity;
  for (let n = 0; n < 260; n++) {
    const mix = [pick(tops), pick(bottoms), ...(o.layer && outer.length ? [pick(outer)] : []), pick(shoes), ...(extras.length && rnd() < .35 ? [pick(extras)] : [])], ids = mix.map(p => p.id);
    if (o.avoid.has(keyOf(ids))) continue;
    const s = scoreMix(mix, prefs, o.rediscover, rnd); if (s > top) { top = s; best = ids; }
  }
  return best;
}
export const nextName = (outfits: Outfit[]) => { const used = outfits.map(o => o.name); return OUTFIT_NAMES.find(n => !used.includes(n)) ?? OUTFIT_NAMES[used.length % OUTFIT_NAMES.length]; };

export function describeStyle(pieces: Piece[], prefs: Prefs) {
  const by = new Map(pieces.map(p => [p.id, p])), weight = (p: Piece) => Math.max(0, prefs.piece[p.id] ?? 0) + .3 * p.wears.length;
  const rank = (f: (p: Piece) => string | undefined) => { const t = new Map<string, number>(); for (const p of pieces) { const k = f(p)?.trim(), w = weight(p); if (k && w > 0) t.set(k, (t.get(k) ?? 0) + w); } return [...t].sort((a, b) => b[1] - a[1]).map(e => e[0]); };
  const families = rank(p => p.tone && FAMILY[p.tone]).slice(0, 2);
  const fav = pieces.filter(p => (prefs.piece[p.id] ?? 0) > 0).sort((a, b) => prefs.piece[b.id] - prefs.piece[a.id])[0];
  const shoes = inCat(pieces, 'Shoes').filter(p => weight(p) > 0).sort((a, b) => weight(b) - weight(a))[0];
  const pair = Object.entries(prefs.pair).filter(([k, v]) => v > 0 && k.split('|').every(id => by.has(id))).sort((a, b) => b[1] - a[1])[0];
  return {
    summary: fav && families.length ? `Mostly ${families.join(' and ').toLowerCase()}, built around your ${fav.name.toLowerCase()}` : 'Still learning',
    facts: [
      ['Favorite pairing', pair ? pair[0].split('|').map(id => by.get(id)!.name).join(' + ') : '–'], ['Go-to shoes', shoes?.name ?? '–'], ['Top brand', rank(p => p.brand)[0] ?? '–'],
      ['Favorite material', rank(p => p.material)[0] ?? '–'], ['Learned from', `${prefs.choices} ${prefs.choices === 1 ? 'choice' : 'choices'}`],
    ] as [string, string][],
  };
}

export function outfitCount(pieces: Piece[], cat: Cat) {
  const n = (c: Cat) => Math.max(1, inCat(pieces, c).length), T = n('Tops'), B = n('Bottoms'), S = n('Shoes');
  return { Tops: B * S, Bottoms: T * S, Shoes: T * B, Outerwear: T * B * S, Accessories: T * B * S }[cat];
}
export const countLabel = (pieces: Piece[], cat: Cat, isNew = false) => { const n = outfitCount(pieces, cat), o = `outfit${n === 1 ? '' : 's'}`; return cat === 'Accessories' ? `Goes with about ${n} ${o}` : `Unlocks about ${n} ${isNew ? 'new ' : ''}${o}`; };

export interface Gap { key: string; title: string; reason: string; name: string; cat: Cat; img: string; tone?: Tone }
const GAPS: (Gap & { missing: (l: Piece[]) => boolean })[] = [
  { key: 'chinos', title: 'A light neutral bottom', reason: 'All your bottoms are blue or green. Something cream works with every top you own.', name: 'Cream wide-leg trousers', cat: 'Bottoms', img: 'chinos', tone: 'cream', missing: l => !inCat(l, 'Bottoms').some(p => p.tone && NEUTRAL.includes(p.tone)) },
  { key: 'boots', title: 'Boots for wet days', reason: 'You only have sneakers and loafers, and neither suits rain or snow.', name: 'Black leather ankle boots', cat: 'Shoes', img: 'boots', tone: 'black', missing: l => !inCat(l, 'Shoes').some(p => /boot/i.test(p.name)) },
  { key: 'turtleneck', title: 'A thin layering knit', reason: 'Something fine to wear under your coat and jacket on cold days.', name: 'Grey merino turtleneck', cat: 'Tops', img: 'turtleneck', tone: 'grey', missing: l => !inCat(l, 'Tops').some(p => /turtleneck|thermal|base/i.test(p.name)) },
  { key: 'tote', title: 'An everyday bag', reason: 'Your only accessory is a scarf. A plain bag goes with every outfit.', name: 'Canvas tote', cat: 'Accessories', img: 'tote', missing: l => { const a = inCat(l, 'Accessories'); return a.length < 2 || !a.some(p => /bag|tote/i.test(p.name)); } },
  { key: 'jacket', title: 'A second layer', reason: 'One coat covers winter but nothing in between.', name: 'Light jacket', cat: 'Outerwear', img: 'jacket', missing: l => inCat(l, 'Outerwear').length < 2 },
];
/** The written reasons describe the sample closet, so swap in a neutral one when a closet no longer matches them. */
function honest(g: Gap, l: Piece[]): string {
  const bottoms = inCat(l, 'Bottoms'), shoes = inCat(l, 'Shoes'), extras = inCat(l, 'Accessories'), outer = inCat(l, 'Outerwear');
  if (g.key === 'chinos' && !(bottoms.length && bottoms.every(p => p.tone && FAMILY[p.tone] !== 'Neutrals'))) return 'Nothing here is marked as a neutral bottom yet. Something cream works with most tops.';
  if (g.key === 'boots' && !(['sneaker', 'loafer'].every(k => shoes.some(p => p.name.toLowerCase().includes(k))) && shoes.every(p => /sneaker|loafer/i.test(p.name)))) return 'You have no boots yet for rain or snow.';
  if (g.key === 'turtleneck' && !outer.length) return 'Something fine to wear under other layers on cold days.';
  if (g.key === 'tote' && !(extras.length === 1 && /scarf/i.test(extras[0].name))) return extras.some(p => /bag|tote/i.test(p.name)) ? 'You have very few accessories. Another plain bag goes with every outfit.' : 'You have no bag here yet. A plain one goes with every outfit.';
  if (g.key === 'jacket' && !(outer.length && /coat/i.test(outer[0].name))) return outer.length ? 'You only have one outer layer for every kind of weather.' : 'You have no outer layer yet.';
  return g.reason;
}
export const findGaps = (pieces: Piece[], wishes: Wish[], hidden: string[]): Gap[] =>
  GAPS.filter(g => !hidden.includes(g.key) && !wishes.some(w => w.gap === g.key) && g.missing(pieces)).slice(0, 3).map(g => ({ ...g, reason: honest(g, pieces) }));
export const gapTone = (key?: string) => GAPS.find(g => g.key === key)?.tone;

export type Sort = 'recent' | 'most' | 'forgotten' | 'cost';
export const sorters: Record<Sort, (a: Piece, b: Piece) => number> = {
  recent: (a, b) => (daysSince(a) === daysSince(b) ? 0 : daysSince(a) - daysSince(b)),
  most: (a, b) => b.wears.length - a.wears.length,
  forgotten: (a, b) => (daysSince(a) === daysSince(b) ? 0 : daysSince(b) - daysSince(a)),
  cost: (a, b) => { const x = costPerWear(a), y = costPerWear(b); return x === y ? 0 : x === null ? 1 : y === null ? -1 : x - y; },
};
