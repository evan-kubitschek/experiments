import { useEffect, useState, type FormEvent } from 'react';
import { claudeTrouble, onClaude, useClaude } from './claude';
import { iso } from './lib';
import { dayOf, findPlace, forecastPrompt, hint, NoPlace, openMeteo, readClaude, SKY_NAMES, temp } from './weather';
import { SKIES, type Sky, type Weather } from './types';

const SUN = 'M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8', CLOUD = 'M7 16.5a4 4 0 0 1-.3-8 5.5 5.5 0 0 1 10.6 1.2 3.4 3.4 0 0 1-.3 6.8z';
const ICON: Record<Sky, string> = { clear: SUN, partly: `${CLOUD}M14.5 4.2a4 4 0 0 1 5.8 5M17 1.8v1.4M22 5.2l-1.2.7`, cloudy: CLOUD, fog: 'M4 8h16M6 12h12M4 16h16', rain: `${CLOUD}M8.5 19.5l-.8 2M12.5 19.5l-.8 2M16.5 19.5l-.8 2`, snow: `${CLOUD}M8 20.5h.01M12 21.5h.01M16 20.5h.01`, storm: `${CLOUD}M12.5 17.5l-2 2.7h3l-2 2.7` };
export const SkyIcon = ({ sky }: { sky: Sky }) => <svg className="sky" viewBox="0 0 24 24" role="img" aria-label={SKY_NAMES[sky]}><path d={ICON[sky]} /></svg>;

export function WeatherStrip({ w, set }: { w: Weather; set: (f: (w: Weather) => Weather) => void }) {
  const [mode, setMode] = useState<'' | 'city' | 'hand'>(''), [note, setNote] = useState(''), [busy, setBusy] = useState(false), claude = useClaude(), day = dayOf(w);
  const run = async (f: () => Promise<Partial<Weather>>) => {
    setBusy(true); setNote(onClaude ? 'Claude is looking up the forecast' : 'Getting the forecast');
    try { const r = await f(); if (!r.days?.length) throw new NoPlace(); set(x => ({ ...x, lat: undefined, lon: undefined, links: [], ...r, at: Date.now() })); setMode(''); setNote(''); }
    catch (e) { setNote(e instanceof NoPlace ? 'No forecast found for that place. Try the city and state.' : onClaude ? claudeTrouble(e) : 'Couldn’t get the forecast. Check your connection, or enter it yourself.'); }
    setBusy(false);
  };
  const direct = (p: { place: string; lat: number; lon: number }) => run(async () => ({ ...p, ...await openMeteo(p.lat, p.lon), source: 'open-meteo' as const }));
  const look = (city: string) => {
    if (!onClaude) return run(async () => { const p = await findPlace(city); return { ...p, ...await openMeteo(p.lat, p.lon), source: 'open-meteo' as const }; });
    if (!claude?.search) return setNote('Claude can’t search the web here, so enter today’s weather yourself.');
    return run(async () => ({ ...readClaude(await claude.ask(forecastPrompt(city), { webSearch: true }), city), source: 'claude' as const }));
  };
  // Open-Meteo is free to ask, so it refreshes by itself. Asking Claude uses your plan, so that waits for a click.
  useEffect(() => { if (!onClaude && w.source === 'open-meteo' && w.lat != null && w.lon != null && Date.now() - w.at > 108e5) direct({ place: w.place, lat: w.lat, lon: w.lon }); }, []);
  const here = () => { setBusy(true); setNote('Finding you'); navigator.geolocation.getCurrentPosition(p => direct({ place: 'Your location', lat: p.coords.latitude, lon: p.coords.longitude }), () => { setBusy(false); setNote('Your location isn’t available. Search for a city instead.'); }, { timeout: 9000 }); };
  const city = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const c = String(new FormData(e.currentTarget).get('city')).trim(); if (c) look(c); };
  const hand = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget), n = (k: string) => Number(f.get(k)), F = (v: number) => Math.round(w.unit === 'C' ? v * 1.8 + 32 : v), hi = F(n('hi')), lo = F(n('lo'));
    if (lo > hi) return setNote('The low can’t be above the high');
    set(x => ({ ...x, now: null, source: 'you', links: [], at: Date.now(), days: [{ date: iso(), hi, lo, rain: n('rain'), sky: f.get('sky') as Sky }, ...x.days.filter(d => d.date !== iso())] })); setMode(''); setNote('');
  };
  const asking = mode || (day ? '' : 'city'), old = w.at > 0 && iso(new Date(w.at)) !== iso();
  return <div className="weather">
    {!asking && day && <><SkyIcon sky={day.sky} /><p className="now">{w.now != null && !old ? temp(w.now, w.unit) : SKY_NAMES[day.sky]}</p>
      <div><p>{[w.now != null && !old && SKY_NAMES[day.sky], `High ${temp(day.hi, w.unit)}, low ${temp(day.lo, w.unit)}`, `${day.rain}% chance of rain`].filter(Boolean).join(' · ')}</p><p className="soft">{hint(day)}</p></div>
      <div className="row end">{w.source !== 'you' && w.place && <button className="link" disabled={busy} onClick={() => (w.lat != null && w.lon != null && !onClaude ? direct({ place: w.place, lat: w.lat, lon: w.lon }) : look(w.place))}>Update</button>}<button className="link" onClick={() => { setNote(''); setMode('city'); }}>{w.source === 'you' || !w.place ? 'Change' : w.place}</button><button className="link" aria-label={`Show ${w.unit === 'F' ? 'Celsius' : 'Fahrenheit'}`} onClick={() => set(x => ({ ...x, unit: x.unit === 'F' ? 'C' : 'F' }))}>°{w.unit === 'F' ? 'C' : 'F'}</button></div></>}
    {asking === 'city' && <form className="row ask" onSubmit={city}><label className="sort"><span className="cap">Weather for</span><input name="city" required maxLength={60} placeholder="City, state" defaultValue={w.place === 'Your location' ? '' : w.place} /></label>
      <button className="outline" disabled={busy}>Get forecast</button>{!onClaude && 'geolocation' in navigator && <button type="button" className="link" disabled={busy} onClick={here}>Use my location</button>}<button type="button" className="link" onClick={() => { setNote(''); setMode('hand'); }}>Enter it yourself</button>{day && <button type="button" className="link" onClick={() => setMode('')}>Cancel</button>}</form>}
    {asking === 'hand' && <form className="row ask" onSubmit={hand}>{([['hi', 'High', -80, 140], ['lo', 'Low', -80, 140], ['rain', 'Rain %', 0, 100]] as const).map(([k, l, min, max]) => <label key={k} className="sort num"><span className="cap">{l}</span><input name={k} type="number" required min={min} max={max} /></label>)}
      <label className="sort"><span className="cap">Sky</span><select name="sky">{SKIES.map(s => <option key={s} value={s}>{SKY_NAMES[s]}</option>)}</select></label><button className="outline">Use this</button><button type="button" className="link" onClick={() => setMode(day ? '' : 'city')}>Cancel</button></form>}
    <p className="soft small credit" role="status">{note || (!asking && day && (w.source === 'open-meteo' ? <>Weather from <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a></> : w.source === 'claude' ? <>Looked up by Claude{old ? ` on ${new Date(w.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}. Update for the latest` : ''}{w.links?.map((l, i) => { let h = ''; try { h = new URL(l).hostname.replace(/^www\./, ''); } catch { return null; } return <span key={i}> · <a href={l} target="_blank" rel="noopener noreferrer">{h}</a></span>; })}</> : 'Entered by you'))}</p>
  </div>;
}
