import { useCallback, useRef, useState, type KeyboardEvent } from 'react';
import { Closet } from './Closet';
import { Outfits, type Mix } from './Outfits';
import { Wishlist } from './Wishlist';
import { Insights } from './InsightsTab';
import { colorFrom, iso, lovedCount, newId, plural, resting, save, useSaved, withWear } from './lib';
import { noWeather, sampleOutfits, samplePieces, samplePrefs, sampleWishes, tidyHidden, tidyLetGo, tidyOutfits, tidyPieces, tidyPlan, tidyPrefs, tidyWeather, tidyWishes } from './sample';
import { gapColor, keyOf, learn, nextName } from './stylist';
import type { SyncState } from './sync';
import type { Gone, LetGo, Outfit, Piece, Plan, Wish } from './types';
import { useSync } from './useSync';

const TABS = ['Closet', 'Outfits', 'Insights', 'Wishlist'] as const;
type Tab = (typeof TABS)[number];
const KEYS = { pieces: 'quiet-closet-v1', outfits: 'quiet-closet-outfits-v1', prefs: 'quiet-closet-prefs-v1', wishes: 'quiet-closet-wishlist-v1', hidden: 'quiet-closet-gaps-hidden-v1', plan: 'quiet-closet-plan-v1', letgo: 'quiet-closet-letgo-v1', weather: 'quiet-closet-weather-v1' } as const;
const FINE: Partial<Record<SyncState, string>> = { synced: 'Synced across your devices', saving: 'Syncing…', local: 'Saved in this browser only' };
const TROUBLE: Partial<Record<SyncState, string>> = {
  late: 'Can’t reach your synced closet right now. Changes stay in this browser and sync when the connection is back.',
  lost: 'Syncing has stopped. Reload the page to reconnect. Your changes are kept in this browser.',
  full: 'Your synced closet is full, so new changes are only in this browser. Remove some pieces to make room.',
  photo: 'A photo couldn’t be synced, so that piece is only in this browser.',
  failed: 'Some changes couldn’t be synced, so they’re only in this browser.',
};

