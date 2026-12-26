import { useEffect, useRef, useState } from 'react';
import { COLORS, SEASONS, type Piece, type Season } from './types';

// ---- dates: always the local calendar day ----
export const iso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const parseDay = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const daysAgo = (n: number) => { const d = new Date(); return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() - n)); };
export const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(parseDay(s)) === s;
export const longDate = (s: string) => parseDay(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
export const shortDate = (s: string) => parseDay(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
export const addDays = (s: string, n: number) => { const d = parseDay(s); return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
/** Northern hemisphere, by month. */
export const seasonOf = (s = iso()): Season => SEASONS[Math.floor(((Number(s.slice(5, 7)) + 9) % 12) / 3)];
export const offSeason = (p: Pick<Piece, 'seasons'>, s = seasonOf()) => !!p.seasons?.length && p.seasons.length < 4 && !p.seasons.includes(s);
export const sinceDay = (s: string) => Math.round((parseDay(iso()).getTime() - parseDay(s).getTime()) / 864e5);

// ---- pieces ----
type Worn = Pick<Piece, 'wears'>;
export const daysSince = (p: Worn) => (p.wears.length ? sinceDay(p.wears[0]) : Infinity);
/** Pieces added here carry the time they were added in their id. */
const addedOn = (id = '') => { const t = parseInt(/^p([0-9a-z]{8})[0-9a-z]{1,5}$/.exec(id)?.[1] ?? '', 36); return t > 17e11 && t < Date.now() + 864e5 ? iso(new Date(t)) : ''; };
/** Days a piece has gone unworn. If it was never worn, that starts when it was bought or added, so a new piece starts in full color. */
export const idle = (p: Worn & { id?: string; bought?: string }) => { if (p.wears.length) return daysSince(p); const from = p.bought || addedOn(p.id); return from ? Math.max(0, sinceDay(from)) : Infinity; };
export const resting = (p: Worn & { id?: string; bought?: string }) => idle(p) >= 90;
export const lastLabel = (p: Worn) => {
  const d = daysSince(p);
  if (d === Infinity) return 'Never worn';
  if (d <= 0) return 'Worn today';
  if (d === 1) return 'Worn yesterday';
  return d < 60 ? `Worn ${d} days ago` : `Worn ${Math.round(d / 30)} months ago`;
};
export const costPerWear = (p: Piece) => (p.price == null ? null : p.price / Math.max(1, p.wears.length));
export const fade = (p: Worn & { id?: string; bought?: string }) => { const d = idle(p); return d === Infinity ? 1 : Math.min(1, Math.max(0, (d - 3) / 117)); };
export const withWear = (wears: string[], day: string) => (!isDay(day) || day > iso() ? wears : [...new Set([day, ...wears])].sort().reverse());
export const lovedCount = (p: Worn) => p.wears.filter(w => sinceDay(w) <= 90).length;

export const money = (n: number) => { const d = Math.abs(n) < 100 ? 2 : 0; return n.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: d, maximumFractionDigits: d }); };
export const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const newId = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
export const price = (v: string) => { const n = Number(v); return v.trim() === '' || !Number.isFinite(n) || n < 0 ? null : Math.round(n * 100) / 100; };
export const art = (id: string) => `closet/${id}.webp`;
export const src = (img: string) => (img.startsWith('data:image/') || /^\/_blob\/[\w-]+$/.test(img) ? img : import.meta.env.BASE_URL + img);
export const webLink = (v?: string) => { try { const u = new URL(v ?? ''); return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : ''; } catch { return ''; } };
const ALSO: Record<string, string> = { gray: 'Grey', ivory: 'Cream', oatmeal: 'Cream', beige: 'Camel', tan: 'Camel', khaki: 'Camel', wine: 'Burgundy', red: 'Burgundy', green: 'Forest', orange: 'Rust', mustard: 'Yellow' };
/** A color read from the name when it is there ("Grey merino turtleneck"). */
export const colorFrom = (name: string): string | undefined => {
  const w = ` ${name.toLowerCase().split(/[^a-z]+/).join(' ')} `;
  return [...COLORS].sort((a, b) => b.length - a.length).find(c => w.includes(` ${c.toLowerCase()} `)) ?? Object.entries(ALSO).find(([k]) => w.includes(` ${k} `))?.[1];
};

// ---- saving: localStorage when it works, memory when it does not ----
const memory = new Map<string, string>();
export function load<T>(key: string, fallback: T, tidy: (v: unknown) => T): T {
  let raw = memory.get(key) ?? null;
  if (raw === null) try { raw = localStorage.getItem(key); } catch { /* blocked: start fresh */ }
  if (raw === null) return fallback;
  try { return tidy(JSON.parse(raw)); } catch { return fallback; }
}
export function save(key: string, value: unknown): boolean {
  const raw = JSON.stringify(value);
  try { localStorage.setItem(key, raw); memory.delete(key); return true; } catch { memory.set(key, raw); return false; }
}
export function useSaved<T>(key: string, fallback: () => T, tidy: (v: unknown) => T, onSave: (key: string, ok: boolean) => void) {
  const [value, set] = useState<T>(() => load(key, fallback(), tidy));
  const rules = useRef({ tidy, onSave }); rules.current = { tidy, onSave };
  useEffect(() => { rules.current.onSave(key, save(key, value)); }, [key, value]);
  useEffect(() => {   // keep two open tabs in step
    const on = (e: StorageEvent) => { if (e.key === key && e.newValue) try { set(rules.current.tidy(JSON.parse(e.newValue))); } catch { /* ignore a broken write */ } };
    addEventListener('storage', on); return () => removeEventListener('storage', on);
  }, [key]);
  return [value, set] as const;
}

const onPaper = (im: CanvasImageSource, iw: number, ih: number, fill: number) => {
  const c = document.createElement('canvas'); c.width = 600; c.height = 800;
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, 600, 800);   // white disappears into the page
  const k = Math.min(600 * fill / iw, 800 * fill / ih), w = iw * k, h = ih * k;
  g.imageSmoothingQuality = 'high'; g.drawImage(im, (600 - w) / 2, (800 - h) / 2, w, h); return c.toDataURL('image/jpeg', .82);
};
interface Cutter { readPhoto(f: File, max: number): Promise<HTMLCanvasElement>; makeMask(c: HTMLCanvasElement, on: (p: number) => void): Promise<HTMLCanvasElement>; frame(c: HTMLCanvasElement, m: HTMLCanvasElement): HTMLCanvasElement | null }
/** Lifts the garment off its background, in this browser. Falls back to the whole photo if that can't be done. */
export async function readPhoto(file: File, on: (note: string) => void): Promise<{ img: string; orig: string; cut: boolean }> {
  const m = await import(/* @vite-ignore */ new URL('cutout/photo.js', document.baseURI).href) as Cutter, photo = await m.readPhoto(file, 1200), orig = photo.toDataURL('image/jpeg', .8);
  try {
    const f = m.frame(photo, await m.makeMask(photo, p => on(p < 1 ? `Getting the cutout tool ready, ${Math.round(p * 100)}%` : 'Removing the background')));
    if (f) {   // trim the empty margin, so long and wide pieces both fill the 3:4 paper
      const s = document.createElement('canvas'); s.width = s.height = 100; const g = s.getContext('2d', { willReadFrequently: true })!; g.drawImage(f, 0, 0, 100, 100);
      const a = g.getImageData(0, 0, 100, 100).data; let x0 = 100, y0 = 100, x1 = 0, y1 = 0;
      for (let i = 0; i < 1e4; i++) if (a[i * 4 + 3] > 20) { const x = i % 100, y = Math.floor(i / 100); x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }
      const t = document.createElement('canvas'), k = f.width / 100; t.width = (x1 - x0) * k; t.height = (y1 - y0) * k; t.getContext('2d')!.drawImage(f, -x0 * k, -y0 * k);
      return { img: onPaper(t, t.width, t.height, .86), orig, cut: true };
    }
  } catch { /* use the whole photo */ }
  return { img: onPaper(photo, photo.width, photo.height, .84), orig, cut: false };
}
