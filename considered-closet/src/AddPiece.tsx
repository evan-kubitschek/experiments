import { useEffect, useRef, useState, type FormEvent } from 'react';
import { claudeTrouble, useClaude } from './claude';
import { readTags, Tags } from './Fields';
import { colorFrom, iso, newId, price, readPhoto, src, withWear } from './lib';
import { CloseButton, Modal } from './Modal';
import { artFor } from './sample';
import { CATS, COLORS, SEASONS, type Cat, type Piece } from './types';

interface Props { open: boolean; canPaint: boolean; onClose: () => void; onAdd: (p: Piece) => void }
export function AddPiece({ open, ...rest }: Props) { return <Modal open={open} onClose={rest.onClose} label="Add a piece" className="narrow">{open && <Form {...rest} />}</Modal>; }

const ASK = `The image is a photo of one item from a personal wardrobe. Describe the main garment only.
Reply with only a JSON object: {"name": short plain name such as "Navy linen shirt", "category": one of ${JSON.stringify(CATS)}, "color": closest of ${JSON.stringify(COLORS)}, "material": best guess in one or two words or "", "seasons": those of ${JSON.stringify(SEASONS)} it suits, or [] for all year}`;
function Form({ canPaint, onClose, onAdd }: Omit<Props, 'open'>) {
  const [photo, setPhoto] = useState<{ img: string; orig: string; cut: boolean } | null>(null), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [material, setMaterial] = useState(''), today = iso();
  const form = useRef<HTMLFormElement>(null), turn = useRef(0), claude = useClaude();
  useEffect(() => () => { turn.current = -1; }, []);
  const pick = async (f?: File) => {
    const n = ++turn.current, say = (s: string) => { if (turn.current === n) setNote(s); }; setPhoto(null); setMaterial(''); say(''); if (!f) return setBusy(false); setBusy(true);
    try { const r = await readPhoto(f, say); if (turn.current !== n) return; setPhoto(r); say(r.cut ? '' : 'Couldn’t separate the garment from its background, so the whole photo is shown.'); } catch { say('That photo couldn’t be read. Try a JPEG or PNG.'); }
    if (turn.current === n) setBusy(false);
  };
  const fill = async () => {
    const n = turn.current; if (!claude || !photo) return; setBusy(true); setNote('Claude is looking at your photo');
    try {
      const blob = await (async () => { const [, b] = photo.orig.split(','); return new Blob([Uint8Array.from(atob(b), c => c.charCodeAt(0))], { type: 'image/jpeg' }); })();
      const r = (await claude.ask(ASK, { images: [blob] }) ?? {}) as Record<string, unknown>, f = form.current; if (turn.current !== n || !f) return;
      const t = (v: unknown, m = 60) => (typeof v === 'string' ? v.trim().slice(0, m) : ''), name = f.elements.namedItem('name') as HTMLInputElement, m = t(r.material);
      if (!name.value.trim()) name.value = t(r.name);
      if (CATS.includes(r.category as Cat)) (f.elements.namedItem('cat') as HTMLSelectElement).value = r.category as string;
      const colors = [...f.querySelectorAll<HTMLInputElement>('[name=color]')]; if (!colors.some(c => c.checked)) colors.forEach(c => { c.checked = c.value === r.color; });
      const seasons = [...f.querySelectorAll<HTMLInputElement>('[name=seasons]')]; if (!seasons.some(c => c.checked) && Array.isArray(r.seasons)) seasons.forEach(c => { c.checked = (r.seasons as unknown[]).includes(c.value); });
      setMaterial(m); setNote(`Filled in from your photo${m ? `, material: ${m.toLowerCase()}` : ''}. Check it before you add it.`);
    } catch (e) { if (turn.current === n) setNote(claudeTrouble(e)); }
    if (turn.current === n) setBusy(false);
  };
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget), t = (k: string) => String(f.get(k) ?? '').trim(), name = t('name'), cat = t('cat') as Cat, bought = t('bought'); if (!name) return setNote('Give it a name first'); if (bought > today) return;
    const tags = readTags(f);
    onAdd({ id: newId(), name, cat, img: photo?.img || artFor(name, cat), wears: withWear([], t('worn')), brand: t('brand'), price: price(t('price')), bought, size: '', material, ...tags, color: tags.color ?? colorFrom(name),
      ...(photo && canPaint && { photo: { orig: photo.orig, ...(f.get('paint') && { paint: 'requested' as const }) } }) }); onClose();
  };
  return <><div className="top"><h2>Add a piece</h2><CloseButton onClick={onClose} /></div>
    <form className="form two" ref={form} onSubmit={submit}>
      <label className="wide">Photo<input type="file" accept="image/*" onChange={e => pick(e.target.files?.[0])} /></label>
      {photo && <div className="wide shot"><img className="preview" src={src(photo.img)} alt="Your photo on paper" /><div>
        {claude?.images && <button type="button" className="outline" disabled={busy} onClick={fill}>Fill in with Claude</button>}
        {canPaint && <label className="check"><input type="checkbox" name="paint" defaultChecked />Paint it as a watercolor</label>}</div></div>}
      <p className="status wide" role="status">{note}</p>
      <label className="wide">Name<input name="name" required maxLength={60} /></label><label className="wide">Category<select name="cat">{CATS.map(c => <option key={c}>{c}</option>)}</select></label>
      <Tags />
      <label>Brand<input name="brand" maxLength={60} /></label><label>Price<input name="price" type="number" min="0" step=".01" inputMode="decimal" /></label>
      <label>Bought<input name="bought" type="date" max={today} /></label><label>Last worn<input name="worn" type="date" max={today} /></label>
      <button className="solid wide" disabled={busy}>Add to closet</button>
    </form></>;
}
