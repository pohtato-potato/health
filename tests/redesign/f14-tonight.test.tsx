import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { awayGlow, TonightHero, type HeroSide } from '../../src/screens/football/TonightHero';
import { RESULT_INK } from '../../src/ui/inks';

// Invented clubs and numbers.
const us: HeroSide = { name: 'Brabo', crest: '<svg aria-label="our crest"></svg>', pos: 3, form: ['W', 'D', 'W'], ink: '#ff9a4d' };
const them: HeroSide = { name: 'Harbour Town', crest: '<svg aria-label="their crest"></svg>', pos: 4, form: ['L', 'W'], ink: '#93c3dc' };
const where = 'League · Day 7 of 42 · away';
const html = (extra = {}) =>
  renderToStaticMarkup(<TonightHero us={us} them={them} where={where} chance={{ p: [31, 26, 43], usual: false }} {...extra} />);

// Spec 5 (art-led redesign): one hero for every night. The drawn Stadium, Poster and Split (and heroLook, which chose
// between them) are gone, so their tests are replaced by these.
describe('Tonight hero (spec 5)', () => {
  it('both crests whole, both names, position and form, and the fixture as text', () => {
    const h = html();
    expect(h).toContain('aria-label="our crest"');
    expect(h).toContain('aria-label="their crest"');
    expect(h).toMatch(/<b class="lth-nm">Brabo<\/b><small>3rd · W D W<\/small>/);
    expect(h).toContain('Harbour Town');
    expect(h).toMatch(/<p class="lth-where">League<span>Day 7 of 42 · away<\/span><\/p>/);
  });

  it('the chance as one big figure with the split, each in its result ink, and a word for each', () => {
    const h = html();
    expect(h).toContain('role="img" aria-label="31% win, 26% draw, 43% loss"');
    expect(h).toContain(`<b class="fig lth-big" style="color:${RESULT_INK.win}">31%</b>`);
    expect(h).toMatch(new RegExp(`style="color:${RESULT_INK.draw}"><b class="fig">26%</b> draw`));
    expect(h).toMatch(new RegExp(`style="color:${RESULT_INK.loss}"><b class="fig">43%</b> loss`));
    expect(h).toContain('Tonight’s chance, as it stands');
  });

  it('the away end glows brighter the better the chance, and is only there with a chance', () => {
    expect(awayGlow(10)).toBeLessThan(awayGlow(41));
    expect(awayGlow(41)).toBeLessThan(awayGlow(80));
    expect(awayGlow(0)).toBeGreaterThan(0);
    expect(awayGlow(200)).toBe(awayGlow(100));
    expect(html()).toContain(`--glow:${awayGlow(31)}`);
    expect(html({ chance: undefined })).not.toContain('lth-awayend');
  });

  it('renders with no data: no opponent yet, no chance, no table', () => {
    const h = renderToStaticMarkup(<TonightHero us={{ name: 'Brabo', crest: '<svg></svg>', ink: '#ff9a4d' }} where="Friendly" />);
    expect(h).toContain('Drawn on the night');
    expect(h).toContain('lth-unknown');
    expect(h).not.toContain('lth-pc');
    expect(h).not.toContain('<small>');
    expect(h).not.toMatch(/>0%?</);
  });

  it('a top-of-the-table tag shows when there is one', () => {
    expect(html({ tag: 'Top-of-the-table clash' })).toContain('Top-of-the-table clash');
  });
});

describe('Tonight hero, painted', () => {
  const art = 'fb-home-s1-r0';
  const rings = { closed: 2, of: 4 as const };
  const painted = (extra = {}) => html({ art, rings, ...extra });

  it('the painting sits behind, in the wake layer, with both crests above it', () => {
    const h = painted();
    expect(h).toContain('class="lth-art"');
    expect(h).toContain('class="painting');
    expect(h).toContain('fb-home-s1-r0.webp');
    expect(h).toContain('lth-painted');
    expect(h).toContain('aria-label="our crest"');
    expect(h).toContain('Harbour Town');
  });

  it('says how many rings are closed', () => {
    expect(painted()).toContain('2 of 4 closed');
  });

  it('a cup, final, derby or tournament painting takes the same hero; only paintings that wake carry the rings label', () => {
    for (const id of ['fb-night-final', 'fb-night-derby', 'fb-night-cup', 'fb-night-tournament']) {
      const h = painted({ art: id });
      expect(h, id).toContain('lth-painted');
      expect(h, id).not.toContain('of 4 closed');
    }
  });
});

describe('Tonight hero, with no painting', () => {
  // A home night before the club has moved to its ground has no painting by design (tonightArt is undefined).
  it('falls back to a plain night ground in the crest plate colours: never empty, never a painting', () => {
    for (const h of [html(), html({ art: undefined, rings: { closed: 2, of: 4 } }), html({ art: 'nope' })]) {
      expect(h).toContain('lth-plain');
      expect(h).toContain('lth-nightsky');
      expect(h).not.toContain('<img');
      expect(h).not.toContain('lth-art');
      expect(h).not.toContain('of 4 closed');
      expect(h).toContain('aria-label="our crest"');
      expect(h).toContain('Harbour Town');
      expect(h).toContain('31%');
    }
  });
  it('the plain ground uses the crest plate colours', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync('src/styles/tonight-art.css', 'utf8');
    expect(css).toMatch(/\.lth-nightsky \{[^}]*var\(--crest-ground\)/);
  });
});

describe('waking and warming', () => {
  it('warms the three wake paintings of the home stage, and nothing before the move', async () => {
    const { wakeArtIds } = await import('../../src/football/art/tonightArt');
    expect(wakeArtIds({ home: true, moved: true, done: [], oppId: 'x' })).toEqual(['fb-home-s1-r0', 'fb-home-s1-r2', 'fb-home-s1-r4']);
    expect(wakeArtIds({ home: true, moved: false, done: [], oppId: 'x' })).toEqual([]);
    expect(wakeArtIds({ home: false, moved: true, done: [], oppId: 'no-such-club' })).toEqual([]);
    // `moved` gates only the home ground: an opponent's three paintings are warmed before the move too
    const { ART } = await import('../../src/art/manifest');
    const away = Object.keys(ART).find((k) => /^fb-ground-.+-dark$/.test(k))!.slice(10, -5);
    const ids = [`fb-ground-${away}-dark`, `fb-ground-${away}-half`, `fb-ground-${away}-full`];
    expect(wakeArtIds({ home: false, moved: false, done: [], oppId: away })).toEqual(ids);
    expect(wakeArtIds({ home: false, moved: true, done: [], oppId: away })).toEqual(ids);
  });

  it('the wake layer holds one painting at first, keyed by its id', async () => {
    const { WakeArt } = await import('../../src/screens/football/WakeArt');
    const h = renderToStaticMarkup(<WakeArt id="fb-home-s1-r2" />);
    expect((h.match(/class="lth-art-l"/g) ?? []).length).toBe(1);
    expect(h).toContain('fb-home-s1-r2.webp');
  });
});

describe('pending painting', () => {
  it('artPending renders the shell with the text and no painting', () => {
    const h = html({ artPending: true });
    expect(h).toContain('lth-painted');
    expect(h).toContain('Harbour Town');
    expect(h).not.toContain('<img');
    expect(h).not.toContain('lth-stand');
  });
});
