import type { CSSProperties } from 'react';
import { src } from './lib';
import type { Piece } from './types';

/** Blank paper above and below the painting, as a share of its height, so rows can sit close together. */
const blank = (p: Piece) => (p.cat === 'Bottoms' || p.cat === 'Shoes' || ['Coat', 'Raincoat'].includes(p.type ?? '') ? .06 : p.cat === 'Accessories' ? .08 : .12);
const ORDER = ['Outerwear', 'Tops', 'Bottoms', 'Accessories', 'Shoes'];
export const dressed = (l: Piece[]) => [...l].sort((a, b) => ORDER.indexOf(a.cat) - ORDER.indexOf(b.cat));

/** One outfit laid out head to toe: layer beside the top, then bottoms with accessories at their sides, then shoes. Pieces never
 *  overlap, because added paintings are multiplied onto the paper and would show through each other. */
export function Look({ pieces }: { pieces: Piece[] }) {
  const of = (...c: string[]) => dressed(pieces).filter(p => c.includes(p.cat)), upper = of('Outerwear', 'Tops'), extras = of('Accessories'), lower = of('Bottoms');
  let n = 0;
  const pic = (p: Piece, w: number) => <div key={p.id} className="art still" style={{ '--w': `${w}%`, '--b': blank(p), '--d': `${n++ * 70}ms` } as CSSProperties}><img src={src(p.img)} alt={p.name} width="768" height="1024" /></div>;
  const side = (l: Piece[]) => <div className="side">{l.map(p => pic(p, 100))}</div>;
  return <div className="look">
    {upper.length > 0 && <div className="tier">{upper.map(p => pic(p, upper.length === 1 ? 62 : 100 / upper.length))}</div>}
    {lower.length + extras.length > 0 && <div className="tier">{extras.length > 1 && side(extras.filter((_, i) => i % 2))}{lower.map(p => pic(p, lower.length === 1 ? 50 : 50 / lower.length))}{extras.length > 0 && side(extras.filter((_, i) => i % 2 === 0))}</div>}
    {of('Shoes').length > 0 && <div className="tier">{of('Shoes').map(p => pic(p, 27))}</div>}
  </div>;
}
export const LookList = ({ pieces }: { pieces: Piece[] }) => <ul className="looklist">{dressed(pieces).map(p => <li key={p.id}><span className="cap">{p.type || p.cat}</span>{p.name}{p.brand && <small>{p.brand}</small>}</li>)}</ul>;
