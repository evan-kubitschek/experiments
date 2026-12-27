import { useEffect, useMemo, useRef, useState, type CSSProperties, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import { iso, plural, shortDate, src, withWear } from './lib';
import { Look, LookList } from './Look';
import { CloseButton, Modal } from './Modal';
import { canSuggest, describeStyle, keyOf, suggest } from './stylist';
import { OCCASIONS, type Occasion, type Outfit, type Piece, type Plan, type Prefs, type Weather } from './types';
import { dayOf } from './weather';
import { WeatherStrip } from './WeatherStrip';
import { Week } from './Week';

export interface Mix { ids: string[] | null; at: number; done: '' | 'saved' | 'worn'; layer: boolean; rediscover: boolean; occasion: Occasion | '' }
interface Props {
  canPaint: boolean;
  pieces: Piece[]; outfits: Outfit[]; prefs: Prefs; mix: Mix | null; skipped: Set<string>; setMix: Dispatch<SetStateAction<Mix | null>>; setOutfits: Dispatch<SetStateAction<Outfit[]>>;
  plan: Plan; setPlan: Dispatch<SetStateAction<Plan>>; weather: Weather; setWeather: Dispatch<SetStateAction<Weather>>; teach: (ids: string[], w: number) => void; wearPieces: (ids: string[]) => void; saveOutfit: (ids: string[], name?: string, worn?: boolean) => void;
}
export function Outfits({ canPaint, pieces, outfits, prefs, mix, skipped, setMix, setOutfits, teach, wearPieces, saveOutfit, plan, setPlan, weather, setWeather }: Props) {
  const [building, setBuilding] = useState(false), [open, setOpen] = useState<string | null>(null), by = useMemo(() => new Map(pieces.map(p => [p.id, p])), [pieces]), able = canSuggest(pieces);
  const saved = outfits.map(o => ({ ...o, pieces: o.pieces.filter(id => by.has(id)) })).filter(o => o.pieces.length);
  const shown = saved.find(o => o.id === open);
  const day = dayOf(weather), fresh = (o: { layer: boolean; rediscover: boolean; occasion: Occasion | '' }, also: string[] = []) => setMix({ ...o, ids: suggest(pieces, prefs, { ...o, day, avoid: new Set([...saved.map(s => keyOf(s.pieces)), ...skipped, ...also]) }), at: Date.now(), done: '' });
  const opts = { layer: mix?.layer ?? true, rediscover: mix?.rediscover ?? false, occasion: mix?.occasion ?? ('' as const) }, stale = !mix || (mix.ids ?? []).some(id => !by.has(id));
  useEffect(() => { if (able && stale) fresh(opts); });
  useEffect(() => { if (mix && !mix.ids) fresh(opts); }, [pieces.length]);   // new clothes can make new mixes
  const sky = day ? `${day.hi}/${day.lo}/${day.rain}/${day.sky}` : '', was = useRef(sky);
  useEffect(() => { if (was.current !== sky && mix && !mix.done) fresh(opts); was.current = sky; }, [sky]);     // a new forecast deserves a new look
  const ids = able && !stale ? mix.ids : null, style = describeStyle(pieces, prefs), done = mix?.done;
  const wear = () => { if (!ids) return; saveOutfit(ids, undefined, true); wearPieces(ids); teach(ids, 4); setMix({ ...mix!, done: 'worn' }); };
  const save = () => { if (!ids) return; saveOutfit(ids); teach(ids, 2); setMix({ ...mix!, done: 'saved' }); };
  const skip = () => { if (!ids) return; skipped.add(keyOf(ids)); teach(ids, -1.5); fresh(opts); };
  return <div className="sections">
    <section>
      <div className="head"><h2>Today’s suggestion</h2><div className="row"><label className="check"><input type="checkbox" checked={opts.layer} onChange={e => fresh({ ...opts, layer: e.target.checked })} />Add a layer</label><label className="check"><input type="checkbox" checked={opts.rediscover} onChange={e => fresh({ ...opts, rediscover: e.target.checked })} />Rediscover resting pieces</label><label className="sort"><span className="cap">Occasion</span><select value={opts.occasion} onChange={e => fresh({ ...opts, occasion: e.target.value as Occasion | '' })}><option value="">Any</option>{OCCASIONS.map(o => <option key={o}>{o}</option>)}</select></label></div></div>
      <WeatherStrip w={weather} set={setWeather} />
      {!able ? <p className="empty">Add at least a top, a bottom and shoes</p> : !ids ? <p className="empty">You’ve seen every new mix for now</p> : <>
        <div className="today" key={mix!.at}><Look pieces={ids.map(id => by.get(id)!)} /><div className="beside"><LookList pieces={ids.map(id => by.get(id)!)} />
        <div className="row"><button className="solid" disabled={done === 'worn'} onClick={wear}>Wear this today</button><button className="outline" disabled={!!done} onClick={save}>Save outfit</button><button className="link" disabled={!!done} onClick={skip}>Not for me</button><button className="link" onClick={() => fresh(opts, [keyOf(ids)])}>Another</button></div></div></div></>}
      <p className="status" role="status">{done === 'worn' ? 'Saved and logged for today' : done === 'saved' ? 'Saved to your outfits' : ''}</p>
    </section>
    <Week {...{ pieces, prefs, plan, setPlan, weather, able }} avoid={[...saved.map(s => keyOf(s.pieces)), ...skipped]} wear={l => { wearPieces(l); teach(l, 4); }} />
    <section><div className="head"><h2>Your style</h2></div><div className="style"><p className="summary">{style.summary}</p><dl>{style.facts.map(([k, v]) => <div key={k}><dt className="cap">{k}</dt><dd>{v}</dd></div>)}</dl></div></section>
    <section><div className="head"><h2>Saved outfits</h2><button className="outline" onClick={() => setBuilding(true)}>Build an outfit</button></div>
      {saved.length ? <div className="outfits">{saved.map(o => { const worn = o.wears[0] === iso(); return <article key={o.id}>
        <button className="strip" aria-label={`See ${o.name} head to toe`} onClick={() => setOpen(o.id)} style={{ '--n': Math.min(6, Math.max(3, o.pieces.length)) } as CSSProperties}>{o.pieces.map(id => <span key={id} className="art still"><img src={src(by.get(id)!.img)} alt={by.get(id)!.name} width="768" height="1024" loading="lazy" /></span>)}</button>
        <input className="title" aria-label="Outfit name" maxLength={60} value={o.name} onChange={e => setOutfits(l => l.map(x => (x.id === o.id ? { ...x, name: e.target.value } : x)))} onBlur={e => { if (!e.target.value.trim()) setOutfits(l => l.map(x => (x.id === o.id ? { ...x, name: 'Untitled' } : x))); }} />
        <p className="soft">{o.wears.length ? `Worn ${plural(o.wears.length, 'time')} · last ${shortDate(o.wears[0])}` : 'Not worn yet'}</p>
        <div className="row"><button className="link" disabled={worn} onClick={() => { setOutfits(l => l.map(x => (x.id === o.id ? { ...x, wears: withWear(x.wears, iso()) } : x))); wearPieces(o.pieces); teach(o.pieces, 3); }}>{worn ? 'Worn today' : 'Wear today'}</button><button className="link danger" onClick={() => setOutfits(l => l.filter(x => x.id !== o.id))}>Delete</button></div>
      </article>; })}</div> : <p className="empty">No outfits saved yet</p>}</section>
    <Modal open={!!shown} onClose={() => setOpen(null)} label={shown?.name ?? 'Outfit'}>{shown && <><div className="top"><h2>{shown.name}</h2><CloseButton onClick={() => setOpen(null)} /></div><Opened key={shown.id} outfit={shown} pieces={shown.pieces.map(id => by.get(id)!)} canPaint={canPaint} onPaint={() => setOutfits(l => l.map(o => (o.id === shown.id ? { ...o, look: { ...o.look, paint: 'requested' } } : o)))} /></>}</Modal>
    <Modal open={building} onClose={() => setBuilding(false)} label="Build an outfit" className="build">{building && <Builder pieces={pieces} onClose={() => setBuilding(false)} onSave={(name, l) => { saveOutfit(l, name); teach(l, 2.5); setBuilding(false); }} />}</Modal>
  </div>;
}
function Opened({ outfit, pieces, canPaint, onPaint }: { outfit: Outfit; pieces: Piece[]; canPaint: boolean; onPaint: () => void }) {
  const { look } = outfit, [flat, setFlat] = useState(false), worn = look?.img && !flat;
  return <div className="today">{worn ? <div className="art still me"><img src={src(look.img!)} alt={`${outfit.name}, painted on you`} width="768" height="1024" /></div> : <Look pieces={pieces} />}
    <div className="beside"><LookList pieces={pieces} />{(look?.img || canPaint) && <div className="row">{look?.img && <button className="link" onClick={() => setFlat(f => !f)}>{worn ? 'Show pieces' : 'Show on me'}</button>}
      {look?.paint === 'requested' ? <p className="soft small" role="status">Waiting to be painted. In Claude Code, say “paint my closet”.</p> : canPaint && <button className="link" onClick={onPaint}>{look?.img ? 'Paint it again' : 'Paint this look'}</button>}</div>}
      {look?.paint === 'failed' && <p className="soft small">The last painting didn’t match the outfit closely enough.</p>}</div></div>;
}
function Builder({ pieces, onClose, onSave }: { pieces: Piece[]; onClose: () => void; onSave: (name: string, ids: string[]) => void }) {
  const [name, setName] = useState(''), [sel, setSel] = useState<string[]>([]), ok = sel.length >= 2;
  const submit = (e: FormEvent) => { e.preventDefault(); if (ok && name.trim()) onSave(name.trim(), sel); };
  return <form className="builder" onSubmit={submit}><div className="top"><h2>Build an outfit</h2><CloseButton onClick={onClose} /></div>
    <div className="form"><label>Name<input required maxLength={60} placeholder="Friday dinner" value={name} onChange={e => setName(e.target.value)} /></label></div>
    <div className="picks">{pieces.map(p => { const on = sel.includes(p.id); return <button type="button" key={p.id} aria-pressed={on} onClick={() => setSel(l => (on ? l.filter(x => x !== p.id) : [...l, p.id]))}><span className="art still"><img src={src(p.img)} alt="" width="768" height="1024" /></span>{p.name}</button>; })}</div>
    <button className="solid" disabled={!ok}>{ok ? 'Save outfit' : 'Pick at least 2 pieces'}</button></form>;
}
