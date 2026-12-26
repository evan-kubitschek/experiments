import { useState, type CSSProperties } from 'react';
import { CATS, COLORS, OCCASIONS, PALETTE, PATTERNS, SEASONS, TYPES, type Cat, type Occasion, type Piece, type Season } from './types';

export const Swatch = ({ hex }: { hex: string }) => <i className="swatch" aria-hidden="true" style={{ '--c': hex } as CSSProperties} />;
/** Category and type. The types on offer follow the category. */
export function Kind({ cat: c0 = 'Tops', type }: { cat?: Cat; type?: string }) {
  const [cat, setCat] = useState<Cat>(c0);
  return <><label>Category<select name="cat" value={cat} onChange={e => setCat(e.target.value as Cat)}>{CATS.map(c => <option key={c}>{c}</option>)}</select></label>
    <label>Type<select name="type" key={cat} defaultValue={cat === c0 ? type : ''}><option value="">Choose</option>{TYPES[cat].map(t => <option key={t}>{t}</option>)}</select></label></>;
}
/** Color, pattern, occasions and seasons: plain radio buttons and checkboxes underneath, so forms and keyboards just work. */
export function Tags({ p }: { p?: Piece }) {
  return <>
    <fieldset className="wide colors"><legend>Color</legend>{Object.entries(PALETTE).map(([f, l]) => <div key={f} role="group" aria-label={f}><span className="cap">{f}</span><div>{Object.entries(l).map(([c, hex]) => <label key={c} title={c}><input type="radio" name="color" value={c} defaultChecked={p?.color === c} /><Swatch hex={hex} /><span>{c}</span></label>)}</div></div>)}</fieldset>
    <Chips name="pattern" title="Pattern" all={PATTERNS} on={p?.pattern ? [p.pattern] : []} one />
    <Chips name="occasions" title="Occasions" all={OCCASIONS} on={p?.occasions} /><Chips name="seasons" title="Seasons" all={SEASONS} on={p?.seasons} />
  </>;
}
const Chips = ({ name, title, all, on, one }: { name: string; title: string; all: readonly string[]; on?: string[]; one?: boolean }) => <fieldset className="wide chips"><legend>{title}</legend><div>{all.map(o => <label key={o}><input type={one ? 'radio' : 'checkbox'} name={name} value={o} defaultChecked={on?.includes(o)} /><span>{o}</span></label>)}</div></fieldset>;
export const readTags = (f: FormData) => { const c = String(f.get('color') ?? ''), cat = f.get('cat') as Cat, type = String(f.get('type') ?? ''); return { color: COLORS.includes(c) ? c : undefined, type: TYPES[cat]?.includes(type) ? type : '', pattern: String(f.get('pattern') ?? ''), occasions: f.getAll('occasions') as Occasion[], seasons: f.getAll('seasons') as Season[] }; };