export function App() {
  const [unsaved, setUnsaved] = useState<string[]>([]);
  const onSave = useCallback((key: string, ok: boolean) => setUnsaved(l => (ok === !l.includes(key) ? l : ok ? l.filter(k => k !== key) : [...l, key])), []);
  const [pieces, setPieces] = useSaved(KEYS.pieces, samplePieces, tidyPieces, onSave);
  const [outfits, setOutfits] = useSaved(KEYS.outfits, sampleOutfits, tidyOutfits, onSave);
  const [prefs, setPrefs] = useSaved(KEYS.prefs, samplePrefs, tidyPrefs, onSave);
  const [wishes, setWishes] = useSaved(KEYS.wishes, sampleWishes, tidyWishes, onSave);
  const [hidden, setHidden] = useSaved<string[]>(KEYS.hidden, () => [], tidyHidden, onSave);
  const [plan, setPlan] = useSaved<Plan>(KEYS.plan, () => ({}), tidyPlan, onSave);
  const [letgo, setLetgo] = useSaved<LetGo>(KEYS.letgo, () => ({ log: {}, keep: {} }), tidyLetGo, onSave);
  const [weather, setWeather] = useSaved(KEYS.weather, noWeather, tidyWeather, onSave);
  const swapPiece = (from: string, to: string) => (l: Piece[]) => l.map(p => { const s = (v?: string) => (v === from ? to : v), f = p.photo; return p.img !== from && f?.orig !== from && f?.cut !== from ? p : { ...p, img: s(p.img)!, ...(f && { photo: JSON.parse(JSON.stringify({ ...f, orig: s(f.orig), cut: s(f.cut) })) }) }; });
  const sync = useSync({ pieces, outfits, prefs, wishes, hidden, plan, letgo, weather }, c => { setPlan(c.plan); setLetgo(c.letgo); setWeather(c.weather); setPieces(c.pieces); setOutfits(c.outfits); setPrefs(c.prefs); setWishes(c.wishes); setHidden(c.hidden); },
    (from, to) => setPieces(swapPiece(from, to)),
    c => (Object.keys(KEYS) as (keyof typeof KEYS)[]).map(k => save(KEYS[k], c[k])).every(Boolean));
  const [tab, setTab] = useState<Tab>('Closet');
  const [mix, setMix] = useState<Mix | null>(null), skipped = useRef(new Set<string>());
  const tabs = useRef<Record<string, HTMLButtonElement | null>>({});

  const teach = (ids: string[], w: number) => setPrefs(p => learn(p, ids, w));
  const logPieces = (ids: string[], day = iso()) => setPieces(l => l.map(p => (ids.includes(p.id) ? { ...p, wears: withWear(p.wears, day) } : p)));
  const patchPiece = (id: string, v: Partial<Piece>) => setPieces(l => l.map(p => (p.id === id ? { ...p, ...v } : p)));
  const removePiece = (id: string) => { setPieces(l => l.filter(p => p.id !== id)); setOutfits(l => l.map(({ look, ...o }) => (o.pieces.includes(id) ? { ...o, pieces: o.pieces.filter(x => x !== id) } : { ...o, ...(look && { look }) })).filter(o => o.pieces.length)); };
  const saveOutfit = (ids: string[], name?: string, worn = false) => setOutfits(l => {
    const same = l.find(o => keyOf(o.pieces) === keyOf(ids));
    if (same && !name) return worn ? l.map(o => (o === same ? { ...o, wears: withWear(o.wears, iso()) } : o)) : l;
    const o: Outfit = { id: newId(), name: name || nextName(l), pieces: ids, wears: worn ? [iso()] : [], created: iso() }; return [o, ...l];
  });
  const buy = (w: Wish) => {
    const p: Piece = { id: newId(), name: w.name, cat: w.cat, img: w.img, wears: [], brand: w.brand ?? '', price: w.price ?? null, bought: iso(), size: '', material: '', color: colorFrom(w.name) ?? gapColor(w.gap), occasions: [], seasons: [] };
    setPieces(l => [p, ...l]); setWishes(l => l.filter(x => x.id !== w.id));
  };

  const goLet = (p: Piece, how: Gone['how']) => { setLetgo(l => ({ ...l, log: { ...l.log, [p.id]: { name: p.name, how, date: iso(), price: p.price ?? null, bought: p.bought ?? '' } } })); removePiece(p.id); };
  const month = iso().slice(0, 7), loved = pieces.map(p => [p, lovedCount(p)] as const).sort((a, b) => b[1] - a[1])[0];
  const keys = (e: KeyboardEvent) => {
    const i = TABS.indexOf(tab), n = { ArrowRight: i + 1, ArrowLeft: i + TABS.length - 1, Home: 0, End: TABS.length - 1 }[e.key]; if (n === undefined) return;
    e.preventDefault(); const t = TABS[n % TABS.length]; setTab(t); tabs.current[t]?.focus();
  };
  if (sync === 'opening') return <><div className="wash" aria-hidden="true"><i /></div><div className="page"><header><h1>Considered Closet</h1></header><main><p className="empty" role="status">Opening your closet…</p></main></div></>;
  return <>
    <div className="wash" aria-hidden="true"><i /></div>
    <div className="page">
      <header><h1>Considered Closet</h1></header>
      <main>
        <section className="stats" aria-label="Closet summary">
          <div><span className="cap">Pieces</span><b>{pieces.length}</b></div>
          <div><span className="cap">Worn this month</span><b>{pieces.filter(p => p.wears.some(w => w.startsWith(month))).length}</b></div>
          <div><span className="cap">Resting 90+ days</span><b>{pieces.filter(resting).length}</b></div>
          <div className="loved"><span className="cap">Most loved</span>{loved?.[1] ? <><strong>{loved[0].name}</strong><small>{plural(loved[1], 'wear')} in the last 90 days</small></> : <strong>Nothing yet</strong>}</div>
        </section>
        {TROUBLE[sync] && <p className="warn" role="status">{TROUBLE[sync]}</p>}
        {unsaved.length > 0 && sync !== 'synced' && sync !== 'saving' && <p className="warn" role="status">This browser isn’t saving your latest changes, so they’ll be lost when you close the page. Storage may be full or blocked.</p>}
        <div className="tabs" role="tablist" aria-label="Sections" onKeyDown={keys}>
          {TABS.map(t => <button key={t} ref={e => { tabs.current[t] = e; }} role="tab" id={`tab-${t}`} aria-controls={`panel-${t}`} aria-selected={tab === t} tabIndex={tab === t ? 0 : -1} onClick={() => setTab(t)}>{t}</button>)}
        </div>
        {TABS.map(t => <div key={t} role="tabpanel" id={`panel-${t}`} aria-labelledby={`tab-${t}`} hidden={tab !== t}>{tab !== t ? null
          : t === 'Closet' ? <Closet pieces={pieces} canPaint={sync !== 'local'} onLog={logPieces} onPatch={patchPiece} onRemove={removePiece} onAdd={p => setPieces(l => [p, ...l])} />
          : t === 'Outfits' ? <Outfits {...{ pieces, outfits, prefs, mix, setMix, teach, saveOutfit, plan, setPlan, weather, setWeather }} skipped={skipped.current} canPaint={sync !== 'local'} wearPieces={logPieces} setOutfits={setOutfits} />
          : t === 'Insights' ? <Insights {...{ pieces, outfits, letgo, goLet }} onKeep={(id, until) => setLetgo(l => ({ ...l, keep: { ...l.keep, [id]: until } }))} />
          : <Wishlist {...{ pieces, wishes, hidden, buy }} onEdit={(id, v) => setWishes(l => l.map(w => (w.id === id ? { ...w, ...v } : w)))} onAdd={w => setWishes(l => [w, ...l])} onRemove={id => setWishes(l => l.filter(w => w.id !== id))} onHide={k => setHidden(l => [...new Set([...l, k])])} />}</div>)}
        {FINE[sync] && !(sync === 'local' && unsaved.length) && <p className="synced">{FINE[sync]}</p>}
      </main>
    </div>
  </>;
}
