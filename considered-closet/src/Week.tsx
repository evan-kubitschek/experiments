import { addDays, iso, parseDay, src } from './lib';
import { keyOf, suggest } from './stylist';
import { dayOf, temp } from './weather';
import { SkyIcon } from './WeatherStrip';
import type { Occasion, Piece, Plan, Prefs, Weather } from './types';

interface Props { pieces: Piece[]; prefs: Prefs; plan: Plan; setPlan: (f: (p: Plan) => Plan) => void; weather: Weather; avoid: string[]; able: boolean; wear: (ids: string[]) => void }
const occasion = (d: string): Occasion => ([0, 6].includes(parseDay(d).getDay()) ? 'Weekend' : 'Work');
export function Week({ pieces, prefs, plan, setPlan, weather, avoid, able, wear }: Props) {
  const today = iso(), days = Array.from({ length: 7 }, (_, i) => addDays(today, i)), by = new Map(pieces.map(p => [p.id, p]));
  const idsOf = (p: Plan, d: string) => { const l = (p[d] ?? '').split('|').filter(Boolean); return l.length && l.every(id => by.has(id)) ? l : null; };   // a plan missing a piece is no plan
  const make = (p: Plan, d: string) => {
    const others = days.filter(x => x !== d).flatMap(x => idsOf(p, x) ?? []), day = dayOf(weather, d), taken = [...avoid, ...days.map(x => keyOf(idsOf(p, x) ?? []))];
    return suggest(pieces, prefs, { layer: !day || (day.hi + day.lo) / 2 < 68 || day.rain >= 50, rediscover: false, avoid: new Set(taken), day, occasion: occasion(d), used: new Set(others) });
  };
  const fill = (l: string[]) => setPlan(p => { const next = { ...p }; for (const d of l) { const ids = make(next, d); if (ids) next[d] = ids.join('|'); } return next; });
  const empty = days.filter(d => !idsOf(plan, d));
  return <section><div className="head"><h2>This week</h2><button className="outline" disabled={!able || !empty.length} onClick={() => fill(empty)}>Plan the week</button></div>
    <ol className="week" tabIndex={0} aria-label="Outfits for the next 7 days">{days.map((d, i) => { const ids = idsOf(plan, d), f = dayOf(weather, d), dt = parseDay(d), name = i ? dt.toLocaleDateString('en-US', { weekday: 'long' }) : 'Today', worn = !!ids?.every(id => by.get(id)!.wears.includes(d)); return <li key={d}>
      <h3>{name}</h3><p className="soft">{dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} · {occasion(d)}</p>
      <p className="sky-row">{f ? <><SkyIcon sky={f.sky} /><span>{temp(f.hi, weather.unit)} / {temp(f.lo, weather.unit)}</span></> : <span className="soft">No forecast</span>}</p>
      <div className="planned">{ids?.map(id => <div key={id} className="art still"><img src={src(by.get(id)!.img)} alt={by.get(id)!.name} title={by.get(id)!.name} width="768" height="1024" loading="lazy" /></div>)}</div>
      <div className="acts">{ids ? <>{i === 0 && <button className="link" disabled={worn} onClick={() => wear(ids)}>{worn ? 'Worn' : 'Wear'}</button>}{!worn && <button className="link" aria-label={`Another for ${name}`} onClick={() => fill([d])}>Another</button>}<button className="link" aria-label={`Clear ${name}`} onClick={() => setPlan(p => { const n = { ...p }; delete n[d]; return n; })}>Clear</button></> : <button className="link" aria-label={`Plan ${name}`} disabled={!able} onClick={() => fill([d])}>Plan</button>}</div>
    </li>; })}</ol></section>;
}
