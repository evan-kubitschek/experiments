import { useEffect, useRef, useState } from 'react';
import { TONES, type Piece, type Tone } from './types';

// ---- dates: always the local calendar day ----
export const iso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const parseDay = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const daysAgo = (n: number) => { const d = new Date(); return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() - n)); };
export const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(parseDay(s)) === s;
export const longDate = (s: string) => parseDay(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
export const shortDate = (s: string) => parseDay(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
export const sinceDay = (s: string) => Math.round((parseDay(iso()).getTime() - parseDay(s).getTime()) / 864e5);

// ---- pieces ----
type Worn = Pick<Piece, 'wears'>;
export const daysSince = (p: Worn) => (p.wears.length ? sinceDay(p.wears[0]) : Infinity);
export const resting = (p: Worn) => daysSince(p) >= 90;
export const lastLabel = (p: Worn) => {
  const d = daysSince(p);
  if (d === Infinity) return 'Never worn';
  if (d <= 0) return 'Worn today';
  if (d === 1) return 'Worn yesterday';
  return d < 60 ? `Worn ${d} days ago` : `Worn ${Math.round(d / 30)} months ago`;
};
export const costPerWear = (p: Piece) => (p.price == null ? null : p.price / Math.max(1, p.wears.length));
export const fade = (p: Worn) => { const d = daysSince(p); return d === Infinity ? 1 : Math.min(1, Math.max(0, (d - 3) / 117)); };
export const withWear = (wears: string[], day: string) => (!isDay(day) || day > iso() ? wears : [...new Set([day, ...wears])].sort().reverse());
export const lovedCount = (p: Worn) => p.wears.filter(w => sinceDay(w) <= 90).length;

export const money = (n: number) => { const d = Math.abs(n) < 100 ? 2 : 0; return n.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: d, maximumFractionDigits: d }); };
export const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const newId = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
export const price = (v: string) => { const n = Number(v); return v.trim() === '' || !Number.isFinite(n) || n < 0 ? null : Math.round(n * 100) / 100; };
export const art = (id: string) => `closet/${id}.webp`;
export const src = (img: string) => (img.startsWith('data:image/') || /^\/_blob\/[\w-]+$/.test(img) ? img : import.meta.env.BASE_URL + img);
export const webLink = (v?: string) => { try { const u = new URL(v ?? ''); return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : ''; } catch { return ''; } };
/** Pieces you add have no color field, so read one from the name when it is there ("Grey merino turtleneck"). */
export const toneFrom = (name: string): Tone | undefined => { const w = name.toLowerCase().replace(/\bgray\b/g, 'grey').split(/[^a-z]+/); return TONES.find(t => w.includes(t)); };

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

export async function readPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const im = new Image(); im.src = url; await im.decode();
    const c = document.createElement('canvas'); c.width = 600; c.height = 800;
    const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, 600, 800);
    const k = Math.min(600 * .84 / im.naturalWidth, 800 * .84 / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k;
    g.imageSmoothingQuality = 'high'; g.drawImage(im, (600 - w) / 2, (800 - h) / 2, w, h);
    return c.toDataURL('image/jpeg', .8);
  } finally { URL.revokeObjectURL(url); }
}
