import { useState, type FormEvent } from 'react';
import { iso, newId, price, readPhoto, src, toneFrom, withWear } from './lib';
import { CloseButton, Modal } from './Modal';
import { artFor } from './sample';
import { CATS, type Cat, type Piece } from './types';

export function AddPiece({ open, onClose, onAdd }: { open: boolean; onClose: () => void; onAdd: (p: Piece) => void }) {
  return <Modal open={open} onClose={onClose} label="Add a piece" className="narrow">{open && <Form onClose={onClose} onAdd={onAdd} />}</Modal>;
}
function Form({ onClose, onAdd }: { onClose: () => void; onAdd: (p: Piece) => void }) {
  const [photo, setPhoto] = useState(''), [note, setNote] = useState(''), [busy, setBusy] = useState(false), today = iso();
  const pick = async (f?: File) => { setNote(''); if (!f) return setPhoto(''); setBusy(true); try { setPhoto(await readPhoto(f)); } catch { setPhoto(''); setNote('That photo couldn’t be read. Try a JPEG or PNG.'); } setBusy(false); };
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget), t = (k: string) => String(f.get(k) ?? '').trim(), name = t('name'), cat = t('cat') as Cat, bought = t('bought'); if (!name) return setNote('Give it a name first'); if (bought > today) return;
    onAdd({ id: newId(), name, cat, img: photo || artFor(name, cat), wears: withWear([], t('worn')), brand: t('brand'), price: price(t('price')), bought, size: '', material: '', tone: toneFrom(name) }); onClose();
  };
  return <><div className="top"><h2>Add a piece</h2><CloseButton onClick={onClose} /></div>
    <form className="form two" onSubmit={submit}>
      <label className="wide">Name<input name="name" required maxLength={60} /></label><label className="wide">Category<select name="cat">{CATS.map(c => <option key={c}>{c}</option>)}</select></label>
      <label>Brand<input name="brand" maxLength={60} /></label><label>Price<input name="price" type="number" min="0" step=".01" inputMode="decimal" /></label>
      <label>Bought<input name="bought" type="date" max={today} /></label><label>Last worn<input name="worn" type="date" max={today} /></label>
      <label className="wide">Photo<input type="file" accept="image/*" onChange={e => pick(e.target.files?.[0])} /></label>
      {photo && <img className="preview wide" src={src(photo)} alt="Your photo on paper" />}
      <p className="status wide" role="status">{note}</p><button className="solid wide" disabled={busy}>Add to closet</button>
    </form></>;
}
