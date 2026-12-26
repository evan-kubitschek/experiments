import { useMemo, useRef, useState, type CSSProperties } from 'react';
import { AddPiece } from './AddPiece';
import { Detail } from './Detail';
import { fade, iso, lastLabel, plural, resting, src } from './lib';
import { sorters, type Sort } from './stylist';
import { CATS, type Cat, type Piece } from './types';

interface Props { pieces: Piece[]; onLog: (id: string, day?: string) => void; onPatch: (id: string, v: Partial<Piece>) => void; onRemove: (id: string) => void; onAdd: (p: Piece) => void }
export function Closet({ pieces, onLog, onPatch, onRemove, onAdd }: Props) {
  const [cat, setCat] = useState<Cat | 'All'>('All'), [sort, setSort] = useState<Sort>('recent');
  const [openId, setOpenId] = useState<string | null>(null), [adding, setAdding] = useState(false), [added, setAdded] = useState<string[]>([]);
  const grid = useRef<HTMLDivElement>(null);
  // The order is worked out when the filter, sort or set of pieces changes. Logging a wear leaves cards where they are, so the color can return in place.
  const ids = pieces.map(p => p.id).join();
  const order = useMemo(() => pieces.filter(p => cat === 'All' || p.cat === cat).sort(sorters[sort]).sort((a, b) => Number(added.includes(b.id)) - Number(added.includes(a.id))).map(p => p.id), [ids, cat, sort, added]);
  const shown = order.flatMap(id => pieces.find(p => p.id === id) ?? []);
  const wear = (id: string) => { onLog(id); grid.current?.querySelector<HTMLElement>(`[data-piece="${id}"]`)?.focus({ preventScroll: true }); };
  return <>
    <div className="controls">
      <div className="filters" role="group" aria-label="Category">{(['All', ...CATS] as const).map(c => <button key={c} aria-pressed={cat === c} onClick={() => { setCat(c); setAdded([]); }}>{c}</button>)}</div>
      <div className="tools"><label className="sort"><span className="cap">Sort</span><select value={sort} onChange={e => { setSort(e.target.value as Sort); setAdded([]); }}><option value="recent">Recently worn</option><option value="most">Most worn</option><option value="forgotten">Forgotten first</option><option value="cost">Cost per wear</option></select></label>
        <button className="solid" onClick={() => setAdding(true)}>Add a piece</button></div>
    </div>
    {shown.length ? <div className="grid" ref={grid}>{shown.map(p => { const f = fade(p); return <article key={p.id} className="card">
      <button className="art lift" data-piece={p.id} aria-label={`Open ${p.name}`} onClick={() => setOpenId(p.id)}><img src={src(p.img)} alt={p.name} width="768" height="1024" loading="lazy" style={{ '--o': 1 - .62 * f, '--s': 1 - .75 * f } as CSSProperties} />{resting(p) && <span className="cap rest">Resting</span>}</button>
      <h2>{p.name}</h2><p className="soft">{p.cat} · {plural(p.wears.length, 'wear')}</p>
      <div className="last"><span>{lastLabel(p)}</span>{p.wears[0] !== iso() && <button className="link" aria-label={`Worn today: ${p.name}`} onClick={() => wear(p.id)}>Worn today</button>}</div>
    </article>; })}</div> : <p className="empty">Nothing here yet</p>}
    <Detail piece={pieces.find(p => p.id === openId) ?? null} onClose={() => setOpenId(null)} onLog={onLog} onPatch={onPatch} onRemove={onRemove} />
    <AddPiece open={adding} onClose={() => setAdding(false)} onAdd={p => { onAdd(p); setAdded(l => [...l, p.id]); if (cat !== 'All' && cat !== p.cat) setCat('All'); }} />
  </>;
}
