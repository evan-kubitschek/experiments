import { useState, type FormEvent } from 'react';
import { EARN, earned, wearsOn } from './insights';
import { art, iso, money, newId, plural, price, src, webLink } from './lib';
import { CloseButton, Modal } from './Modal';
import { artFor } from './sample';
import { countLabel, findGaps } from './stylist';
import { CATS, type Cat, type Piece, type Wish } from './types';

interface Props { pieces: Piece[]; wishes: Wish[]; hidden: string[]; buy: (w: Wish) => void; onAdd: (w: Wish) => void; onEdit: (id: string, v: Partial<Wish>) => void; onRemove: (id: string) => void; onHide: (key: string) => void }
export function Wishlist({ pieces, wishes, hidden, buy, onAdd: add, onEdit, onRemove, onHide }: Props) {
  const [saving, setSaving] = useState<Wish | true | null>(null), onAdd = (w: Wish) => add({ ...w, had: wearsOn(pieces, w.added) }), [note, setNote] = useState(''), gaps = findGaps(pieces, wishes, hidden), total = wishes.reduce((s, w) => s + (w.price ?? 0), 0);
  return <div className="sections">
    <section><div className="head"><h2>Gaps in your closet</h2></div>
      {gaps.length ? <div className="gaps">{gaps.map(g => <article key={g.key}><div className="art still"><img src={src(art(g.img))} alt={g.name} width="768" height="1024" /></div><div><h3>{g.title}</h3><p className="why">{g.reason}</p><p className="count">{countLabel(pieces, g.cat, true)}</p>
        <div className="row"><button className="link" onClick={() => { onAdd({ id: newId(), name: g.name, cat: g.cat, img: art(g.img), added: iso(), price: null, gap: g.key }); setNote(`${g.name} added to your wishlist`); }}>Add to wishlist</button><button className="link" onClick={() => onHide(g.key)}>Not needed</button></div></div></article>)}</div> : <p className="empty">No obvious gaps right now</p>}</section>
    <section><div className="head"><div><h2>Wishlist</h2>{wishes.length > 0 && <span className="cap">{plural(wishes.length, 'piece')} · {money(total)}</span>}</div><button className="outline" onClick={() => setSaving(true)}>Save a piece</button></div>
      <p className="status" role="status">{note}</p>
      {wishes.length ? <div className="grid">{wishes.map(w => { const url = webLink(w.link); return <article key={w.id} className="card"><div className="art still"><img src={src(w.img)} alt={w.name} width="768" height="1024" loading="lazy" /></div>
        <div className="meta"><h3>{w.name}</h3><p className="soft">{[w.brand, w.cat, w.price != null && money(w.price)].filter(Boolean).join(' · ')}</p>{w.note && <p className="note">{w.note}</p>}{w.target != null && <p className={w.price != null && w.price <= w.target ? 'target hit' : 'target'}>{w.price != null && w.price <= w.target ? `At your price of ${money(w.target)}` : `Waiting for ${money(w.target)}`}</p>}<p className="count">{countLabel(pieces, w.cat)}</p>
        <div className="foot"><Earn n={earned(w, pieces)} />
        <div className="row"><button className="link" onClick={() => { buy(w); setNote(`${w.name} moved to your closet`); }}>Bought it</button><button className="link" aria-label={`Edit ${w.name}`} onClick={() => setSaving(w)}>Edit</button>{url && <a className="link" href={url} target="_blank" rel="noopener noreferrer">View</a>}<button className="link danger" onClick={() => { onRemove(w.id); setNote(`${w.name} removed`); }}>Remove</button></div></div></div></article>; })}</div> : <p className="empty">Nothing saved yet</p>}</section>
    <Modal open={!!saving} onClose={() => setSaving(null)} label={saving === true ? 'Save a piece' : 'Edit wish'} className="narrow">{saving && <SaveForm w={saving === true ? undefined : saving} onClose={() => setSaving(null)} onSave={v => { if (saving === true) { onAdd({ id: newId(), added: iso(), img: artFor(v.name, v.cat), ...v }); setNote(`${v.name} added to your wishlist`); } else { onEdit(saving.id, { ...v, ...(v.cat !== saving.cat && !saving.gap && { img: artFor(v.name, v.cat) }) }); setNote(`${v.name} updated`); } }} />}</Modal>
  </div>;
}
const Earn = ({ n }: { n: number }) => <div className="earn"><div role="progressbar" aria-label="Wears toward earning it" aria-valuemin={0} aria-valuemax={EARN} aria-valuenow={n}><i style={{ width: `${n / EARN * 100}%` }} /></div><span>{n >= EARN ? 'Earned' : `${EARN - n} more ${EARN - n === 1 ? 'wear' : 'wears'} to earn it`}</span></div>;
type Draft = Pick<Wish, 'name' | 'cat' | 'brand' | 'price' | 'target' | 'link' | 'note'>;
function SaveForm({ w, onClose, onSave }: { w?: Wish; onClose: () => void; onSave: (v: Draft) => void }) {
  const [err, setErr] = useState('');
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget), t = (k: string) => String(f.get(k) ?? '').trim(), name = t('name'), cat = t('cat') as Cat, link = webLink(t('link'));
    if (!name) return setErr('Give it a name first'); if (t('link') && !link) return setErr('Links need to start with http:// or https://');
    onSave({ name, cat, brand: t('brand'), price: price(t('price')), target: price(t('target')), link, note: t('note') }); onClose();
  };
  return <><div className="top"><h2>{w ? 'Edit wish' : 'Save a piece'}</h2><CloseButton onClick={onClose} /></div><form className="form two" onSubmit={submit}>
    <label className="wide">Name<input name="name" required maxLength={60} defaultValue={w?.name} placeholder="Camel trench coat" /></label><label className="wide">Category<select name="cat" defaultValue={w?.cat}>{CATS.map(c => <option key={c}>{c}</option>)}</select></label>
    <label className="wide">Brand<input name="brand" maxLength={60} defaultValue={w?.brand} /></label><label>Price<input name="price" type="number" min="0" step=".01" inputMode="decimal" defaultValue={w?.price ?? ''} /></label><label>Target price<input name="target" type="number" min="0" step=".01" inputMode="decimal" defaultValue={w?.target ?? ''} /></label>
    <label className="wide">Link<input name="link" type="url" defaultValue={w?.link} placeholder="https://" /></label><label className="wide">Note<input name="note" maxLength={80} defaultValue={w?.note} /></label>
    <p className="status wide" role="status">{err}</p><button className="solid wide">{w ? 'Save changes' : 'Save to wishlist'}</button></form></>;
}
