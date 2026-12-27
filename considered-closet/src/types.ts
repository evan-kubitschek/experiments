export const CATS = ['Tops', 'Bottoms', 'Outerwear', 'Shoes', 'Accessories'] as const;
export type Cat = (typeof CATS)[number];
export const TYPES: Record<Cat, readonly string[]> = {
  Tops: ['Shirt', 'Tee', 'Blouse', 'Sweater', 'Cardigan', 'Hoodie', 'Tank'], Bottoms: ['Trousers', 'Jeans', 'Skirt', 'Shorts', 'Leggings'], Outerwear: ['Coat', 'Jacket', 'Blazer', 'Vest', 'Raincoat'],
  Shoes: ['Sneakers', 'Loafers', 'Boots', 'Sandals', 'Flats', 'Heels'], Accessories: ['Scarf', 'Bag', 'Hat', 'Belt', 'Jewelry'],
};
export const PATTERNS = ['Solid', 'Stripes', 'Check', 'Dots', 'Floral', 'Print'] as const;
export const OCCASIONS = ['Work', 'Weekend', 'Dinner', 'Gym'] as const;
export type Occasion = (typeof OCCASIONS)[number];
export const SEASONS = ['Spring', 'Summer', 'Fall', 'Winter'] as const;
export type Season = (typeof SEASONS)[number];
export const PALETTE = {
  Blues: { Indigo: '#3a4a8c', Navy: '#1f2d55', Blue: '#4f7fc0', Denim: '#5f7f9f', 'Pale blue': '#a9c6e2' },
  Neutrals: { White: '#f3f0e8', Cream: '#e6d8ba', Grey: '#9a9b9d', Charcoal: '#45474c', Black: '#1d1e22' },
  Greens: { Sage: '#93a87b', Olive: '#6e7038', Forest: '#2f5540' },
  Warms: { Camel: '#c39a62', Brown: '#6f4a32', Rust: '#b1552f', Burgundy: '#6e2436', Pink: '#dba6a5', Yellow: '#e0bb4c' },
} as const;
export type Family = keyof typeof PALETTE;
export const HEX: Record<string, string> = Object.assign({}, ...Object.values(PALETTE));
export const COLORS = Object.keys(HEX);
export const FAMILY = Object.fromEntries(Object.entries(PALETTE).flatMap(([f, l]) => Object.keys(l).map(c => [c, f]))) as Record<string, Family>;
/** `orig` is the photo as taken, `cut` the cutout, `art` the watercolor. `img` on the piece is whichever is showing. */
export interface Photo { orig?: string; cut?: string; art?: string; paint?: 'requested' | 'ready' | 'failed' }
export interface Piece { id: string; name: string; cat: Cat; img: string; wears: string[]; brand?: string; price?: number | null; bought?: string; size?: string; material?: string; color?: string; type?: string; pattern?: string; occasions?: Occasion[]; seasons?: Season[]; photo?: Photo }
/** `look` is the outfit painted on the owner's watercolor figure. */
export interface Outfit { id: string; name: string; pieces: string[]; wears: string[]; created: string; look?: { img?: string; paint: 'requested' | 'ready' | 'failed' } }
export interface Prefs { piece: Record<string, number>; pair: Record<string, number>; choices: number }
/** `had` is how many wears were already logged for the day it was saved, so only later ones count toward earning it. */
export interface Wish { id: string; name: string; cat: Cat; brand?: string; price?: number | null; target?: number | null; link?: string; note?: string; img: string; added: string; had?: number; gap?: string }
/** Planned pieces by day, joined with "|". */
export type Plan = Record<string, string>;
export interface Gone { name: string; how: 'Donated' | 'Sold'; date: string; price?: number | null; bought?: string }
export interface LetGo { log: Record<string, Gone>; keep: Record<string, string> }
export const SKIES = ['clear', 'partly', 'cloudy', 'fog', 'rain', 'snow', 'storm'] as const;
export type Sky = (typeof SKIES)[number];
/** Temperatures are always kept in Fahrenheit; `unit` is only how they are shown. */
export interface Day { date: string; hi: number; lo: number; rain: number; sky: Sky }
export interface Weather { place: string; lat?: number; lon?: number; now?: number | null; days: Day[]; at: number; source: '' | 'open-meteo' | 'claude' | 'you'; links?: string[]; unit: 'F' | 'C' }
