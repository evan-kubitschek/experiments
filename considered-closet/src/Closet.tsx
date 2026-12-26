import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { AddPiece } from './AddPiece';
import { Detail } from './Detail';
import { fade, iso, lastLabel, offSeason, plural, resting, src } from './lib';
import { sorters, type Sort } from './stylist';
import { CATS, type Cat, type Piece } from './types';

interface Props { pieces: Piece[]; canPaint: boolean; onLog: (ids: string[], day?: string) => void; onPatch: (id: string, v: Partial<Piece>) => void; onRemove: (id: string) => void; onAdd: (p: Piece) => void }
export function Closet({ pieces, canPaint, onLog, onPatch, onRemove, onAdd }: Props) {
  const [cat, setCat] = useState<Cat | 'All'>('All'), [sort, setSort] = useState<Sort>('recent'), [off, setOff] = useState(false), [picked, setPicked] = useState<string[] | null>(null), [note, setNote] = useState('');
  const [openId, setOpenId] = useState<string | null>(null), [adding, setAdding] = useState(false), [added, setAdded] = useState<string[]>([]);
  const grid = useRef<HTMLDivElement>(null), quick = useRef<HTMLButtonElement>(null), today = iso(), away = pieces.filter(p => offSeason(p) && !added.includes(p.id));
  // The order is worked out when the filter, sort or set of pieces changes. Logging a wear leaves cards where they are, so the color can return in place.
  const ids = pieces.map(p => p.id).join(), hiddenIds = off ? '' : away.map(p => p.id).join();
  const order = useMemo(() => pieces.filter(p => (cat === 'All' || p.cat === cat) && (off || !away.includes(p))).sort(sorters[sort]).sort((a, b) => Number(added.includes(b.id)) - Number(added.includes(a.id))).map(p => p.id), [ids, cat, sort, added, hiddenIds]);
  const shown = order.flatMap(id => pieces.find(p => p.id === id) ?? []), sel = picked ?? [];
  const wear = (id: string) => { onLog([id]); grid.current?.querySelector<HTMLElement>(`[data-piece="${id}"]`)?.focus({ preventScroll: true }); };
  const stop = () => { setPicked(null); quick.current?.focus({ preventScroll: true }); };
  useEffect(() => { if (!picked) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') stop(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [!picked]);
  return <>
    <div className="controls">
      <div className="filters" role="group" aria-label="Category">{(['All', ...CATS] as const).map(c => <button key={c} aria-pressed={cat === c} onClick={() => { setCat(c); setAdded([]); }}>{c}</button>)}</div>
      <div className="tools">
        {away.length > 0 && <label className="check"><input type="checkbox" checked={off} onChange={e => setOff(e.target.checked)} />Off-season ({away.length})</label>}
        <label className="sort"><span className="cap">Sort</span><select value={sort} onChange={e => { setSort(e.target.value as Sort); setAdded([]); }}><option value="recent">Recently worn</option><option value="most">Most worn</option><option value="forgotten">Forgotten first</option><option value="cost">Cost per wear</option></select></label>
        <div className="row"><button className="outline" ref={quick} aria-pressed={!!picked} onClick={() => { setNote(''); picked ? stop() : setPicked([]); }}>Quick log</button><button className="solid" onClick={() => { setPicked(null); setAdding(true); }}>Add a piece</button></div></div>
    </div>
    <p className="status" role="status">{note}</p>
    {shown.length ? <div className="grid" ref={grid}>{shown.map(p => { const f = fade(p), done = p.wears[0] === today, on = sel.includes(p.id); return <article key={p.id} className="card">
      <button className="art lift" data-piece={p.id} aria-label={picked ? `${p.name}${done ? ', already logged today' : ''}` : `Open ${p.name}`} aria-pressed={picked ? on || done : undefined} disabled={!!picked && done} onClick={() => (picked ? setPicked(on ? sel.filter(x => x !== p.id) : [...sel, p.id]) : setOpenId(p.id))}>
        <img src={src(p.img)} alt={p.name} width="768" height="1024" loading="lazy" style={{ '--o': 1 - .62 * f, '--s': 1 - .75 * f } as CSSProperties} />{resting(p) && <span className="cap rest">Resting</span>}
        {picked && <span className={`tick${on || done ? ' on' : ''}`} aria-hidden="true"><svg viewBox="0 0 20 20"><path d="M5 10.5l3.5 3.5L15 6.5" /></svg></span>}</button>
      <div className="meta"><h2>{p.name}</h2>{p.brand && <p className="cap brand">{p.brand}</p>}<p className="soft">{p.cat} · {plural(p.wears.length, 'wear')}</p>
      <div className="last"><span>{lastLabel(p)}</span>{!done && !picked && <button className="link" aria-label={`Log today: ${p.name}`} onClick={() => wear(p.id)}>Log today</button>}</div></div>
    </article>; })}</div> : <p className="empty">{away.length && !off ? 'Nothing in season here' : 'Nothing here yet'}</p>}
    {picked && <div className="bar" role="group" aria-label="Quick log"><span aria-live="polite">{sel.length ? `${sel.length} selected` : 'Tap what you’re wearing'}</span><button className="solid" disabled={!sel.length} onClick={() => { onLog(sel); setNote(`Logged ${plural(sel.length, 'piece')} for today`); stop(); }}>Log for today</button><button className="outline" onClick={stop}>Cancel</button></div>}
    <Detail piece={pieces.find(p => p.id === openId) ?? null} canPaint={canPaint} onClose={() => setOpenId(null)} onLog={(id, d) => onLog([id], d)} onPatch={onPatch} onRemove={onRemove} />
    <AddPiece open={adding} canPaint={canPaint} onClose={() => setAdding(false)} onAdd={p => { onAdd(p); setAdded(l => [...l, p.id]); if (cat !== 'All' && cat !== p.cat) setCat('All'); }} />
  </>;
}
