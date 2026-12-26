import { useState, type CSSProperties } from 'react';
import { goneIn, review, spending, streaks, toLetGo } from './insights';
import { addDays, costPerWear, iso, lastLabel, longDate, money, plural, shortDate, src } from './lib';
import { HEX, type Gone, type LetGo, type Outfit, type Piece } from './types';

interface Props { pieces: Piece[]; outfits: Outfit[]; letgo: LetGo; goLet: (p: Piece, how: Gone['how']) => void; onKeep: (id: string, until: string) => void }
const Pic = ({ p }: { p: Piece }) => <div className="art still"><img src={src(p.img)} alt="" width="768" height="1024" loading="lazy" /></div>;
const monthName = (m: number) => new Date(2000, m, 1).toLocaleDateString('en-US', { month: 'long' });
export function Insights({ pieces, outfits, letgo, goLet, onKeep }: Props) {
  const [ask, setAsk] = useState<{ id: string; how: Gone['how'] } | null>(null), [note, setNote] = useState('');
  const year = iso().slice(0, 4), s = spending(pieces, letgo), old = toLetGo(pieces, letgo), gone = goneIn(letgo), r = review(pieces, outfits), k = streaks(pieces);
  const list = (title: string, l: Piece[]) => <div><h3>{title}</h3>{l.length ? <ol className="rank">{l.map(p => <li key={p.id}><Pic p={p} /><span>{p.name}<small>{plural(p.wears.length, 'wear')}</small></span><b>{p.wears.length ? money(costPerWear(p)!) : 'Not worn'}</b></li>)}</ol> : <p className="soft">Add prices to see this</p>}</div>;
  return <div className="sections">
    <section><div className="head"><h2>Spending</h2></div>
      <dl className="figures">{([['Spent this year', money(s.year)], ['Closet value', money(s.value)], ['Resting 90+ days', money(s.resting)], ['Average per wear', s.average === null ? '–' : money(s.average)]] as const).map(([a, b]) => <div key={a}><dt className="cap">{a}</dt><dd>{b}</dd></div>)}</dl>
      <div className="duo">{list('Best value per wear', s.best)}{list('Costliest per wear', s.costliest)}</div></section>
    <section><div className="head"><h2>Let go</h2><span className="cap">{gone} let go in {year}</span></div>
      <p className="status" role="status">{note}</p>
      {old.length ? <div className="letgo">{old.map(p => <article key={p.id}><Pic p={p} /><div><h3>{p.name}</h3><p className="soft">{p.wears.length ? `${lastLabel(p)}, on ${longDate(p.wears[0])}` : `Never worn. Bought ${longDate(p.bought!)}`}</p>
        {ask?.id === p.id ? <div className="row"><button className="link danger" onClick={() => { goLet(p, ask.how); setAsk(null); setNote(`${p.name} ${ask.how.toLowerCase()} and removed from your closet`); }}>{ask.how === 'Sold' ? 'Yes, sold' : 'Yes, donated'}</button><button className="link" onClick={() => setAsk(null)}>Cancel</button></div>
          : <div className="row"><button className="link" onClick={() => setAsk({ id: p.id, how: 'Donated' })}>Donate</button><button className="link" onClick={() => setAsk({ id: p.id, how: 'Sold' })}>Sell</button><button className="link" onClick={() => { onKeep(p.id, addDays(iso(), 183)); setNote(`Keeping ${p.name}. It won’t come up again for 6 months`); }}>Keep</button></div>}</div></article>)}</div>
        : <p className="empty">Nothing has gone a full year unworn</p>}</section>
    <section><div className="head"><h2>{year} in review</h2></div>
      {r.wears ? <><div className="review"><p className="huge"><b>{r.wears.toLocaleString('en-US')}</b><span>{r.wears === 1 ? 'wear' : 'wears'} logged</span></p>
        <dl className="lines"><div><dt className="cap">Pieces worn</dt><dd>{r.worn} of {r.of}</dd></div><div><dt className="cap">Busiest month</dt><dd>{r.busiest ? `${monthName(r.busiest.month)}, ${plural(r.busiest.wears, 'wear')}` : '–'}</dd></div><div><dt className="cap">Most worn outfit</dt><dd>{r.outfit ? `${r.outfit.name}, ${plural(r.outfit.wears, 'time')}` : 'None yet'}</dd></div></dl></div>
        <div className="mixbar"><h3>Color mix</h3><div className="barline" aria-hidden="true">{r.colors.map(c => <i key={c.name} style={{ flexGrow: c.pct, '--c': HEX[c.name] ?? '#cfc8b8' } as CSSProperties} />)}</div>
          <ul>{r.colors.map(c => <li key={c.name}><i className="swatch" style={{ '--c': HEX[c.name] ?? '#cfc8b8' } as CSSProperties} aria-hidden="true" />{c.name} {c.pct}%</li>)}</ul></div>
        <div className="podium">{r.top.map(([p, n]) => <figure key={p.id}><Pic p={p} /><figcaption>{p.name}<small>{plural(n, 'wear')}</small></figcaption></figure>)}</div></> : <p className="empty">Nothing worn yet this year</p>}</section>
    <section><div className="head"><h2>Wear streaks</h2><span className="cap">Last 12 weeks, from {shortDate(k.weeks[0])}</span></div>
      {k.groups.some(g => g.rows.length) ? k.groups.filter(g => g.rows.length).map(g => <div key={g.name} className="streaks"><h3>{g.name}</h3><ul>{g.rows.map(({ piece, on, weeks, run }) => <li key={piece.id}><Pic p={piece} /><span>{piece.name}</span><span className="dots" role="img" aria-label={`Worn in ${weeks} of the last 12 weeks`}>{on.map((x, i) => <i key={i} className={x ? 'on' : ''} />)}</span><small>{run > 1 ? `${run} weeks running` : `${weeks} of 12 weeks`}</small></li>)}</ul></div>) : <p className="empty">Nothing worn in the last 12 weeks</p>}</section>
  </div>;
}
