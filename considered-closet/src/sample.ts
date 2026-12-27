import { art, daysAgo, isDay } from './lib';
import { learn } from './stylist';
import { CATS, COLORS, OCCASIONS, PATTERNS, SEASONS, SKIES, TYPES, type Cat, type Gone, type LetGo, type Occasion, type Outfit, type Photo, type Piece, type Plan, type Prefs, type Season, type Weather, type Wish } from './types';

type Row = [id: string, name: string, cat: Cat, color: string, brand: string, price: number, size: string, material: string, bought: number, worn: number[]];
const ROWS: Row[] = [
  ['shirt', 'Indigo linen shirt', 'Tops', 'Indigo', 'Hollis & Reed', 68, 'M', 'Linen', 420, [3, 10, 17, 24, 40, 55, 70, 95, 120, 150, 200, 230, 260, 300]],
  ['sweater', 'Oatmeal knit sweater', 'Tops', 'Cream', 'Fieldhouse Knit', 145, 'M', 'Wool and alpaca', 760, [1, 6, 9, 14, 20, 27, 33, 41, 60, 300, 330, 350]],
  ['coat', 'Charcoal wool coat', 'Outerwear', 'Charcoal', 'Norrow', 320, 'S', 'Wool', 1100, [1, 2, 5, 8, 12, 16, 20, 23, 340, 355]],
  ['cardigan', 'Sage cardigan', 'Tops', 'Sage', 'Mira Studio', 89, 'M', 'Merino', 300, [140, 200, 260]],
  ['tee', 'White cotton tee', 'Tops', 'White', 'Basic Goods', 22, 'M', 'Cotton', 380, [2, 5, 8, 12, 15, 19, 22, 26, 30, 45, 60, 75, 90, 110, 130, 160, 190, 220]],
  ['trousers', 'Wide navy trousers', 'Bottoms', 'Navy', 'Hollis & Reed', 95, '28', 'Cotton twill', 200, [7, 21, 35, 49, 80, 110]],
  ['skirt', 'Olive pleated skirt', 'Bottoms', 'Olive', 'Atelier Sen', 120, 'S', 'Polyester', 400, [210, 240]],
  ['jeans', 'Light wash jeans', 'Bottoms', 'Pale blue', 'Old Mill Denim', 110, '28', 'Denim', 900, [4, 11, 13, 18, 25, 32, 46, 52, 67, 88]],
  ['jacket', 'Denim chore jacket', 'Outerwear', 'Denim', 'Workroom', 135, 'M', 'Denim', 500, [100, 160, 180, 200]],
  ['sneakers', 'Canvas sneakers', 'Shoes', 'White', 'Courtline', 70, '39', 'Canvas', 600, [2, 4, 9, 16, 23, 37, 58, 72, 85, 100]],
  ['loafers', 'Leather loafers', 'Shoes', 'Brown', 'Becket', 210, '39', 'Leather', 350, [60, 130]],
  ['scarf', 'Pale blue silk scarf', 'Accessories', 'Pale blue', 'Kaze', 85, 'One size', 'Silk', 150, []],
];
const TAGS: Record<string, [Occasion[], Season[]]> = {
  shirt: [['Work', 'Dinner'], []], sweater: [['Weekend'], ['Fall', 'Winter']], coat: [[], ['Fall', 'Winter']], cardigan: [['Work', 'Weekend'], []], tee: [['Weekend', 'Gym'], []], trousers: [['Work', 'Dinner'], []],
  skirt: [['Work', 'Dinner'], ['Spring', 'Summer']], jeans: [['Weekend'], []], jacket: [['Weekend'], []], sneakers: [['Weekend', 'Gym'], []], loafers: [['Work', 'Dinner'], []], scarf: [[], []],
};
const TYPE_OF: Record<string, string> = { shirt: 'Shirt', sweater: 'Sweater', coat: 'Coat', cardigan: 'Cardigan', tee: 'Tee', trousers: 'Trousers', skirt: 'Skirt', jeans: 'Jeans', jacket: 'Jacket', sneakers: 'Sneakers', loafers: 'Loafers', scarf: 'Scarf' };
export const samplePieces = (): Piece[] => ROWS.map(([id, name, cat, color, brand, price, size, material, bought, worn]) => ({ id, name, cat, img: art(id), wears: worn.map(daysAgo), brand, price, bought: daysAgo(bought), size, material, color, type: TYPE_OF[id], pattern: 'Solid', occasions: TAGS[id][0], seasons: TAGS[id][1] }));
export const sampleOutfits = (): Outfit[] => ([['easy-sunday', 'Easy Sunday', ['tee', 'jeans', 'sneakers'], [4, 18, 25, 46]], ['office-blue', 'Office blue', ['shirt', 'trousers', 'loafers'], [130]], ['cold-walk', 'Cold walk', ['sweater', 'jeans', 'coat', 'sneakers'], [9, 16, 23]]] as [string, string, string[], number[]][])
  .map(([id, name, pieces, worn]) => ({ id, name, pieces, wears: worn.map(daysAgo), created: daysAgo(Math.max(...worn)) }));
