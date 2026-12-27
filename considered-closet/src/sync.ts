import { noWeather, sampleOutfits, samplePieces, samplePrefs, sampleWishes, tidyHidden, tidyLetGo, tidyOutfits, tidyPieces, tidyPlan, tidyPrefs, tidyWeather, tidyWishes } from './sample';
import type { LetGo, Outfit, Piece, Plan, Prefs, Weather, Wish } from './types';

/** Sync for the private claude.ai page. Each piece, outfit and wish is one document, so two devices rarely touch the
 *  same one. `base` is the last cloud copy this device saw: comparing against it tells a change made here from one made
 *  elsewhere, including changes made offline. */
export interface Closet { pieces: Piece[]; outfits: Outfit[]; wishes: Wish[]; prefs: Prefs; hidden: string[]; plan: Plan; letgo: LetGo; weather: Weather }
export const freshCloset = (): Closet => ({ pieces: samplePieces(), outfits: sampleOutfits(), wishes: sampleWishes(), prefs: samplePrefs(), hidden: [], plan: {}, letgo: { log: {}, keep: {} }, weather: noWeather() });
type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type Doc = { [k: string]: Json };
export type Docs = Record<string, Doc>;
export type SyncState = 'opening' | 'synced' | 'saving' | 'late' | 'local' | 'full' | 'photo' | 'failed' | 'lost';

interface Snap { id: string; data(): unknown; metadata: { hasPendingWrites: boolean } }
export interface Db {
  doc(path: string): { set(v: object): Promise<void>; delete(): Promise<void> };
  collection(path: string): { onSnapshot(next: (s: { docs: Snap[]; metadata: { fromCache: boolean } }) => void, error: (e: unknown) => void): () => void };
}
export interface Assets { upload(b: Blob): Promise<{ id: string }>; delete(id: string): Promise<unknown> }

const KINDS = ['pieces', 'outfits', 'wishes', 'state'] as const, BLOB = '/_blob/';
const canon = (v: unknown): string => JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x)) ?? '';
const same = (a: unknown, b: unknown) => canon(a) === canon(b);
const isObj = (v: unknown): v is Doc => !!v && typeof v === 'object' && !Array.isArray(v);

export function toDocs(c: Closet): Docs {
  const d: Record<string, unknown> = {};
  for (const k of ['pieces', 'outfits', 'wishes'] as const) for (const x of c[k]) d[`${k}/${x.id}`] = x;
  d['state/prefs'] = c.prefs; d['state/hidden'] = { keys: c.hidden }; d['state/plan'] = c.plan; d['state/letgo'] = c.letgo; d['state/weather'] = c.weather;
  return JSON.parse(JSON.stringify(d));
}
/** Newest first, then the samples in their own order, as the app itself adds them. */
const made = (id: string) => (/^p[0-9a-z]{9,13}$/.test(id) ? parseInt(id.slice(1, 9), 36) : 0);
const ordered = <T extends { id: string }>(l: T[], samples: T[]) => { const at = (x: T) => samples.findIndex(s => s.id === x.id); return l.sort((a, b) => made(b.id) - made(a.id) || at(a) - at(b) || (a.id < b.id ? -1 : 1)); };
export function fromDocs(d: Docs): Closet {
  const of = (k: string) => Object.entries(d).filter(([p]) => p.startsWith(`${k}/`)).map(([p, v]) => ({ ...v, id: p.slice(k.length + 1) }));
  return {
    pieces: ordered(tidyPieces(of('pieces')), samplePieces()), outfits: ordered(tidyOutfits(of('outfits')), sampleOutfits()), wishes: ordered(tidyWishes(of('wishes')), sampleWishes()),
    prefs: tidyPrefs(d['state/prefs'] ?? {}), hidden: tidyHidden(d['state/hidden']?.keys),
    plan: tidyPlan(d['state/plan']), letgo: tidyLetGo(d['state/letgo']), weather: tidyWeather(d['state/weather']),
  };
}
/** Has anyone changed the sample closet? Sample dates move with the calendar, so dates don't count. */
const undated = (d: Docs) => canon(d).replace(/\d{4}-\d{2}-\d{2}/g, 'D');
export const edited = (mine: Docs) => undated(mine) !== undated(toDocs(freshCloset()));

