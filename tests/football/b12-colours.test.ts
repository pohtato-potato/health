import { describe, expect, it } from 'vitest';
import { registerClubs, type ClubDef } from '../../src/football/data/load';
import { WORLD_CLUBS } from '../../src/football/data/world';
import { BAND_COLOUR, contrast, kitOf, kitVars, markBand, ratingBand } from '../../src/football/look/colours';
import { OWN } from '../../src/football/store/season';

const def = (id: string, colours: string[]): ClubDef => ({
  id, name: id, short: id.toUpperCase(), nickname: id, city: '', country: 'EN', founded: 1900, ground: '', colours, crest: '', tier: 1,
  rating: 70, elite: false, style: 'press', kind: 'quirky', lore: '', sponsor: '', kitMaker: '', sponsorReal: false, kitReal: false,
  known: [], shrinks: {}, presses: {},
});

describe('contrast', () => {
  it('matches the WCAG extremes and is symmetric', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#ffffff', '#000000')).toBeCloseTo(21, 5);
    expect(contrast('#777777', '#777777')).toBeCloseTo(1, 5);
    expect(contrast('#ff0000', '#ffffff')).toBeCloseTo(3.998, 2);
  });
});

describe('kitOf', () => {
  it('gives Brabo its orange and violet, under either id', () => {
    expect(kitOf(OWN)).toMatchObject({ k: '#ff8a1f', t: '#7b4fd6' });
    expect(kitOf('brabo')).toMatchObject({ k: '#ff8a1f', t: '#7b4fd6' });
    expect(kitOf('brabo').i).toBe('#000000');
  });

  it('gives a club its own two colours', () => {
    // A club that white text already reads on keeps its colours exactly.
    const c = WORLD_CLUBS.find((x) => contrast(x.colours[0], '#ffffff') >= 4.5)!;
    expect(kitOf(c.id)).toMatchObject({ k: c.colours[0], t: c.colours[1] });
  });

  it('falls back for an unknown id, a missing colour and a malformed one, without throwing', () => {
    expect(() => kitOf('no-such-club')).not.toThrow();
    expect(kitOf('no-such-club')).toEqual({ k: '#3a3f5c', t: '#ffffff', i: '#ffffff' });
    registerClubs([def('b12-none', []), def('b12-bad', ['red', '#12']), def('b12-half', ['#112233'])]);
    expect(kitOf('b12-none')).toMatchObject({ k: '#3a3f5c', t: '#ffffff' });
    expect(kitOf('b12-bad')).toMatchObject({ k: '#3a3f5c', t: '#ffffff' });
    expect(kitOf('b12-half')).toMatchObject({ k: '#112233', t: '#ffffff' });
  });

  it('picks the text colour that contrasts more', () => {
    registerClubs([def('b12-dark', ['#101010', '#ffffff']), def('b12-light', ['#f0f0f0', '#000000'])]);
    expect(kitOf('b12-dark').i).toBe('#ffffff');
    expect(kitOf('b12-light').i).toBe('#000000');
  });

  it('keeps text on the club colour at 4.5:1 or more, for every club in the world', () => {
    for (const c of WORLD_CLUBS) {
      const { k, i } = kitOf(c.id);
      expect(contrast(k, i), `${c.id} ${k} on ${i}`).toBeGreaterThanOrEqual(4.5);
    }
    const own = kitOf(OWN);
    expect(contrast(own.k, own.i)).toBeGreaterThanOrEqual(4.5);
  });

  it('kitVars is the three custom properties', () => {
    const v = kitVars(OWN);
    expect(v).toEqual({ '--k': '#ff8a1f', '--t': '#7b4fd6', '--i': '#000000' });
  });
});

describe('bands', () => {
  it('marks: 9 and up, 7, 6, below', () => {
    expect([10, 9, 8.9, 7, 6.9, 6, 5.9, 1].map(markBand)).toEqual(['gr', 'gr', 'gd', 'gd', 'ok', 'ok', 'pr', 'pr']);
  });
  it('ratings: 82 and up, 78, below', () => {
    expect([99, 82, 81, 78, 77, 40].map(ratingBand)).toEqual(['gr', 'gr', 'gd', 'gd', 'ok', 'ok']);
  });
  it('the four colours', () => {
    expect(BAND_COLOUR).toEqual({ gr: '#3fbf7f', gd: '#9ed36a', ok: '#f2c46d', pr: '#e5484d' });
  });
  it('dark text reads on every band colour and on the three result colours', () => {
    for (const c of [...Object.values(BAND_COLOUR), '#3fbf7f', '#9aa0b4', '#e5484d']) expect(contrast(c, '#0d0f20'), c).toBeGreaterThanOrEqual(4.5);
  });
});