export const samplePrefs = (): Prefs => sampleOutfits().reduce((p, o) => learn(p, o.pieces, 2 + o.wears.length), { piece: {}, pair: {}, choices: 0 } as Prefs);
export const sampleWishes = (): Wish[] => [
  { id: 'wish-turtleneck', name: 'Grey merino turtleneck', cat: 'Tops', brand: 'Fieldhouse Knit', price: 120, target: 95, note: 'To wear under the wool coat', img: art('turtleneck'), added: daysAgo(12), gap: 'turtleneck' },
  { id: 'wish-boots', name: 'Black leather ankle boots', cat: 'Shoes', brand: 'Becket', price: 240, target: 240, note: 'Wait for the January sale', img: art('boots'), added: daysAgo(5), gap: 'boots' },
];
export const CAT_ART: Record<Cat, string[]> = { Tops: ['tee', 'shirt', 'sweater', 'cardigan', 'turtleneck'], Bottoms: ['trousers', 'jeans', 'chinos', 'skirt'], Outerwear: ['coat', 'jacket'], Shoes: ['sneakers', 'loafers', 'boots'], Accessories: ['tote', 'scarf'] };
/** A painting for a piece with no photo: the one its name suggests, otherwise the first in its category. */
export const artFor = (name: string, cat: Cat) => {
  const n = name.toLowerCase(), hints: [RegExp, string][] = [[/turtleneck|roll ?neck/, 'turtleneck'], [/cardigan/, 'cardigan'], [/sweater|knit|jumper|hoodie/, 'sweater'], [/t-?shirt|\btee\b/, 'tee'], [/shirt|blouse/, 'shirt'], [/jean|denim pant/, 'jeans'], [/skirt/, 'skirt'], [/chino|cream|khaki/, 'chinos'], [/jacket|blazer/, 'jacket'], [/boot/, 'boots'], [/loafer|oxford|flat/, 'loafers'], [/scarf/, 'scarf']];
  return art(hints.find(([re, id]) => re.test(n) && CAT_ART[cat].includes(id))?.[1] ?? CAT_ART[cat][0]);
};

