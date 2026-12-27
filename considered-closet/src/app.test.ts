import { describe, expect, it } from 'vitest';
import { costPerWear, daysAgo, daysSince, fade, iso, lastLabel, money, resting, colorFrom, offSeason, seasonOf, webLink, withWear } from './lib';
import { samplePieces, samplePrefs, sampleOutfits, sampleWishes, tidyOutfits, tidyPieces } from './sample';
import { earned, percents, review, spending, streaks, toLetGo } from './insights';
import { SEASONS, type Day, type Piece, type Season, type Wish } from './types';
import { pickPlace, readClaude, readOpenMeteo } from './weather';
import { type When, describeStyle, findGaps, keyOf, learn, outfitCount, scoreMix, sorters, suggest } from './stylist';

const pieces = samplePieces(), by = (id: string) => pieces.find(p => p.id === id)!, none = { piece: {}, pair: {}, choices: 0 };
describe('pieces', () => {
  it('matches the acceptance numbers', () => {
    expect(pieces).toHaveLength(12);
    expect(pieces.filter(resting).map(p => p.id)).toEqual(['cardigan', 'skirt', 'jacket', 'scarf']);
    expect(money(costPerWear(by('sweater'))!)).toBe('$12.08');
  });
  it('labels, fades and formats', () => {
    expect([0, 1, 59, 60, 130].map(n => lastLabel({ wears: [daysAgo(n)] }))).toEqual(['Worn today', 'Worn yesterday', 'Worn 59 days ago', 'Worn 2 months ago', 'Worn 4 months ago']);
    expect(lastLabel({ wears: [] })).toBe('Never worn');
    expect([3, 120, 200].map(n => fade({ wears: [daysAgo(n)] }))).toEqual([0, 1, 1]); expect(fade({ wears: [] })).toBe(1);
    expect([money(99.5), money(100), money(1240)]).toEqual(['$99.50', '$100', '$1,240']);
    expect(daysSince({ wears: [daysAgo(400)] })).toBe(400);
  });
  it('keeps wears unique, newest first and never in the future', () => {
    expect(withWear([daysAgo(5)], daysAgo(2))).toEqual([daysAgo(2), daysAgo(5)]);
    expect(withWear([iso()], iso())).toEqual([iso()]);
    expect(withWear([], daysAgo(-1))).toEqual([]); expect(withWear([], '2026-02-31')).toEqual([]);
  });
  it('fills gaps in saved sample pieces without touching edits', () => {
    const [p] = tidyPieces([{ id: 'shirt', name: 'My shirt', cat: 'Tops', img: 'closet/shirt.webp', wears: [], brand: '', price: null }]);
    expect(p).toMatchObject({ name: 'My shirt', brand: '', price: null, size: 'M', color: 'Indigo', occasions: ['Work', 'Dinner'] });
    expect(() => tidyPieces({})).toThrow();
  });
  it('sorts by cost with unpriced pieces last', () => expect([...pieces, { ...by('tee'), id: 'x', price: null }].sort(sorters.cost).at(-1)!.id).toBe('x'));
  it('only lets web links through', () => { expect(webLink('javascript:alert(1)')).toBe(''); expect(webLink('https://a.com/x')).toBe('https://a.com/x'); expect(['Gray wool hat', 'Pale blue scarf', 'Oatmeal knit', 'Hat'].map(colorFrom)).toEqual(['Grey', 'Pale blue', 'Cream', undefined]); });
});
describe('stylist', () => {
  it('learns pieces at half weight and pairs at full weight', () => expect(learn(none, ['b', 'a'], 4)).toEqual({ piece: { a: 2, b: 2 }, pair: { 'a|b': 4 }, choices: 1 }));
  it('scores as written', () => {
    const p = learn(none, ['shirt', 'loafers'], 4), zero = () => 0;
    expect(scoreMix([by('shirt'), by('loafers')], p, false, zero)).toBeCloseTo(.6 + 2 * Math.tanh(2 / 6) * 1.2 + Math.tanh(4 / 5) * 1.5);
    expect(scoreMix([by('scarf')], none, true, zero)).toBeCloseTo(1.4);
    expect(scoreMix([by('loafers')], none, true, zero)).toBeCloseTo(60 / 90);
  });
  it('never repeats an avoided mix and runs out cleanly', () => {
    const few = pieces.filter(p => ['shirt', 'tee', 'jeans', 'sneakers', 'coat', 'scarf'].includes(p.id)), avoid = new Set<string>(); let m;
    while ((m = suggest(few, samplePrefs(), { layer: true, rediscover: false, avoid }))) { expect(avoid.has(keyOf(m))).toBe(false); expect(m).toContain('coat'); avoid.add(keyOf(m)); }
    expect(avoid.size).toBe(4);
  });
  it('needs a top, a bottom and shoes', () => expect(suggest(pieces.filter(p => p.cat !== 'Shoes'), none, { layer: true, rediscover: false, avoid: new Set() })).toBeNull());
  it('describes the sample style', () => {
    const s = describeStyle(pieces, samplePrefs()); expect(s.summary).toMatch(/^Mostly (blue and neutral|neutral and blue) colors, built around your light wash jeans$/);
    expect(Object.fromEntries(s.facts)).toMatchObject({ 'Favorite pairing': 'Light wash jeans + Canvas sneakers', 'Go-to shoes': 'Canvas sneakers', 'Learned from': '3 choices' });
    expect(describeStyle(pieces, none).summary).toBe('Still learning'); expect(sampleOutfits()).toHaveLength(3);
  });
  it('finds the two sample gaps and counts outfits', () => {
    expect(findGaps(pieces, sampleWishes(), []).map(g => g.key)).toEqual(['chinos', 'tote']);
    expect(findGaps(pieces, [], ['chinos']).map(g => g.key)).toEqual(['boots', 'turtleneck', 'tote']);
    expect((['Tops', 'Bottoms', 'Shoes', 'Outerwear', 'Accessories'] as const).map(c => outfitCount(pieces, c))).toEqual([6, 8, 12, 24, 24]);
  });
  it('respects occasion, season and weather, and lets untagged pieces suit anything', () => {
    const zero = () => 0, score = (id: string, when: When) => scoreMix([by(id)], none, false, zero, when), cold: Day = { date: iso(), hi: 34, lo: 22, rain: 0, sky: 'clear' }, wet = { ...cold, hi: 60, lo: 50, rain: 90, sky: 'rain' as const };
    expect(score('tee', { occasion: 'Work' })).toBeCloseTo(-2.5); expect(score('coat', { occasion: 'Gym' })).toBe(0); expect(score('coat', { season: 'Summer' })).toBe(-2);
    expect(score('coat', { day: cold })).toBeGreaterThan(score('jacket', { day: cold })); expect(score('sweater', { day: cold })).toBeGreaterThan(score('tee', { day: cold })); expect(score('loafers', { day: wet })).toBeGreaterThan(score('sneakers', { day: wet }));
  });
  it('knows the seasons', () => { expect(['01', '03', '06', '09', '12'].map(m => seasonOf(`2026-${m}-15`))).toEqual(['Winter', 'Spring', 'Summer', 'Fall', 'Winter']); expect([[], ['Summer'], [...SEASONS]].map(s => offSeason({ seasons: s as Season[] }, 'Winter'))).toEqual([false, true, false]); });
  it('keeps a painted look only when it is usable', () => {
    const t = (look: unknown) => tidyOutfits([{ id: 'a', pieces: ['x'], wears: [], look }])[0].look;
    expect(t({ img: '/_blob/a1', paint: 'ready' })).toEqual({ img: '/_blob/a1', paint: 'ready' }); expect(t({ paint: 'requested' })).toEqual({ paint: 'requested' }); expect(t({ img: 'http://x', paint: 'ready' })).toBeUndefined(); expect(t(undefined)).toBeUndefined();
  });
  it('fills in type and pattern for samples only, keeps edits, and drops what does not fit', () => expect(tidyPieces([{ id: 'tee', cat: 'Tops', wears: [] }, { id: 'shirt', cat: 'Tops', wears: [], type: '', pattern: 'Check' }, { id: 'x', name: 'Knit', cat: 'Tops', wears: [] }, { id: 'y', name: 'Knit', cat: 'Shoes', wears: [], type: 'Sweater', pattern: 'Plaid' }]).map(p => [p.type, p.pattern]))
    .toEqual([['Tee', 'Solid'], ['', 'Check'], [undefined, undefined], ['', '']]));
  it('upgrades pieces saved before colors and tags', () => expect(tidyPieces([{ id: 'x', name: 'Hat', cat: 'Tops', img: 'a', wears: [], tone: 'camel' }, { id: 'tee', wears: [], tone: 'white' }]).map(p => [p.color, p.occasions, 'tone' in p])).toEqual([['Camel', [], false], ['White', ['Weekend', 'Gym'], false]]));
});
const bare = (id: string, o: Partial<Piece>): Piece => ({ id, name: id, cat: 'Tops', img: '', wears: [], ...o });
it('starts new pieces in full color, and fades them if they are never worn', () => {
  const id = `p${Date.now().toString(36)}abcde`, old = `p${(Date.now() - 200 * 864e5).toString(36)}abcde`, w = { wears: [] };
  expect([fade({ ...w, id }), fade({ ...w, id: old }), fade({ ...w, id, bought: daysAgo(300) }), fade({ ...w, id: 'scarf', bought: daysAgo(1) }), fade(w)]).toEqual([0, 1, 1, 0, 1]);
  expect([resting({ ...w, id }), resting({ ...w, id: old })]).toEqual([false, true]);
});
describe('insights', () => {
  const gone = { log: {}, keep: {} };
  it('adds up spending', () => {
    const l = [bare('a', { price: 100, bought: '2026-03-01', wears: [daysAgo(1), daysAgo(2)] }), bare('b', { price: 50, bought: '2025-01-01' }), bare('c', {})];
    expect(spending(l, { log: { z: { name: 'z', how: 'Sold', date: '2026-04-01', price: 7, bought: '2026-01-02' } }, keep: {} }, '2026')).toMatchObject({ year: 107, value: 150, resting: 50, average: 75 });
    expect(spending(l, gone).best.map(p => p.id)).toEqual(['a']); expect(spending(l, gone).costliest.map(p => p.id)).toEqual(['a', 'b']);
  });
  it('suggests letting go only after a year, and honors Keep', () => {
    const l = [bare('old', { wears: [daysAgo(365)] }), bare('near', { wears: [daysAgo(364)] }), bare('never', { bought: daysAgo(400) }), bare('new', { bought: daysAgo(10) }), bare('unknown', {})];
    expect(toLetGo(l, gone).map(p => p.id)).toEqual(['old', 'never']); expect(toLetGo(l, { log: {}, keep: { old: daysAgo(-5), never: daysAgo(1) } }).map(p => p.id)).toEqual(['never']);
  });
  it('reviews a year', () => {
    const l = [bare('a', { color: 'Navy', wears: ['2026-03-02', '2026-03-01', '2025-01-01'] }), bare('b', { wears: ['2026-05-01'] }), bare('c', {})];
    expect(review(l, [{ id: 'o', name: 'Out', pieces: ['a'], wears: ['2026-03-01'], created: '' }], '2026')).toMatchObject({ wears: 3, worn: 2, of: 3, colors: [{ name: 'Navy', pct: 67 }, { name: 'No color', pct: 33 }], busiest: { month: 2, wears: 2 }, outfit: { name: 'Out', wears: 1 } });
    expect(percents([1, 1, 1]).reduce((a, b) => a + b)).toBe(100); expect(review([], []).busiest).toBeNull();
  });
  it('counts streaks by Monday weeks', () => {   // 2026-12-23 is a Wednesday
    const s = streaks([bare('a', { wears: ['2026-12-20', '2026-12-13', '2026-11-29'] }), bare('b', { wears: ['2026-12-21', '2026-12-20'] })], '2026-12-23'), rows = s.groups[2].rows;
    expect(s.weeks[11]).toBe('2026-12-21'); expect(rows.map(r => [r.piece.id, r.weeks, r.run])).toEqual([['a', 3, 2], ['b', 2, 2]]);
  });
  it('earns a wish with wears logged after it was saved', () => { const l = [bare('a', { wears: [iso(), daysAgo(1)] }), bare('b', { wears: [iso()] })]; expect(earned({ added: iso(), had: 1 } as Wish, l)).toBe(1); expect(earned({ added: daysAgo(3) } as Wish, l)).toBe(3); });
});
describe('weather', () => {
  it('finds the right city', () => {
    const at = (admin1: string, country_code = 'US', country = 'United States') => ({ name: 'Portland', admin1, country, country_code, latitude: 0, longitude: 0 }), l = [at('Oregon'), at('Maine'), at('Victoria', 'AU', 'Australia')];
    expect([['me'], ['maine'], ['australia'], ['or', 'us'], []].map(r => pickPlace(l, r).admin1)).toEqual(['Maine', 'Maine', 'Victoria', 'Oregon', 'Oregon']);
  });
  it('reads Open-Meteo', () => expect(readOpenMeteo({ current: { temperature_2m: 41.2 }, daily: { time: ['2026-12-26'], weather_code: [61], temperature_2m_max: [48.6], temperature_2m_min: [35.1], precipitation_probability_max: [80] } })).toEqual({ now: 41.2, days: [{ date: '2026-12-26', hi: 49, lo: 35, rain: 80, sky: 'rain' }] }));
  it('accepts only sensible answers from Claude', () => {
    const ok = { date: iso(), hi: 50, lo: 40, rain: 20, sky: 'cloudy' };
    expect(readClaude({ place: 'Denver', now: 900, days: [ok, { ...ok, hi: 'hot' }, { ...ok, date: daysAgo(3) }, { ...ok, sky: '<b>' }, { ...ok, hi: 10 }], sources: ['javascript:x', 'https://a.com'] }, 'x')).toEqual({ place: 'Denver', now: null, days: [ok], links: ['https://a.com'] });
    expect(readClaude(null, 'Rome')).toMatchObject({ place: 'Rome', days: [] });
  });
});
