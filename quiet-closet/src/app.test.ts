import { describe, expect, it } from 'vitest';
import { costPerWear, daysAgo, daysSince, fade, iso, lastLabel, money, resting, toneFrom, webLink, withWear } from './lib';
import { samplePieces, samplePrefs, sampleOutfits, sampleWishes, tidyPieces } from './sample';
import { describeStyle, findGaps, keyOf, learn, outfitCount, scoreMix, sorters, suggest } from './stylist';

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
    expect(p).toMatchObject({ name: 'My shirt', brand: '', price: null, size: 'M', tone: 'indigo' });
    expect(() => tidyPieces({})).toThrow();
  });
  it('sorts by cost with unpriced pieces last', () => expect([...pieces, { ...by('tee'), id: 'x', price: null }].sort(sorters.cost).at(-1)!.id).toBe('x'));
  it('only lets web links through', () => { expect(webLink('javascript:alert(1)')).toBe(''); expect(webLink('https://a.com/x')).toBe('https://a.com/x'); expect(toneFrom('Gray wool hat')).toBe('grey'); });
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
    const s = describeStyle(pieces, samplePrefs()); expect(s.summary).toMatch(/^Mostly (blues and neutrals|neutrals and blues), built around your light wash jeans$/);
    expect(Object.fromEntries(s.facts)).toMatchObject({ 'Favorite pairing': 'Light wash jeans + Canvas sneakers', 'Go-to shoes': 'Canvas sneakers', 'Learned from': '3 choices' });
    expect(describeStyle(pieces, none).summary).toBe('Still learning'); expect(sampleOutfits()).toHaveLength(3);
  });
  it('finds the two sample gaps and counts outfits', () => {
    expect(findGaps(pieces, sampleWishes(), []).map(g => g.key)).toEqual(['chinos', 'tote']);
    expect(findGaps(pieces, [], ['chinos']).map(g => g.key)).toEqual(['boots', 'turtleneck', 'tote']);
    expect((['Tops', 'Bottoms', 'Shoes', 'Outerwear', 'Accessories'] as const).map(c => outfitCount(pieces, c))).toEqual([6, 8, 12, 24, 24]);
  });
});
