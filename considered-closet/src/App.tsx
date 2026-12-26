import { useCallback, useRef, useState, type KeyboardEvent } from 'react';
import { Closet } from './Closet';
import { Outfits, type Mix } from './Outfits';
import { Wishlist } from './Wishlist';
import { iso, lovedCount, newId, plural, resting, toneFrom, useSaved, withWear } from './lib';
import { sampleOutfits, samplePieces, samplePrefs, sampleWishes, tidyHidden, tidyOutfits, tidyPieces, tidyPrefs, tidyWishes } from './sample';
import { gapTone, keyOf, learn, nextName } from './stylist';
import type { Outfit, Piece, Wish } from './types';

const TABS = ['Closet', 'Outfits', 'Wishlist'] as const;
type Tab = (typeof TABS)[number];

export function App() {
  const [unsaved, setUnsaved] = useState<string[]>([]);
  const onSave = useCallback((key: string, ok: boolean) => setUnsaved(l => (ok === !l.includes(key) ? l : ok ? l.filter(k => k !== key) : [...l, key])), []);
  const [pieces, setPieces] = useSaved('quiet-closet-v1', samplePieces, tidyPieces, onSave);
  const [outfits, setOutfits] = useSaved('quiet-closet-outfits-v1', sampleOutfits, tidyOutfits, onSave);
  const [prefs, setPrefs] = useSaved('quiet-closet-prefs-v1', samplePrefs, tidyPrefs, onSave);
  const [wishes, setWishes] = useSaved('quiet-closet-wishlist-v1', sampleWishes, tidyWishes, onSave);
  const [hidden, setHidden] = useSaved<string[]>('quiet-closet-gaps-hidden-v1', () => [], tidyHidden, onSave);
  const [tab, setTab] = useState<Tab>('Closet');
  const [mix, setMix] = useState<Mix | null>(null), skipped = useRef(new Set<string>());
  const tabs = useRef<Record<string, HTMLButtonElement | null>>({});

  const teach = (ids: string[], w: number) => setPrefs(p => learn(p, ids, w));
  const logPieces = (ids: string[], day = iso()) => setPieces(l => l.map(p => (ids.includes(p.id) ? { ...p, wears: withWear(p.wears, day) } : p)));
  const patchPiece = (id: string, v: Partial<Piece>) => setPieces(l => l.map(p => (p.id === id ? { ...p, ...v } : p)));
  const removePiece = (id: string) => { setPieces(l => l.filter(p => p.id !== id)); setOutfits(l => l.map(o => ({ ...o, pieces: o.pieces.filter(x => x !== id) })).filter(o => o.pieces.length)); };
  const saveOutfit = (ids: string[], name?: string, worn = false) => setOutfits(l => {
    const same = l.find(o => keyOf(o.pieces) === keyOf(ids));
    if (same && !name) return worn ? l.map(o => (o === same ? { ...o, wears: withWear(o.wears, iso()) } : o)) : l;
    const o: Outfit = { id: newId(), name: name || nextName(l), pieces: ids, wears: worn ? [iso()] : [], created: iso() }; return [o, ...l];
  });
  const buy = (w: Wish) => {
    const p: Piece = { id: newId(), name: w.name, cat: w.cat, img: w.img, wears: [], brand: w.brand ?? '', price: w.price ?? null, bought: iso(), size: '', material: '', tone: toneFrom(w.name) ?? gapTone(w.gap) };
    setPieces(l => [p, ...l]); setWishes(l => l.filter(x => x.id !== w.id));
  };

  const month = iso().slice(0, 7), loved = pieces.map(p => [p, lovedCount(p)] as const).sort((a, b) => b[1] - a[1])[0];
  const keys = (e: KeyboardEvent) => {
    const i = TABS.indexOf(tab), n = { ArrowRight: i + 1, ArrowLeft: i + 2, Home: 0, End: 2 }[e.key]; if (n === undefined) return;
    e.preventDefault(); const t = TABS[n % 3]; setTab(t); tabs.current[t]?.focus();
  };
  return <>
    <div className="wash" aria-hidden="true"><svg width="0" height="0"><filter id="bleed" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".012" numOctaves="5" seed="8" /><feDisplacementMap in="SourceGraphic" scale="150" xChannelSelector="R" yChannelSelector="G" /></filter></svg><i><i /></i></div>
    <div className="page">
      <header><h1>Considered Closet</h1></header>
      <main>
        <section className="stats" aria-label="Closet summary">
          <div><span className="cap">Pieces</span><b>{pieces.length}</b></div>
          <div><span className="cap">Worn this month</span><b>{pieces.filter(p => p.wears.some(w => w.startsWith(month))).length}</b></div>
          <div><span className="cap">Resting 90+ days</span><b>{pieces.filter(resting).length}</b></div>
          <div className="loved"><span className="cap">Most loved</span>{loved?.[1] ? <><strong>{loved[0].name}</strong><small>{plural(loved[1], 'wear')} in the last 90 days</small></> : <strong>Nothing yet</strong>}</div>
        </section>
        {unsaved.length > 0 && <p className="warn" role="status">This browser isn’t saving your latest changes, so they’ll be lost when you close the page. Storage may be full or blocked.</p>}
        <div className="tabs" role="tablist" aria-label="Sections" onKeyDown={keys}>
          {TABS.map(t => <button key={t} ref={e => { tabs.current[t] = e; }} role="tab" id={`tab-${t}`} aria-controls={`panel-${t}`} aria-selected={tab === t} tabIndex={tab === t ? 0 : -1} onClick={() => setTab(t)}>{t}</button>)}
        </div>
        {TABS.map(t => <div key={t} role="tabpanel" id={`panel-${t}`} aria-labelledby={`tab-${t}`} hidden={tab !== t}>{tab !== t ? null
          : t === 'Closet' ? <Closet pieces={pieces} onLog={(id, d) => logPieces([id], d)} onPatch={patchPiece} onRemove={removePiece} onAdd={p => setPieces(l => [p, ...l])} />
          : t === 'Outfits' ? <Outfits {...{ pieces, outfits, prefs, mix, setMix, teach, saveOutfit }} skipped={skipped.current} wearPieces={logPieces} setOutfits={setOutfits} />
          : <Wishlist {...{ pieces, wishes, hidden, buy }} onAdd={w => setWishes(l => [w, ...l])} onRemove={id => setWishes(l => l.filter(w => w.id !== id))} onHide={k => setHidden(l => [...new Set([...l, k])])} />}</div>)}
      </main>
    </div>
  </>;
}
