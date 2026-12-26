import type { CSSProperties } from 'react';
import { COLORS, OCCASIONS, PALETTE, SEASONS, type Occasion, type Piece, type Season } from './types';

export const Swatch = ({ hex }: { hex: string }) => <i className="swatch" aria-hidden="true" style={{ '--c': hex } as CSSProperties} />;
/** Color, occasions and seasons: plain radio buttons and checkboxes underneath, so forms and keyboards just work. */
export function Tags({ p }: { p?: Piece }) {
  return <>
    <fieldset className="wide colors"><legend>Color</legend>{Object.entries(PALETTE).map(([f, l]) => <div key={f} role="group" aria-label={f}><span className="cap">{f}</span><div>{Object.entries(l).map(([c, hex]) => <label key={c} title={c}><input type="radio" name="color" value={c} defaultChecked={p?.color === c} /><Swatch hex={hex} /><span>{c}</span></label>)}</div></div>)}</fieldset>
    <Chips name="occasions" title="Occasions" all={OCCASIONS} on={p?.occasions} /><Chips name="seasons" title="Seasons" all={SEASONS} on={p?.seasons} />
  </>;
}
const Chips = ({ name, title, all, on }: { name: string; title: string; all: readonly string[]; on?: string[] }) => <fieldset className="wide chips"><legend>{title}</legend><div>{all.map(o => <label key={o}><input type="checkbox" name={name} value={o} defaultChecked={on?.includes(o)} /><span>{o}</span></label>)}</div></fieldset>;
export const readTags = (f: FormData) => { const c = String(f.get('color') ?? ''); return { color: COLORS.includes(c) ? c : undefined, occasions: f.getAll('occasions') as Occasion[], seasons: f.getAll('seasons') as Season[] }; };
