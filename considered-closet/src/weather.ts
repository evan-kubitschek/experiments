import { addDays, iso, isDay } from './lib';
import { SKIES, type Day, type Piece, type Sky, type Weather } from './types';

// ---- reading a forecast ----
const SKY_OF = (c: number): Sky => (c <= 1 ? 'clear' : c === 2 ? 'partly' : c === 3 ? 'cloudy' : c <= 48 ? 'fog' : c >= 95 ? 'storm' : (c >= 71 && c <= 77) || c === 85 || c === 86 ? 'snow' : 'rain');
export const SKY_NAMES: Record<Sky, string> = { clear: 'Clear', partly: 'Partly cloudy', cloudy: 'Cloudy', fog: 'Fog', rain: 'Rain', snow: 'Snow', storm: 'Storms' };
const get = async (url: string) => { const r = await fetch(url, { signal: AbortSignal.timeout(9000) }); if (!r.ok) throw new Error(`weather ${r.status}`); return r.json(); };
const STATES = Object.fromEntries('AL Alabama,AK Alaska,AZ Arizona,AR Arkansas,CA California,CO Colorado,CT Connecticut,DE Delaware,DC District of Columbia,FL Florida,GA Georgia,HI Hawaii,ID Idaho,IL Illinois,IN Indiana,IA Iowa,KS Kansas,KY Kentucky,LA Louisiana,ME Maine,MD Maryland,MA Massachusetts,MI Michigan,MN Minnesota,MS Mississippi,MO Missouri,MT Montana,NE Nebraska,NV Nevada,NH New Hampshire,NJ New Jersey,NM New Mexico,NY New York,NC North Carolina,ND North Dakota,OH Ohio,OK Oklahoma,OR Oregon,PA Pennsylvania,RI Rhode Island,SC South Carolina,SD South Dakota,TN Tennessee,TX Texas,UT Utah,VT Vermont,VA Virginia,WA Washington,WV West Virginia,WI Wisconsin,WY Wyoming'.toLowerCase().split(',').map(s => [s.slice(0, 2), s.slice(3)]));
export interface Found { name: string; admin1?: string; country?: string; country_code?: string; latitude: number; longitude: number }
/** The result that fits "City, ST", "City, State" or "City, Country"; otherwise the best-known one. */
export const pickPlace = (l: Found[], rest: string[]) => l.find(x => rest.every(w => (STATES[w] && x.country_code === 'US' && x.admin1?.toLowerCase() === STATES[w]) || x.country_code?.toLowerCase() === w || (w.length > 2 && [x.admin1, x.country].some(v => v?.toLowerCase().startsWith(w))))) ?? l[0];
export class NoPlace extends Error {}
export async function findPlace(city: string): Promise<{ place: string; lat: number; lon: number }> {
  const [name, ...rest] = city.split(',').map(s => s.trim().toLowerCase()), l = (await get(`https://geocoding-api.open-meteo.com/v1/search?count=10&language=en&format=json&name=${encodeURIComponent(name)}`)).results ?? [];
  const r = pickPlace(l, rest); if (!r) throw new NoPlace();
  return { place: [r.name, r.admin1 ?? r.country].filter(Boolean).join(', '), lat: r.latitude, lon: r.longitude };
}
export function readOpenMeteo(j: { current?: { temperature_2m?: number }; daily: Record<string, (number | string | null)[]> }): Pick<Weather, 'now' | 'days'> {
  const d = j.daily; return { now: j.current?.temperature_2m ?? null, days: d.time.map((t, i) => ({ date: String(t), hi: Math.round(Number(d.temperature_2m_max[i])), lo: Math.round(Number(d.temperature_2m_min[i])), rain: Number(d.precipitation_probability_max[i] ?? 0), sky: SKY_OF(Number(d.weather_code[i])) })) };
}
export const openMeteo = async (lat: number, lon: number) => readOpenMeteo(await get(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&temperature_unit=fahrenheit&timezone=auto&forecast_days=7`));

export const forecastPrompt = (city: string, today = iso()) => `Search the web for the current 7-day weather forecast for this place: ${JSON.stringify(city)}.
Reply with only a JSON object, using figures from a forecast you found, never typical averages or guesses:
{"place": "City, Region", "now": current temperature in °F or null, "days": [{"date": "YYYY-MM-DD", "hi": high in °F, "lo": low in °F, "rain": chance of rain or snow 0 to 100, "sky": one of ${JSON.stringify(SKIES)}}], "sources": ["https://…"]}
Start with ${today} and end with ${addDays(today, 6)}. Leave out any day you have no forecast for. If you find none, reply {"days": []}.`;
/** Claude's answer is text from the web, so only plausible numbers and https links get through. */
export function readClaude(v: unknown, city: string): Pick<Weather, 'place' | 'now' | 'days' | 'links'> {
  const o = (v ?? {}) as Record<string, unknown>, n = (x: unknown, lo: number, hi: number) => typeof x === 'number' && x >= lo && x <= hi, last = addDays(iso(), 6);
  const days = (Array.isArray(o.days) ? o.days : []).filter(d => d && isDay(String(d.date)) && d.date >= iso() && d.date <= last && n(d.hi, -80, 140) && n(d.lo, -80, 140) && d.lo <= d.hi && SKIES.includes(d.sky))
    .map(d => ({ date: String(d.date), hi: Math.round(d.hi), lo: Math.round(d.lo), rain: n(d.rain, 0, 100) ? Math.round(d.rain) : 0, sky: d.sky as Sky }));
  return { place: typeof o.place === 'string' && o.place ? o.place.slice(0, 60) : city, now: n(o.now, -80, 140) ? Math.round(o.now as number) : null, days, links: (Array.isArray(o.sources) ? o.sources : []).filter((s): s is string => typeof s === 'string' && s.startsWith('https://')).slice(0, 2) };
}

// ---- using it ----
export const dayOf = (w: Weather, date = iso()) => w.days.find(d => d.date === date) ?? null;
export const temp = (f: number, unit: 'F' | 'C') => `${Math.round(unit === 'C' ? (f - 32) / 1.8 : f)}°`;
const mean = (d: Day) => (d.hi + d.lo) / 2;
export function hint(d: Day): string {
  const feel = (d.hi * 2 + d.lo) / 3, wet = d.rain >= 50 || d.sky === 'rain' || d.sky === 'storm';
  if (d.sky === 'snow') return 'Snow, so boots and your warmest coat';
  if (feel < 46) return wet ? 'Cold and wet, so warm layers and boots' : 'Cold, so wool and a coat';
  if (feel < 59) return wet ? 'Cool and rainy, so a layer and boots' : 'Cool, so a light layer';
  if (!wet && d.hi - d.lo >= 25) return 'Cool start and warmer later, so bring a layer';
  if (feel < 72) return wet ? 'Mild with rain, so boots over canvas' : 'Mild, so a layer is optional';
  return wet ? 'Warm with showers, so light pieces and closed shoes' : 'Warm, so light pieces and no layer';
}
/** How warm a piece is, from -1 to 1, read from its name and material. */
export const warmth = (p: Pick<Piece, 'name' | 'material' | 'cat'>) => {
  const t = `${p.name} ${p.material ?? ''}`.toLowerCase();
  return /wool|knit|sweater|cashmere|fleece|down|puffer|parka|boot|turtleneck|corduroy|alpaca|merino|flannel/.test(t) ? 1 : /linen|\btee\b|t-shirt|tank|shorts|sandal|silk|skirt|sleeveless/.test(t) ? -1 : 0;
};
export function weatherFit(p: Pick<Piece, 'name' | 'material' | 'cat'>, d: Day): number {
  const m = mean(d), need = m < 42 ? 1 : m < 60 ? .5 : m < 73 ? -.2 : -1, t = `${p.name} ${p.material ?? ''}`.toLowerCase(), wet = d.rain >= 50 || d.sky === 'snow' || d.sky === 'storm';
  let s = -Math.abs(warmth(p) - need) * .6;
  if (p.cat === 'Outerwear') s += m >= 73 ? -1.5 : m < 42 && /coat|parka|puffer/.test(t) ? .8 : 0;
  if (wet) s += /boot|rain|waterproof/.test(t) ? 1 : p.cat === 'Shoes' || /suede|silk/.test(t) ? (/canvas|suede|silk/.test(t) ? -.8 : -.2) : 0;
  return s;
}
