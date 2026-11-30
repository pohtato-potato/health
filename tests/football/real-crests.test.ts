// 17 Nov: every real club's crest is its own drawing of its real badge, never a generic shape or a shared drawing.
import { describe, expect, it } from 'vitest';
import { clubCrest, clubCrestHtml, installCrestFallback, hasRealCrest, realCrest } from '../../src/football/art/crest';
import { ART } from '../../src/art/manifest';
import { crestArtId } from '../../src/football/art/tonightArt';
import { onDark, REAL_CRESTS } from '../../src/football/art/realCrests';
import { WORLD_CHAMPS_2, CONT_REAL } from '../../src/football/data/continental';
import { CLUBS, worldDef } from '../../src/football/data/load';
import { WORLD_CLUBS } from '../../src/football/data/world';

const real = [...WORLD_CLUBS.map(worldDef), ...WORLD_CHAMPS_2, ...CONT_REAL, ...CLUBS.filter((c) => c.kind === 'real')];
const ids = [...new Set(real.map((c) => c.id))];

describe('real clubs’ crests', () => {
  it('every real club the app can show has its own drawn crest', () => {
    expect(ids.length).toBeGreaterThanOrEqual(135);
    for (const id of ids) expect(hasRealCrest(id), id).toBe(true);
    for (const c of real) expect(realCrest(c, 28), c.id).toContain('fb-rc');
  });

  it('no two clubs share a drawing, and none is a bare outline with letters', () => {
    const seen = new Map<string, string>();
    for (const id of ids) {
      const body = REAL_CRESTS[id];
      expect(seen.get(body), `${id} draws the same as ${seen.get(body)}`).toBeUndefined();
      seen.set(body, id);
      // A motif or field beyond one outline and its letters.
      expect((body.match(/<(path|circle)/g) ?? []).length, id).toBeGreaterThanOrEqual(2);
    }
  });

  it('only real clubs are drawn: no crest is kept for a club that is not in the data', () => {
    for (const id of Object.keys(REAL_CRESTS)) expect(ids, id).toContain(id);
  });

  it('two crests on one page keep their own clips', () => {
    const c = real.find((x) => x.id === 'bar')!;
    const clipIds = (s: string) => [...s.matchAll(/clipPath id="([^"]+)"/g)].map((m) => m[1]);
    const a = clipIds(clubCrest(c, 40)), b = clipIds(clubCrest(c, 40));
    expect(a.length).toBeGreaterThan(0);
    for (const id of a) expect(b).not.toContain(id);
  });

  it('words around a ring point at their own path in each render, never the other copy', () => {
    const c = real.find((x) => x.id === 'bay')!;
    const ids = (s: string) => [...s.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
    const refs = (s: string) => [...s.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
    const a = clubCrest(c, 28), b = clubCrest(c, 28);
    expect(refs(a).length).toBe(2);
    for (const r of refs(a)) { expect(ids(a)).toContain(r); expect(ids(b)).not.toContain(r); }
  });

  it('dark and black club colours are lifted so the outline shows on the night page', () => {
    expect(onDark('#000000')).toBe('#f3eee6');
    expect(onDark('#ffe600')).toBe('#ffe600');
    const navy = onDark('#1c2c5b');
    expect(navy).not.toBe('#1c2c5b');
    expect(navy).not.toBe('#f3eee6');
  });

  describe('painted crests (HTML contexts only)', () => {
    const painted = real.find((c) => crestArtId(c.id))!;
    const unpainted = { ...painted, id: 'zz-no-painting' };
    const own = CLUBS.find((c) => c.kind === 'own')!;

    it('a painted club gives an <img> with the versioned painting url', () => {
      const s = clubCrestHtml(painted, 40);
      const e = ART[`fb-crest-${painted.id}`];
      expect(s).toMatch(/^<span class="fb-crest-pw"><img /);
      expect(s).toContain('class="fb-crest-p"');
      expect(s).toContain('width="40" height="40"');
      expect(s).toContain('alt=""');
      expect(s).toContain('loading="lazy"');
      expect(s).toContain('decoding="async"');
      expect(s).toContain(`${e.src}?v=${e.v}`);
    });

    it('the drawn crest sits beside the painting in one wrapper, for the error swap', () => {
      const s = clubCrestHtml(painted, 40);
      const bare = (x: string) => x.replace(/rc1-\d+/g, 'rc1');
      expect(bare(s)).toContain(bare(clubCrest(painted, 40)));
      expect(s.indexOf('<img')).toBeLessThan(s.indexOf('<svg'));
      expect(s.endsWith('</svg></span>')).toBe(true);
    });

    it('one capture-phase error listener marks the wrapper failed', () => {
      const added: { type: string; fn: (e: unknown) => void; cap: unknown }[] = [];
      const doc = { addEventListener: (type: string, fn: (e: unknown) => void, cap: unknown) => added.push({ type, fn, cap }) };
      installCrestFallback(doc as never);
      installCrestFallback(doc as never);
      expect(added).toHaveLength(1);
      expect(added[0].type).toBe('error');
      expect(added[0].cap).toBe(true);
      const marked: string[] = [];
      const wrap = { classList: { add: (c: string) => marked.push(c) } };
      added[0].fn({ target: { tagName: 'IMG', classList: { contains: (c: string) => c === 'fb-crest-p' }, closest: () => wrap } });
      expect(marked).toEqual(['failed']);
    });

    it('the SVG function stays an SVG for a painted club (safe to nest in another SVG)', () => {
      const s = clubCrest(painted, 40);
      expect(s).toMatch(/^<svg /);
      expect(s).not.toContain('<img');
    });

    it('a club with no painting gets today\'s drawing', () => {
      expect(clubCrestHtml(unpainted, 40)).toBe(clubCrest(unpainted, 40));
      expect(clubCrestHtml(unpainted, 40)).toContain('<svg');
    });

    it('Brabo\'s own crest stays drawn', () => {
      expect(clubCrestHtml(own, 40, { step: 2, opt: 'b' })).toBe(clubCrest(own, 40, { step: 2, opt: 'b' }));
    });
  });
});

describe('painted crest markup is stable', () => {
  it('gives the same string for the same club and size, so React keeps the <img> and its failed mark', () => {
    const painted = CLUBS.find((c) => c.kind !== 'own' && crestArtId(c.id))!;
    expect(clubCrestHtml(painted, 40)).toBe(clubCrestHtml(painted, 40));
    expect(clubCrestHtml(painted, 40)).not.toBe(clubCrestHtml(painted, 64));
  });
});
