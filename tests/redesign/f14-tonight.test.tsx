import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { heroLook, TonightHero, type HeroSide } from '../../src/screens/football/TonightHero';

// Invented clubs and numbers.
const us: HeroSide = { name: 'Brabo', crest: '<svg aria-label="our crest"></svg>', pos: 3, form: ['W', 'D', 'W'], ink: '#ff9a4d' };
const them: HeroSide = { name: 'Harbour Town', crest: '<svg aria-label="their crest"></svg>', pos: 4, form: ['L', 'W'], ink: '#93c3dc' };
const where = 'League · Day 7 of 42 · away';
const html = (look: 'stadium' | 'poster' | 'split', extra = {}) =>
  renderToStaticMarkup(<TonightHero look={look} us={us} them={them} where={where} chance={{ p: [31, 26, 43], usual: false }} {...extra} />);

describe('Tonight hero (f14-stadium, f14-poster, f14-split)', () => {
  it('most matches use Stadium; cups and big nights Poster; rivalries Split', () => {
    expect(heroLook({ comp: 'league', rival: false, big: false })).toBe('stadium');
    expect(heroLook({ comp: 'event', rival: false, big: false })).toBe('stadium');
    expect(heroLook({ comp: 'bigcup', rival: false, big: false })).toBe('poster');
    expect(heroLook({ comp: 'league', rival: false, big: true })).toBe('poster');
    expect(heroLook({ comp: 'league', rival: true, big: true })).toBe('split');
  });

  it('Stadium: both crests whole, both names and the fixture as text', () => {
    const h = html('stadium');
    expect(h).toContain('aria-label="our crest"');
    expect(h).toContain('aria-label="their crest"');
    expect(h).toMatch(/<b class="lth-nm">Brabo<\/b><small>3rd · W D W<\/small>/);
    expect(h).toContain('Harbour Town');
    expect(h).toMatch(/<p class="lth-where">League<span>Day 7 of 42 · away<\/span><\/p>/);
  });

  it('the chance as numbers with words, and the crowd and beams hidden from readers', () => {
    const h = html('stadium');
    expect(h).toContain('role="img" aria-label="31% win, 26% draw, 43% loss"');
    expect(h).toContain('<b>43%</b><span>loss</span>');
    expect(h).toContain('Tonight’s chance, as it stands');
    expect(h).toMatch(/class="lth-stand" aria-hidden="true"/);
    expect(h).toMatch(/class="lth-bm l" aria-hidden="true"/);
  });

  it('Poster: crests whole in medallions, the chance as three numbers, the largest marked', () => {
    const h = html('poster', { tag: 'Top-of-the-table clash' });
    expect(h).toContain('data-look="poster"');
    expect((h.match(/class="lth-med /g) ?? []).length).toBe(2);
    expect(h).toMatch(/<div class="big"[^>]*><b>43%<\/b>/);
    expect(h).toContain('Top-of-the-table clash');
    expect(h).toContain(`<p class="lth-chip">${where}</p>`);
  });

  it('Split: two halves and bubbles, the bolt decoration only', () => {
    const h = html('split');
    expect(h).toContain('class="lth-h a"');
    expect(h).toContain('class="lth-h b"');
    expect(h).toMatch(/class="lth-bolt"[^>]*aria-hidden="true"/);
    expect(h).toContain('class="lth-bub" role="img"');
  });

  it('renders with no data: no opponent yet, no chance, no table', () => {
    const h = renderToStaticMarkup(<TonightHero look="stadium" us={{ name: 'Brabo', crest: '<svg></svg>', ink: '#ff9a4d' }} where="Friendly" />);
    expect(h).toContain('Drawn on the night');
    expect(h).toContain('lth-unknown');
    expect(h).not.toContain('lth-board');
    expect(h).not.toContain('<small>');
    expect(h).not.toMatch(/>0%?</);
  });
});

describe('Tonight hero, painted (Phase 2 task 3)', () => {
  const art = 'fb-home-s1-r0';
  const rings = { closed: 2, of: 4 as const };
  const painted = (look: 'stadium' | 'poster' | 'split', extra = {}) => html(look, { art, rings, ...extra });

  it('Stadium with a painting: the painting sits behind, the drawn stand, lamps and pitch are gone', () => {
    const h = painted('stadium');
    expect(h).toContain('class="lth-art"');
    expect(h).toContain('class="painting');
    expect(h).toContain('fb-home-s1-r0.webp');
    expect(h).not.toContain('lth-stand');
    expect(h).not.toContain('lth-lamp');
    expect(h).not.toContain('lth-pitch');
    expect(h).toContain('aria-label="our crest"');
    expect(h).toContain('Harbour Town');
  });

  it('says how many rings are closed, and the chance big in the club orange', () => {
    const h = painted('stadium');
    expect(h).toContain('2 of 4 closed');
    expect(h).toMatch(/class="lth-big"[^>]*>31%</);
    expect(h).toContain('role="img" aria-label="31% win, 26% draw, 43% loss"');
  });

  it('without a painting id the drawn stadium renders as before', () => {
    const h = html('stadium', { rings });
    expect(h).toContain('lth-stand');
    expect(h).toContain('lth-lamp');
    expect(h).not.toContain('class="lth-art"');
    expect(h).not.toContain('closed');
  });

  it('an id with no painting in the manifest falls back to the drawn stadium', () => {
    const h = html('stadium', { art: 'nope', rings });
    expect(h).toContain('lth-stand');
  });

  it('a painted cup, final or derby night takes the painted layout, not the drawn poster or split', () => {
    const p = painted('poster', { art: 'fb-night-final' });
    expect(p).toContain('lth-painted');
    expect(p).not.toContain('lth-seam');
    expect(p).toContain('data-look="stadium"');
    const s = painted('split', { art: 'fb-night-derby' });
    expect(s).toContain('lth-painted');
    expect(s).not.toContain('lth-bolt');
  });

  it('only paintings that wake carry the rings label', () => {
    expect(painted('poster', { art: 'fb-night-cup' })).not.toContain('of 4 closed');
    expect(painted('stadium')).toContain('2 of 4 closed');
  });

  it('a poster night with no painting keeps the drawn poster', () => {
    expect(html('poster')).toContain('lth-seam');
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
    const h = html('stadium', { artPending: true });
    expect(h).toContain('lth-painted');
    expect(h).toContain('Harbour Town');
    expect(h).not.toContain('<img');
    expect(h).not.toContain('lth-stand');
  });
});