function merge3(b: Json | undefined, m: Json | undefined, t: Json | undefined, add: boolean): Json | undefined {
  if (same(m, t) || same(b, t)) return m;
  if (same(b, m)) return t;
  if (Array.isArray(m) && Array.isArray(t)) { const had = (Array.isArray(b) ? b : []); return [...t.filter(x => m.includes(x) || !had.includes(x)), ...m.filter(x => !had.includes(x) && !t.includes(x))]; }
  if (isObj(m) && isObj(t)) {
    const o: Doc = {}; for (const k of new Set([...Object.keys(t), ...Object.keys(m)])) { const v = merge3(isObj(b) ? b[k] : undefined, m[k], t[k], add); if (v !== undefined) o[k] = v; } return o;
  }
  if (add && typeof m === 'number' && typeof t === 'number') return t + m - (typeof b === 'number' ? b : 0);   // both devices taught the stylist
  return m === undefined ? t : m;
}
/** Combine this device's closet with the cloud's. With no base this device has never synced: the cloud wins, plus anything added here. */
export function mergeDocs(base: Docs | null, mine: Docs, theirs: Docs): Docs {
  const out: Docs = {}, filled = base ? toDocs(fromDocs(base)) : {};     // the base as this version of the app reads it: gaps it fills are not edits
  for (const p of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
    const m = mine[p], t = theirs[p], b = base?.[p];
    let v: Doc | undefined;
    if (!base) v = t ?? (made(p.slice(p.indexOf('/') + 1)) ? m : undefined);
    else if (m && t && p === 'state/weather') v = Number(m.at) >= Number(t.at) ? m : t;     // the newer forecast, whole
    else if (m && t) v = merge3(b, m, t, p === 'state/prefs') as Doc;
    else if (!m) v = b && same(b, t) ? undefined : t;     // removed here, unless it changed elsewhere since
    else v = b && (same(b, m) || same(filled[p], m)) ? undefined : m;             // removed elsewhere, unless it changed here since
    if (v) out[p] = v;
  }
  return out;
}

/** Fields in the cloud that this version doesn't know stay there. A page left open on an older version must not erase what a newer one added. */
export function keepUnknown(merged: Docs, cloud: Docs): Docs {
  const known = toDocs(fromDocs(cloud)), out = { ...merged };
  for (const p of Object.keys(cloud)) if (merged[p] && known[p]) { const extra = Object.entries(cloud[p]).filter(([k]) => !(k in known[p]) && !(k in merged[p])); if (extra.length) out[p] = { ...merged[p], ...Object.fromEntries(extra) }; }
  return out;
}

const toBlob = (url: string) => { const [head, body] = url.split(','), raw = atob(body); return new Blob([Uint8Array.from(raw, c => c.charCodeAt(0))], { type: head.slice(5).split(';')[0] }); };
const blobs = (d: unknown) => [...canon(d ?? null).matchAll(/"\/_blob\/([\w-]+)"/g)].map(m => m[1]);
const dataUrl = (d?: Doc) => [d?.img, (d?.photo as Doc | undefined)?.orig, (d?.photo as Doc | undefined)?.cut].find(x => typeof x === 'string' && x.startsWith('data:')) as string | undefined;
const code = (e: unknown) => (e as { code?: string } | null)?.code ?? '';

