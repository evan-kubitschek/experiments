import { afterEach, describe, expect, it } from 'vitest';
import { daysAgo, withWear } from './lib';
import { samplePrefs } from './sample';
import { edited, freshCloset as fresh, fromDocs, mergeDocs, startSync, toDocs, type Closet, type Docs, type SyncState } from './sync';
import type { Piece } from './types';

const hat = (id: string, name = 'Hat', img = 'closet/tee.webp'): Piece => ({ id, name, cat: 'Accessories', img, wears: [] });
const A = 'pmjnaaaa1abcde', B = 'pmjnaaaa2abcde', wait = (ms = 60) => new Promise(r => setTimeout(r, ms)), copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

class Store {
  docs = new Map<string, object>(); files = new Set<string>(); subs = new Set<() => void>(); fail = ''; writes: string[] = []; n = 0; open = 0; most = 0;
  tell() { for (const f of [...this.subs]) f(); }
  use = async (name: string): Promise<unknown> => name === 'assets' ? {
    upload: async (b: Blob) => { expect(b.type).toBe('image/jpeg'); const id = `f${++this.n}`; this.files.add(id); return { id }; }, delete: async (id: string) => { this.files.delete(id); },
  } : {
    doc: (p: string) => ({ set: (v: object) => this.write(p, () => this.docs.set(p, copy(v))), delete: () => this.write(p, () => this.docs.delete(p)) }),
    collection: (k: string) => ({ onSnapshot: (next: (s: object) => void) => {
      next({ docs: [], metadata: { fromCache: true } });
      const f = () => next({ docs: [...this.docs].filter(([p]) => p.startsWith(`${k}/`)).map(([p, v]) => ({ id: p.slice(k.length + 1), data: () => Object.freeze(copy(v)), metadata: { hasPendingWrites: false } })), metadata: { fromCache: false } });
      this.subs.add(f); setTimeout(f, 1); return () => this.subs.delete(f);
    } }),
  };
  async write(p: string, f: () => void) { this.most = Math.max(this.most, ++this.open); await wait(0); this.open--; if (this.fail) throw { code: this.fail }; this.writes.push(p); f(); this.tell(); }
}
const live: { stop(): void }[] = []; afterEach(() => live.splice(0).forEach(d => d.stop()));
function device(store: Store, closet = fresh(), base: Docs | null = null) {
  const d = { closet, base, status: '' as SyncState, sync: null as unknown as ReturnType<typeof startSync>, stop() { d.sync.stop(); }, edit(f: (c: Closet) => Partial<Closet>) { d.closet = { ...d.closet, ...f(d.closet) }; d.sync.changed(); },
    start() { d.sync = startSync({ use: store.use, get: () => d.closet, apply: c => { d.closet = c; }, base: d.base, saveBase: b => { d.base = copy(b); }, status: s => { d.status = s; }, swapPhoto: (a, b) => { d.closet = { ...d.closet, pieces: d.closet.pieces.map(p => (p.img === a ? { ...p, img: b } : p.photo?.orig === a ? { ...p, photo: { ...p.photo, orig: b } } : p)) }; }, waits: { change: 5, late: 500, retry: 20 } }); live.push(d); return d; } };
  return d;
}
const wear = (id: string, day: string) => (c: Closet) => ({ pieces: c.pieces.map(p => (p.id === id ? { ...p, wears: withWear(p.wears, day) } : p)) });
const piece = (c: Closet, id: string) => c.pieces.find(p => p.id === id);

