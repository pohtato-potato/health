import { describe, expect, it, vi } from 'vitest';
import { ART } from '../../src/art/manifest';
import { BUNDLES } from '../../src/football/ground';
import { CATALOGUE, FIRST_KITS } from '../../src/football/kits';
import { CHAIN, crestArtId, homeStage, kitArtId, logoArtId, openArtId, tonightArt, wakeLevel } from '../../src/football/art/tonightArt';

const base = { home: true, moved: true, done: [] as string[], oppId: 'new', comp: 'league' as const, derby: false, closed: 0 };
const ALL = ['river-end', 'crane-stand', 'dock-end', 'floodlights', 'roof'];

describe('homeStage', () => {
  it('chain ids exist in BUNDLES', () => {
    for (const id of ALL) expect(BUNDLES.some((b) => b.id === id), id).toBe(true);
    expect(CHAIN).toEqual(ALL);
  });
  it('counts built in order, a gap stops it', () => {
    expect(homeStage([])).toBe(1);
    expect(homeStage(['river-end', 'crane-stand'])).toBe(3);
    expect(homeStage(['river-end', 'floodlights'])).toBe(2);
    expect(homeStage(['floodlights', 'crane-stand'])).toBe(1);
    expect(homeStage(['floodlights', 'river-end', 'crane-stand'])).toBe(3);
    expect(homeStage(ALL)).toBe(6);
  });
});

describe('wakeLevel', () => {
  it('maps rings closed', () => {
    expect([0, 1, 2, 3, 4].map(wakeLevel)).toEqual([0, 0, 2, 2, 4]);
  });
});

describe('tonightArt', () => {
  it('home stage by rings', () => {
    expect(tonightArt({ ...base, done: ['river-end', 'crane-stand'], closed: 2 })).toBe('fb-home-s3-r2');
    expect(tonightArt(base)).toBe('fb-home-s1-r0');
    expect(tonightArt({ ...base, done: ALL, closed: 4 })).toBe('fb-home-s6-r4');
  });
  it('derby only after the roof', () => {
    expect(tonightArt({ ...base, derby: true, done: ['river-end'] })).toBe('fb-home-s2-r0');
    expect(tonightArt({ ...base, derby: true, done: ALL })).toBe('fb-night-derby');
  });
  it('cup, final, tournament', () => {
    expect(tonightArt({ ...base, comp: 'bigcup', done: ALL })).toBe('fb-night-cup');
    expect(tonightArt({ ...base, comp: 'bigcup', done: ['river-end'] })).toBe('fb-home-s2-r0');
    expect(tonightArt({ ...base, comp: 'bigcup', round: 'Final', done: ALL })).toBe('fb-night-final');
    expect(tonightArt({ ...base, comp: 'playoff', round: 'Playoff final' })).toBe('fb-night-final');
    expect(tonightArt({ ...base, comp: 'worldcup' })).toBe('fb-night-tournament');
  });
  it('away', () => {
    expect(tonightArt({ ...base, home: false, closed: 4 })).toBe('fb-ground-new-full');
    expect(tonightArt({ ...base, home: false, closed: 0 })).toBe('fb-ground-new-dark');
    expect(tonightArt({ ...base, home: false, closed: 2 })).toBe('fb-ground-new-half');
    expect(tonightArt({ ...base, home: false, oppId: 'quirky-fc' })).toBeUndefined();
  });
  it('tiercup and away final', () => {
    expect(tonightArt({ ...base, comp: 'tiercup', done: ALL })).toBe('fb-night-cup');
    expect(tonightArt({ ...base, home: false, comp: 'bigcup', round: 'Final' })).toBe('fb-night-final');
  });
  it('the move gates only the home ground', () => {
    expect(tonightArt({ ...base, moved: false })).toBeUndefined();
    expect(tonightArt({ ...base, moved: false, derby: true, done: ALL })).toBeUndefined();
    expect(tonightArt({ ...base, moved: false, home: false, closed: 4 })).toBe('fb-ground-new-full');
    expect(tonightArt({ ...base, moved: false, comp: 'bigcup', round: 'Final' })).toBe('fb-night-final');
    expect(tonightArt({ ...base, moved: false, comp: 'worldcup' })).toBe('fb-night-tournament');
  });
});

describe('ids', () => {
  it('crest, logo, open', () => {
    expect(crestArtId('new')).toBe('fb-crest-new');
    expect(crestArtId('nope')).toBeUndefined();
    expect(logoArtId('Garaje Martín')).toBe('fb-logo-made-garajemartin');
    expect(logoArtId('Pamesa Cerámica')).toBe('fb-logo-real-pamesaceramica');
    expect(logoArtId('Bolt & Co')).toBe('fb-logo-made-boltco');
    expect(logoArtId('Veltins')).toBeUndefined();
    expect(openArtId('night')).toBe('fb-open-night');
    expect(openArtId('zzz')).toBeUndefined();
  });
  it('kits', () => {
    expect(kitArtId({ id: 'A1', slot: 'home' }, 'studio')).toBe('fb-kit-home-studio');
    expect(kitArtId({ id: 'A1', slot: 'away' }, 'studio')).toBeUndefined();
    expect(kitArtId({ id: 'A1' }, 'studio')).toBeUndefined();
    expect(kitArtId({ id: 'T3', slot: 'third' }, 'quay')).toBe('fb-kit-purple-quay');
    expect(kitArtId({ id: 'H3', slot: 'home' }, 'studio')).toBe('fb-kit-pinstripe-studio');
    expect(kitArtId({ id: 'H1', slot: 'home' }, 'studio')).toBeUndefined();
    const a1 = CATALOGUE.find((k) => k.id === 'A1')!;
    expect(a1.slot).toBe('away');
    expect(kitArtId(a1, 'studio')).toBeUndefined();
    expect(FIRST_KITS.A1).toBeTruthy();
  });
  it('every id any combination returns exists in ART', () => {
    const ids = new Set<string>();
    for (const home of [true, false]) for (const closed of [0, 2, 4]) for (const n of [0, 1, 2, 3, 4, 5])
      for (const comp of ['league', 'bigcup', 'worldcup'] as const) for (const derby of [true, false]) {
        const id = tonightArt({ ...base, home, closed, comp, derby, done: ALL.slice(0, n) });
        if (id) ids.add(id);
      }
    expect(ids.size).toBeGreaterThan(5);
    for (const id of ids) expect(ART, id).toHaveProperty([id]);
  });
});

describe('no painting in the manifest', () => {
  it('returns undefined', async () => {
    vi.resetModules();
    vi.doMock('../../src/art/manifest', () => ({ ART: {} }));
    const m = await import('../../src/football/art/tonightArt');
    expect(m.tonightArt(base)).toBeUndefined();
    expect(m.crestArtId('new')).toBeUndefined();
    vi.doUnmock('../../src/art/manifest');
  });
});
