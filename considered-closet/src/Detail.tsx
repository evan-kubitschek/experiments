import { useEffect, useRef, useState, type FormEvent } from 'react';
import { readTags, Swatch, Tags } from './Fields';
import { colorFrom, costPerWear, isDay, iso, lastLabel, longDate, money, price, shortDate, src } from './lib';
import { CloseButton, Modal } from './Modal';
import { CATS, HEX, type Cat, type Piece } from './types';

interface Props { piece: Piece | null; canPaint: boolean; onClose: () => void; onLog: (id: string, day?: string) => void; onPatch: (id: string, v: Partial<Piece>) => void; onRemove: (id: string) => void }
export function Detail({ piece, onClose, ...rest }: Props) {
  const last = useRef<Piece | null>(null); if (piece) last.current = piece;   // still drawn while the dialog closes
  const p = piece ?? last.current;
  return <Modal open={!!piece} onClose={onClose} label={p?.name ?? 'Piece'} className="detail">{p && <Body key={p.id} p={p} onClose={onClose} {...rest} />}</Modal>;
}

function Body({ p, canPaint, onClose, onLog, onPatch, onRemove }: Omit<Props, 'piece'> & { p: Piece }) {
  const [editing, setEditing] = useState(false), [day, setDay] = useState(''), [note, setNote] = useState(''), [sure, setSure] = useState(false), f = p.photo, edit = useRef<HTMLButtonElement>(null), was = useRef(false);
  useEffect(() => { if (was.current && !editing) edit.current?.focus(); was.current = editing; }, [editing]);
  const today = iso(), n = p.wears.length, cpw = costPerWear(p), year = today.slice(0, 4);
  const months = Array.from({ length: 12 }, (_, m) => p.wears.filter(w => w.startsWith(`${year}-${String(m + 1).padStart(2, '0')}`)).length), busiest = Math.max(1, ...months);
  const log = (e: FormEvent) => {
    e.preventDefault(); if (!isDay(day)) return setNote('Pick a date first'); if (day > today) return setNote('That day hasn’t happened yet');
    if (p.wears.includes(day)) return setNote('Already logged that day'); onLog(p.id, day); setNote(`Logged ${longDate(day)}`); setDay('');
  };
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget), tags = readTags(f), t = (k: string) => String(f.get(k) ?? '').trim(), name = t('name'), bought = t('bought'); if (!name || bought > today) return;
    onPatch(p.id, { name, cat: t('cat') as Cat, brand: t('brand'), price: price(t('price')), bought, size: t('size'), material: t('material'), ...tags, color: tags.color ?? colorFrom(name) }); setEditing(false);
  };
  return <div className="split">
    <div><div className="art still"><img src={src(p.img)} alt={p.name} width="768" height="1024" /></div>
      {f?.art && f.cut ? <button className="link" onClick={() => onPatch(p.id, { img: p.img === f.art ? f.cut! : f.art! })}>{p.img === f.art ? 'Show photo' : 'Show painting'}</button>
        : f?.orig && canPaint && (f.paint === 'requested' ? <p className="soft small">Waiting to be painted. In Claude Code, say “paint my closet photos”.</p>
          : <><button className="link" onClick={() => onPatch(p.id, { photo: { ...f, paint: 'requested' } })}>Paint as a watercolor</button>{f.paint === 'failed' && <p className="soft small">The last painting didn’t match the piece closely enough.</p>}</>)}</div>
    <div className="info">
      <div className="top"><div><span className="cap">{p.cat}</span><h2>{p.name}</h2></div><CloseButton onClick={onClose} /></div>
      <dl className="facts3">
        <div><dt className="cap">Times worn</dt><dd>{n}</dd></div>
        <div><dt className="cap">Cost per wear</dt><dd>{cpw === null ? '–' : n ? money(cpw) : <span className="small">Not worn yet</span>}</dd>{cpw === null && <small>Add a price</small>}</div>
        <div><dt className="cap">Last worn</dt><dd className="date">{n ? longDate(p.wears[0]) : 'Never'}</dd><small>{n ? lastLabel(p) : 'Waiting'}</small></div>
      </dl>
      {editing ? <form className="form two" onSubmit={save}>
        <label className="wide">Name<input name="name" required maxLength={60} defaultValue={p.name} autoFocus /></label><label className="wide">Category<select name="cat" defaultValue={p.cat}>{CATS.map(c => <option key={c}>{c}</option>)}</select></label>
        <label>Brand<input name="brand" maxLength={60} defaultValue={p.brand} /></label><label>Price<input name="price" type="number" min="0" step=".01" inputMode="decimal" defaultValue={p.price ?? ''} /></label>
        <label>Bought<input name="bought" type="date" max={today} defaultValue={p.bought} /></label><label>Size<input name="size" maxLength={30} defaultValue={p.size} /></label>
        <label className="wide">Material<input name="material" maxLength={60} defaultValue={p.material} /></label><Tags p={p} />
        <div className="row wide"><button className="solid">Save details</button><button type="button" className="outline" onClick={() => setEditing(false)}>Cancel</button></div>
      </form> : <div><dl className="specs">{([['Brand', p.brand], ['Price', p.price == null ? '' : money(p.price)], ['Bought', p.bought && longDate(p.bought)], ['Size', p.size], ['Material', p.material], ['Color', p.color && <span className="tint"><Swatch hex={HEX[p.color]} />{p.color}</span>], ['Occasions', p.occasions?.join(', ') || 'Any'], ['Seasons', p.seasons?.length && p.seasons.length < 4 ? p.seasons.join(', ') : 'All year']] as const).map(([k, v]) => <div key={k}><dt className="cap">{k}</dt><dd>{v || '–'}</dd></div>)}</dl>
        <button ref={edit} className="link" onClick={() => setEditing(true)}>Edit details</button></div>}
      <div><span className="cap">{year}</span><ol className="year">{months.map((c, m) => { const name = new Date(2000, m, 1).toLocaleDateString('en-US', { month: 'long' }); return <li key={m}><i role="img" aria-label={`${name}: ${c} ${c === 1 ? 'wear' : 'wears'}`}>{c > 0 && <span style={{ opacity: .25 + .75 * c / busiest }} />}</i><small aria-hidden="true">{name[0]}</small></li>; })}</ol>
        {n > 0 && <p className="soft recent">{p.wears.slice(0, 6).map(w => (w.startsWith(year) ? shortDate(w) : longDate(w))).join('  ·  ')}</p>}</div>
      <form className="row log" onSubmit={log} noValidate><button type="button" className="solid" disabled={p.wears.includes(today)} onClick={() => { onLog(p.id); setNote('Logged for today'); }}>Log today</button>
        <span className="row day"><input type="date" aria-label="Another day" max={today} value={day} onChange={e => { setDay(e.target.value); setNote(''); }} /><button className="outline">Log day</button></span></form>
      <p className="status" role="status">{note}</p>
      <div className="row"><button className="link" disabled={!n} onClick={() => { onPatch(p.id, { wears: p.wears.slice(1) }); setNote(`Removed ${longDate(p.wears[0])}`); }}>Undo last wear</button><button className="link danger" onBlur={() => setSure(false)} onClick={() => { if (!sure) return setSure(true); onClose(); onRemove(p.id); }}>{sure ? 'Remove for good?' : 'Remove piece'}</button></div>
    </div>
  </div>;
}