// ---- reading saved data back: keep what is usable, never overwrite an edit ----
const list = (v: unknown) => { if (!Array.isArray(v)) throw new Error('not a list'); return v.filter(x => x && typeof x === 'object' && typeof x.id === 'string'); };
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const cat = (v: unknown): Cat => (CATS.includes(v as Cat) ? v as Cat : 'Accessories');
export const tidyPieces = (v: unknown): Piece[] => {
  const base = new Map(samplePieces().map(p => [p.id, p]));
  return list(v).map(raw => {
    const s = base.get(raw.id), p = { ...raw, name: String(raw.name || s?.name || 'Unnamed'), cat: cat(raw.cat), wears: [...new Set(strings(raw.wears))].sort().reverse() } as Piece;
    if (typeof p.img !== 'string') p.img = s?.img ?? artFor(p.name, p.cat);
    const old = (p as { tone?: unknown }).tone; delete (p as { tone?: unknown }).tone;      // colors were lowercase tones once
    if (p.color === undefined && !s && typeof old === 'string') p.color = COLORS.find(c => c.toLowerCase() === old);
    if (p.color !== undefined && !COLORS.includes(p.color)) delete p.color;
    if (s) for (const k of ['brand', 'price', 'bought', 'size', 'material', 'color', 'type', 'pattern', 'occasions', 'seasons'] as const) if (p[k] === undefined) Object.assign(p, { [k]: s[k] });
    if (p.type && !TYPES[p.cat].includes(p.type)) p.type = '';
    if (p.pattern && !(PATTERNS as readonly string[]).includes(p.pattern)) p.pattern = '';
    p.occasions = OCCASIONS.filter(o => strings(p.occasions).includes(o)); p.seasons = SEASONS.filter(o => strings(p.seasons).includes(o));
    if (p.photo) { const f = p.photo as Photo; p.photo = Object.fromEntries(Object.entries(f).filter(([k, x]) => ['orig', 'cut', 'art', 'paint'].includes(k) && typeof x === 'string')); }
    return p;
  });
};
const look = (v: unknown): Pick<Outfit, 'look'> => { const l = v as Outfit['look'], img = typeof l?.img === 'string' && l.img.startsWith('/_blob/') ? { img: l.img } : {}; return l && ['requested', 'failed', ...('img' in img ? ['ready'] : [])].includes(l.paint) ? { look: { ...img, paint: l.paint } } : {}; };
export const tidyOutfits = (v: unknown): Outfit[] => list(v).map(o => ({ id: o.id, name: String(o.name ?? 'Outfit'), pieces: strings(o.pieces), wears: strings(o.wears).sort().reverse(), created: String(o.created ?? ''), ...look(o.look) }));
export const tidyWishes = (v: unknown): Wish[] => list(v).map(w => ({ ...w, name: String(w.name || 'Unnamed'), cat: cat(w.cat), img: typeof w.img === 'string' ? w.img : artFor(String(w.name), cat(w.cat)) }));
export const tidyPrefs = (v: unknown): Prefs => {
  const o = v as Partial<Prefs>, nums = (r: unknown) => Object.fromEntries(Object.entries(r ?? {}).filter(([, n]) => Number.isFinite(n))) as Record<string, number>;
  return { piece: nums(o.piece), pair: nums(o.pair), choices: Number(o.choices) || 0 };
};
export const tidyHidden = strings;
const rec = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.entries(v) : []);
export const tidyPlan = (v: unknown): Plan => Object.fromEntries(rec(v).filter(([d, x]) => isDay(d) && d >= daysAgo(14) && typeof x === 'string')) as Plan;
export const tidyLetGo = (v: unknown): LetGo => { const o = (v ?? {}) as Partial<LetGo>; return { log: Object.fromEntries(rec(o.log).filter(([, g]) => g && typeof (g as Gone).date === 'string')) as LetGo['log'], keep: Object.fromEntries(rec(o.keep).filter(([, d]) => typeof d === 'string')) as LetGo['keep'] }; };
export const noWeather = (): Weather => ({ place: '', days: [], at: 0, source: '', unit: 'F' });
export const tidyWeather = (v: unknown): Weather => {
  const o = (v ?? {}) as Partial<Weather>;
  return { ...noWeather(), ...o, place: String(o.place ?? ''), at: Number(o.at) || 0, unit: o.unit === 'C' ? 'C' : 'F', days: (Array.isArray(o.days) ? o.days : []).filter(d => d && isDay(String(d.date)) && [d.hi, d.lo, d.rain].every(Number.isFinite) && SKIES.includes(d.sky)) };
};
