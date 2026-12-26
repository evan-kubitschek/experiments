export const CATS = ['Tops', 'Bottoms', 'Outerwear', 'Shoes', 'Accessories'] as const;
export type Cat = (typeof CATS)[number];
export const TONES = ['indigo', 'navy', 'blue', 'denim', 'cream', 'white', 'charcoal', 'brown', 'sage', 'olive', 'grey', 'black', 'camel'] as const;
export type Tone = (typeof TONES)[number];
export interface Piece { id: string; name: string; cat: Cat; img: string; wears: string[]; brand?: string; price?: number | null; bought?: string; size?: string; material?: string; tone?: Tone }
export interface Outfit { id: string; name: string; pieces: string[]; wears: string[]; created: string }
export interface Prefs { piece: Record<string, number>; pair: Record<string, number>; choices: number }
export interface Wish { id: string; name: string; cat: Cat; brand?: string; price?: number | null; link?: string; note?: string; img: string; added: string; gap?: string }