export interface Host {
  use(name: 'db' | 'assets'): Promise<unknown>;
  get(): Closet;
  apply(c: Closet): void;
  swapPhoto(from: string, to: string): void;
  base: Docs | null;
  saveBase(b: Docs): void;
  status(s: SyncState): void;
  waits?: { change: number; late: number; retry: number };
}
export function startSync(h: Host) {
  const waits = h.waits ?? { change: 600, late: 10000, retry: 5000 };
  let base = h.base, db: Db | null = null, assets: Assets | null = null, stopped = false, busy = false, again = false, tries = 0, timer = 0;
  const cloud: Docs = {}, ready = new Set<string>(), offs: (() => void)[] = [], refused = new Map<string, string>();
  const say = (s: SyncState) => { if (!stopped) h.status(s); };
  const soon = (ms: number) => { clearTimeout(timer); timer = setTimeout(run, ms) as unknown as number; };
  const late = setTimeout(() => say('late'), waits.late);
  const drop = (p: string, v?: Doc) => { for (const d of [cloud, base!]) if (v) d[p] = v; else delete d[p]; };

  /** One merge and at most one write. Returns true while there is more to write. */
  async function pass(): Promise<boolean> {
    if (!db || ready.size < KINDS.length) return false;
    const mine = toDocs(h.get()), empty = !Object.keys(cloud).length;
    if (empty && !edited(mine)) { say('synced'); return false; }        // never save the sample closet by itself
    const next = fromDocs(empty ? mine : mergeDocs(base, mine, cloud)), plain = toDocs(next), merged = keepUnknown(plain, cloud);
    if (!same(plain, mine)) h.apply(next);
    base = { ...cloud }; h.saveBase(base);
    const todo = [...new Set([...Object.keys(merged), ...Object.keys(cloud)])].filter(p => !same(merged[p], cloud[p]) && refused.get(p) !== canon(merged[p]))
      .sort((a, b) => KINDS.findIndex(k => a.startsWith(k)) - KINDS.findIndex(k => b.startsWith(k)));
    const p = todo.find(x => assets || !dataUrl(merged[x]));
    if (!p) { say(todo.length ? 'photo' : refused.size ? 'failed' : 'synced'); return false; }
    say('saving');
    const v = merged[p], old = blobs(cloud[p]), url = dataUrl(v);
    try {
      if (v && url) { h.swapPhoto(url, BLOB + (await assets!.upload(toBlob(url))).id); }
      else { await (v ? db.doc(p).set(v) : db.doc(p).delete()); drop(p, v); refused.delete(p); }
      if (old.length) { const used = new Set(blobs([cloud, toDocs(h.get())])); for (const id of old) if (!used.has(id)) assets?.delete(id).catch(() => {}); }     // photos nothing points to any more
      tries = 0; return true;
    } catch (e) {
      const c = code(e);
      if (c === 'quota_exceeded') { say('full'); return false; }
      if (c === 'invalid_argument' || c === 'unsupported_type') { refused.set(p, canon(v)); return true; }
      if (['revoked', 'not_granted', 'capability_disabled', 'capability_removed'].includes(c)) { say('lost'); return false; }
      say('late'); soon(Math.min(60000, waits.retry * 2 ** tries++) * (1 + Math.random() / 4)); return false;
    }
  }
  async function run() {
    clearTimeout(timer); if (busy) { again = true; return; }
    busy = true;
    try { do again = false; while (!stopped && ((await pass()) || again)); } finally { busy = false; }
  }

  h.use('assets').catch(() => null).then(a => { assets = a as Assets | null; if (assets) run(); });
  h.use('db').catch(() => null).then(d => {
    if (stopped) return; db = d as Db | null;
    if (!db) { clearTimeout(late); return say('local'); }
    for (const k of KINDS) offs.push(db.collection(k).onSnapshot(s => {
      if (s.metadata.fromCache) return;                                 // an unconfirmed copy proves nothing
      const seen = new Set<string>();
      for (const x of s.docs) { const p = `${k}/${x.id}`; seen.add(p); if (!x.metadata.hasPendingWrites) cloud[p] = JSON.parse(JSON.stringify(x.data())); }
      for (const p of Object.keys(cloud)) if (p.startsWith(`${k}/`) && !seen.has(p)) delete cloud[p];
      ready.add(k); if (ready.size === KINDS.length) { clearTimeout(late); run(); }
    }, () => { clearTimeout(late); stop('lost'); }));
  });
  function stop(s?: SyncState) { if (s) say(s); stopped = true; clearTimeout(timer); clearTimeout(late); offs.forEach(f => f()); }
  return { changed: () => { if (!stopped) soon(waits.change); }, flush: () => { if (!stopped) run(); }, stop: () => stop() };
}
