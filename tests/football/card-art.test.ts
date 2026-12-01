import { describe, expect, it } from 'vitest';
import { ART } from '../../src/art/manifest';
import { ALBUM_CARDS } from '../../src/football/content/album';
import { LOANS } from '../../src/football/content/loans';
import { albumPainting, cardBack, cardPainting, loanPainting, loanScene, PACK_WRAP, TUNNEL } from '../../src/football/art/cardArt';

const ids = Object.keys(ART);
const UNITS = ['Pace', 'Power', 'Fuel', 'Rest', 'Routine', 'Shape'] as const;

describe('card art manifest', () => {
  it('has every card painting', () => {
    expect(ids.filter((k) => k.startsWith('fb-card-'))).toHaveLength(51);
    expect(ids.filter((k) => k.startsWith('fb-alb-'))).toHaveLength(29);
    expect(ids.filter((k) => k.startsWith('fb-back-'))).toHaveLength(2);
    expect(PACK_WRAP in ART).toBe(true);
    expect(TUNNEL in ART).toBe(true);
    expect(ids.filter((k) => /^fb-loan-(arrive|bye)-/.test(k))).toHaveLength(12);
  });
  it('has a loan painting for every loan', () => {
    for (const l of LOANS) expect(loanPainting(l.id), l.id).toBe(`fb-loan-${l.id}`);
    expect(ids.filter((k) => k.startsWith('fb-loan-') && !/^fb-loan-(arrive|bye)-/.test(k))).toHaveLength(60);
  });
  it('has an arrive and a bye scene for every unit', () => {
    for (const u of UNITS) {
      expect(loanScene(u, 'arrive')).toBe(`fb-loan-arrive-${u.toLowerCase()}`);
      expect(loanScene(u, 'bye')).toBe(`fb-loan-bye-${u.toLowerCase()}`);
    }
  });
  it('album paintings are real album cards of prism, icon or legend', () => {
    const alb = ids.filter((k) => k.startsWith('fb-alb-'));
    for (const k of alb) {
      const card = ALBUM_CARDS.find((c) => `fb-alb-${c.id}` === k);
      expect(card, k).toBeDefined();
      expect(['prism', 'icon', 'legend']).toContain(card!.rarity);
      expect(albumPainting(card!.id)).toBe(k);
    }
  });
});

describe('cardPainting', () => {
  it('maps kind:rest to its painting', () => {
    expect(cardPainting('ex:rdl')).toBe('fb-card-rdl');
    expect(cardPainting('fuel:dinner')).toBe('fb-card-dinner');
    expect(cardPainting('pace:steps')).toBe('fb-card-steps');
  });
  it('matches habits by name', () => {
    expect(cardPainting('habit:any-uuid', 'Fibre husk daily')).toBe('fb-card-fibre');
    expect(cardPainting('habit:any-uuid', 'Creatine')).toBe('fb-card-creatine');
    expect(cardPainting('habit:any-uuid', 'Eye drops')).toBe('fb-card-eye-drops');
    expect(cardPainting('habit:x', 'Read 10 pages')).toBeUndefined();
    expect(cardPainting('habit:x')).toBeUndefined();
  });
  it('gives nothing for an unknown card', () => expect(cardPainting('ex:not-a-real-one')).toBeUndefined());
});

describe('cardBack', () => {
  it('is stable per seed and uses both backs', () => {
    expect(cardBack('s1')).toBe(cardBack('s1'));
    const seen = new Set(Array.from({ length: 20 }, (_, i) => cardBack(`seed-${i}`)));
    expect(seen).toEqual(new Set(['fb-back-rose', 'fb-back-beams']));
  });
});