describe('merging', () => {
  it('round-trips the closet in order and spots real edits', () => {
    const c = fresh(); expect(fromDocs(toDocs(c))).toEqual(c); expect(edited(toDocs(c))).toBe(false);
    c.pieces = [hat(B), hat(A), ...c.pieces]; expect(fromDocs(toDocs(c)).pieces.map(p => p.id).slice(0, 3)).toEqual([B, A, 'shirt']); expect(edited(toDocs(c))).toBe(true);
  });
  it('keeps both sides of a conflict', () => {
    const base = toDocs(fresh()), m = copy(base), t = copy(base);
    m['pieces/tee'].wears = ['2026-02-02', '2026-01-01']; t['pieces/tee'].wears = ['2026-03-03', '2026-01-01']; base['pieces/tee'].wears = ['2026-01-01', '2025-12-01'];
    m['pieces/tee'].brand = 'Mine'; t['pieces/tee'].size = 'L'; m['pieces/tee'].price = 10; t['pieces/tee'].price = 20;
    (m['state/prefs'] as { choices: number }).choices += 2; (t['state/prefs'] as { choices: number }).choices += 3;
    delete m['pieces/coat']; delete t['pieces/skirt']; delete m['pieces/shirt']; t['pieces/shirt'].brand = 'Changed';
    const o = mergeDocs(base, m, t);
    expect(fromDocs(o).pieces.find(p => p.id === 'tee')).toMatchObject({ wears: ['2026-03-03', '2026-02-02', '2026-01-01'], brand: 'Mine', size: 'L', price: 10 });
    expect(o['state/prefs'].choices).toBe(samplePrefs().choices + 5); expect(o['pieces/coat']).toBeUndefined(); expect(o['pieces/skirt']).toBeUndefined(); expect(o['pieces/shirt'].brand).toBe('Changed');
  });
});
it('lets go of a piece removed elsewhere when this device only filled in new fields', () => {
  const base = toDocs(fresh()); for (const k of ['type', 'pattern']) { delete base['pieces/tee'][k]; delete base['pieces/coat'][k]; }
  const m = toDocs(fromDocs(base)), t = copy(base); expect(m['pieces/tee'].type).toBe('Tee'); m['pieces/coat'].brand = 'Mine'; delete t['pieces/tee']; delete t['pieces/coat'];
  const o = mergeDocs(base, m, t); expect(o['pieces/tee']).toBeUndefined(); expect(o['pieces/coat'].brand).toBe('Mine');
});
it('merges plans by day, let-go items by piece, and keeps the newer forecast whole', () => {
  const base = toDocs(fresh()), m = copy(base), t = copy(base), d = [0, 1].map(n => daysAgo(-n)), day = (hi: number) => [{ date: d[0], hi, lo: 1, rain: 0, sky: 'clear' }];
  m['state/plan'] = { [d[0]]: 'a|b' }; t['state/plan'] = { [d[0]]: 'c|d', [d[1]]: 'e' }; m['state/letgo'] = { log: {}, keep: { x: d[1] } }; t['state/letgo'] = { log: {}, keep: { y: d[1] } };
  Object.assign(m['state/weather'], { at: 1, days: day(50) }); Object.assign(t['state/weather'], { at: 2, days: day(60) });
  const c = fromDocs(mergeDocs(base, m, t)); expect(c.plan).toEqual({ [d[0]]: 'a|b', [d[1]]: 'e' }); expect(Object.keys(c.letgo.keep).sort()).toEqual(['x', 'y']); expect(c.weather.days).toEqual(day(60));
});
describe('two devices', () => {
  it('never saves an untouched sample closet, then uploads on the first change and reaches a new device', async () => {
    const s = new Store(), a = device(s).start(); await wait(); expect(s.writes).toEqual([]); expect(a.status).toBe('synced');
    a.edit(wear('scarf', '2026-01-05')); await wait(150); expect(s.docs.size).toBe(12 + 3 + 2 + 5); expect(s.most).toBe(1);
    const b = device(s).start(); await wait(); expect(b.closet).toEqual(a.closet); const n = s.writes.length;
    b.edit(c => ({ pieces: [hat(A), ...c.pieces] })); await wait(); expect(a.closet.pieces[0].id).toBe(A); expect(s.writes.length).toBe(n + 1);
    a.edit(c => ({ pieces: c.pieces.filter(p => p.id !== A) })); await wait(); expect(piece(b.closet, A)).toBeUndefined(); expect(s.writes.length).toBe(n + 2); expect(a.closet).toEqual(b.closet);
  });
  it('merges offline work when the device comes back', async () => {
    const s = new Store(), a = device(s).start(), b = device(s).start(); await wait(); a.edit(wear('tee', '2026-01-01')); await wait(150);
    b.stop(); b.edit(wear('tee', '2026-01-02')); b.edit(c => ({ pieces: c.pieces.filter(p => p.id !== 'coat') })); a.edit(wear('tee', '2026-01-03')); a.edit(c => ({ pieces: c.pieces.filter(p => p.id !== 'skirt') })); await wait();
    b.start(); await wait(100); expect(b.closet).toEqual(a.closet); expect(piece(a.closet, 'tee')!.wears).toEqual(expect.arrayContaining(['2026-01-01', '2026-01-02', '2026-01-03'])); expect(piece(a.closet, 'coat') ?? piece(a.closet, 'skirt')).toBeUndefined();
  });
  it('keeps pieces added before a device first synced', async () => {
    const s = new Store(), a = device(s).start(); a.edit(c => ({ pieces: [hat(A), ...c.pieces] })); await wait(150);
    const c = fresh(); c.pieces = [hat(B, 'Early'), ...c.pieces]; const b = device(s, c).start(); await wait(); expect(a.closet.pieces.map(p => p.id).slice(0, 2)).toEqual([B, A]); expect(b.closet).toEqual(a.closet);
  });
  it('uploads photos as files, never in documents, and tidies up', async () => {
    const s = new Store(), a = device(s).start(), b = device(s).start(); await wait(); a.edit(c => ({ pieces: [hat(A, 'Hat', 'data:image/jpeg;base64,AAAA'), ...c.pieces].map((p, i) => (i ? p : { ...p, photo: { orig: 'data:image/jpeg;base64,BBBB', paint: 'requested' as const } })) })); await wait(150);
    expect(piece(b.closet, A)).toMatchObject({ img: '/_blob/f1', photo: { orig: '/_blob/f2', paint: 'requested' } }); expect(JSON.stringify([...s.docs])).not.toContain('data:'); b.edit(c => ({ pieces: c.pieces.filter(p => p.id !== A) })); await wait(); expect(s.files.size).toBe(0); expect(piece(a.closet, A)).toBeUndefined();
  });
});
describe('trouble', () => {
  it('keeps changes and retries when the connection drops', async () => {
    const s = new Store(), a = device(s).start(); await wait(); s.fail = 'unavailable'; a.edit(wear('tee', '2026-01-01')); await wait(15); expect(a.status).toBe('late'); s.fail = ''; await wait(300); expect(a.status).toBe('synced'); expect(s.docs.size).toBe(22);
  });
  it('says so when writes are refused or space runs out, and never loses the closet', async () => {
    for (const [code, status] of [['invalid_argument', 'failed'], ['quota_exceeded', 'full'], ['revoked', 'lost']]) { const s = new Store(), a = device(s).start(); await wait(20); s.fail = code; a.edit(c => ({ pieces: [hat(A), ...c.pieces] })); await wait(100); expect(a.status).toBe(status); expect(piece(a.closet, A)).toBeTruthy(); }
  });
  it('does not empty this device if the cloud copy vanishes', async () => {
    const s = new Store(), a = device(s).start(); a.edit(c => ({ pieces: [hat(A), ...c.pieces] })); await wait(150); a.stop(); s.docs.clear(); a.start(); await wait(150); expect(a.closet.pieces).toHaveLength(13); expect(s.docs.size).toBe(23);
  });
  it('works from this browser when there is no database', async () => { const s = new Store(); s.use = async () => null; const a = device(s).start(); await wait(20); expect(a.status).toBe('local'); });
});
it('leaves fields from a newer version alone, even when editing the same piece', async () => {
  const store = new Store(), c = fresh(); c.pieces = [hat(A), ...c.pieces]; const docs = toDocs(c);
  for (const [p, v] of Object.entries(docs)) store.docs.set(p, p === `pieces/${A}` ? { ...v, later: { img: '/_blob/x' } } : v);
  const d = device(store); live.push(d); d.start(); await wait(); expect(store.docs.get(`pieces/${A}`)).toHaveProperty('later.img', '/_blob/x');
  d.edit(x => ({ pieces: x.pieces.map(p => (p.id === A ? { ...p, name: 'Cap' } : p)) })); await wait(200);
  expect(store.docs.get(`pieces/${A}`)).toMatchObject({ name: 'Cap', later: { img: '/_blob/x' } }); expect(d.status).toBe('synced');
});
