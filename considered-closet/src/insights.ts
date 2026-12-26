import { addDays, costPerWear, daysSince, iso, parseDay, sinceDay } from './lib';
import type { LetGo, Outfit, Piece, Wish } from './types';

const sum = (l: number[]) => l.reduce((a, b) => a + b, 0), priced = (l: Piece[]) => l.filter(p => p.price != null);
export function spending(pieces: Piece[], letgo: LetGo, year = iso().slice(0, 4)) {
  const p = priced(pieces), worn = p.filter(x => x.wears.length), wears = sum(p.map(x => x.wears.length)), by = (l: Piece[], up: number) => [...l].sort((a, b) => up * (costPerWear(a)! - costPerWear(b)!)).slice(0, 3);
  return {
    year: sum([...p, ...Object.values(letgo.log)].filter(x => x.bought?.startsWith(year)).map(x => x.price ?? 0)), value: sum(p.map(x => x.price!)), resting: sum(p.filter(x => daysSince(x) >= 90).map(x => x.price!)),
    average: wears ? sum(p.map(x => x.price!)) / wears : null, best: by(worn, 1), costliest: by(p, -1),
  };
}
export const toLetGo = (pieces: Piece[], letgo: LetGo) => pieces.filter(p => !((letgo.keep[p.id] ?? '') > iso()) && (p.wears.length ? daysSince(p) >= 365 : !!p.bought && sinceDay(p.bought) >= 365));
export const goneIn = (letgo: LetGo, year = iso().slice(0, 4)) => Object.values(letgo.log).filter(g => g.date.startsWith(year)).length;

/** Whole percentages that always add up to 100. */
export function percents(n: number[]): number[] {
  const all = sum(n); if (!all) return n.map(() => 0);
  const raw = n.map(x => x / all * 100), out = raw.map(Math.floor); raw.map((x, i) => [x - out[i], i]).sort((a, b) => b[0] - a[0]).slice(0, 100 - sum(out)).forEach(([, i]) => out[i]++); return out;
}
export function review(pieces: Piece[], outfits: Outfit[], year = iso().slice(0, 4)) {
  const n = (l: string[]) => l.filter(d => d.startsWith(year)).length, counts = pieces.map(p => [p, n(p.wears)] as const).filter(c => c[1]).sort((a, b) => b[1] - a[1]);
  const colors = new Map<string, number>(); for (const [p, c] of counts) colors.set(p.color ?? 'No color', (colors.get(p.color ?? 'No color') ?? 0) + c);
  const sorted = [...colors].sort((a, b) => b[1] - a[1]), rest = sum(sorted.slice(6).map(c => c[1])), mix = [...sorted.slice(0, 6), ...(rest ? [['Other', rest] as [string, number]] : [])], pc = percents(mix.map(m => m[1]));
  const months = Array.from({ length: 12 }, (_, m) => sum(pieces.map(p => p.wears.filter(d => d.startsWith(`${year}-${String(m + 1).padStart(2, '0')}`)).length))), top = Math.max(...months);
  const outfit = outfits.map(o => [o, n(o.wears)] as const).filter(o => o[1]).sort((a, b) => b[1] - a[1])[0];
  return { wears: sum(counts.map(c => c[1])), worn: counts.length, of: pieces.length, colors: mix.map(([name], i) => ({ name, pct: pc[i] })), busiest: top ? { month: months.indexOf(top), wears: top } : null, outfit: outfit ? { name: outfit[0].name, wears: outfit[1] } : null, top: counts.slice(0, 3) };
}

const monday = (s: string) => addDays(s, -((parseDay(s).getDay() + 6) % 7));
export const GROUPS = [['Every week', 9], ['Most weeks', 5], ['Now and then', 1]] as const;
export function streaks(pieces: Piece[], today = iso()) {
  const now = monday(today), weeks = Array.from({ length: 12 }, (_, i) => addDays(now, (i - 11) * 7));
  const rows = pieces.map(p => {
    const all = new Set(p.wears.map(monday)), on = weeks.map(w => all.has(w));
    let run = 0; for (let w = all.has(now) ? now : addDays(now, -7); all.has(w); w = addDays(w, -7)) run++;      // this week may not be over yet
    return { piece: p, on, weeks: on.filter(Boolean).length, run };
  }).filter(r => r.weeks).sort((a, b) => b.weeks - a.weeks || b.run - a.run);
  return { weeks, groups: GROUPS.map(([name, min], i) => ({ name, rows: rows.filter(r => r.weeks >= min && r.weeks < (GROUPS[i - 1]?.[1] ?? 13)) })) };
}
export const wearsOn = (pieces: Piece[], day: string) => sum(pieces.map(p => p.wears.filter(d => d === day).length));
export const EARN = 20;
export const earned = (w: Wish, pieces: Piece[]) => Math.min(EARN, Math.max(0, sum(pieces.map(p => p.wears.filter(d => d >= w.added).length)) - (w.had ?? 0)));
