import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { useLiveQuery } from 'dexie-react-hooks';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vitest';
import { db, HealthDB, setDatabase } from '../../src/db/db';
import { addDays, atOn, weekStart, type DayKey } from '../../src/domain/dates';
import { ALBUM_CARDS } from '../../src/football/content/album';
import { PACK_SOURCES } from '../../src/football/content/packs';
import { PAY } from '../../src/football/cup/book';
import { saveRun, startCupRun } from '../../src/football/cup/store';
import { emptyGlobe, type LoanStay } from '../../src/football/globe/types';
import { playMatch } from '../../src/football/engine';
import { loadClub } from '../../src/football/store/club';
import { foundClub } from '../../src/football/store/save';
import { pausedInput } from '../../src/football/store/paused';
import { finishPaused, playDue } from '../../src/football/store/play';
import { loadParcel } from '../../src/football/store/around';
import { loadTonight } from '../../src/football/store/hooks';
import type { FbSave, FbSeason, StoredMatch } from '../../src/football/store/tables';
import { engineOf, treeDay, treeLegends, treeMatch, treeSeasonEnd, type TreeCtx } from '../../src/football/store/tree';
import { headOf, waitingOf, withWaiting } from '../../src/football/store/waiting';
import { researchTech } from '../../src/football/store/treeActions';
import { collected } from '../../src/football/tree/packs';
import { LESSON } from '../../src/football/tree/research';
import { emptyUser, type PackEarned, type PackSource } from '../../src/football/tree/types';
import { ClubHome } from '../../src/screens/football/club/ClubHome';
import { fixture2a } from './fixture2a';

const { date, h } = fixture2a();
const before = addDays(date, -1);
const morning = addDays(date, 1);
let serial = 0;
vi.mock('dexie-react-hooks', () => ({ useLiveQuery: vi.fn() }));
vi.mock('../../src/football/store/hooks', { spy: true });
vi.mock('../../src/screens/football/tree/model', { spy: true });
vi.mock('../../src/screens/football/world/WorldScreens', { spy: true });

beforeEach(async () => {
  setDatabase(new HealthDB(`packs2a-${++serial}`));
  await foundClub(before, { shirt: 'H1', crest: 'a' });
  vi.restoreAllMocks();
});

async function context(): Promise<TreeCtx> {
  const save = (await db.fbSave.get('save'))!;
  const season = (await db.fbSeasons.get(save.season))!;
  season.tierOf.bra = 7 as FbSeason['tierOf'][string]; // World 2 division seven maps to club stage six.
  return { save, season, h: { ...h, days: new Map(h.days) }, bundles: new Map(), news: [], matches: () => [], clubs: new Map() };
}

// Hold all other sources constant and return the research already earned by the triggering event.
const grant: Record<PackSource, (c: TreeCtx, day: DayKey) => number | Promise<number>> = {
  'week-finished': (c, day) => {
    c.save.day = 7;
    c.h.days.set(day, { date: day, steps: 18000 });
    treeDay(c, day, 0);
    return engineOf(c.save).gains.filter((g) => g.why === 'logged').reduce((n, g) => n + g.n, 0);
  },
  'final-won': (c, day) => {
    treeMatch(c, { date: day, result: 'W', round: 'Final' } as StoredMatch);
    return LESSON.W;
  },
  promotion: (c, day) => {
    treeSeasonEnd(c, day, {} as Parameters<typeof treeSeasonEnd>[2], true, { gate: 0, tv: 0, sponsors: 0, shop: 0, continental: 0 });
    return 0;
  },
  tech: async (c, day) => {
    c.save.tree = { ...engineOf(c.save), earned: 100 };
    await db.fbSave.put(c.save);
    await researchTech('s-442', day);
    Object.assign(c.save, await db.fbSave.get('save'));
    expect(c.save.treeUser?.researched.map((r) => r.id)).toContain('s-442');
    return 100;
  },
  bounty: (c, day) => {
    c.save.phase = 'event';
    c.save.treeUser = { ...emptyUser(), bounties: [{ week: weekStart(day), ids: ['b-steps-7'] }] };
    for (let i = 0; i < 7; i++) {
      const d = addDays(weekStart(day), i);
      c.h.days.set(d, { date: d, steps: 18000 });
      treeDay(c, d, 0);
    }
    return engineOf(c.save).gains.filter((g) => g.why === 'logged').reduce((n, g) => n + g.n, 0);
  },
  track: (c, day) => {
    c.save.tree = { ...engineOf(c.save), track: { season: c.save.season, steps: [day], catchups: 4 }, trackPaid: [`${c.save.season}:3`] };
    treeDay(c, day, 0);
    return engineOf(c.save).gains.filter((g) => g.why === 'logged').reduce((n, g) => n + g.n, 0);
  },
  testimonial: (c, day) => {
    c.save.treeUser = { ...emptyUser(), researched: [{ id: 'n-testimonials', on: before, cost: 0 }] };
    const legends = [{ id: 'legend', name: 'Test Legend', why: 'apps' as const }];
    treeLegends(c, day, legends);
    treeLegends(c, day, legends);
    return 0;
  },
  'cup-final': async (c, day) => {
    await db.fbSave.put(c.save);
    const now = atOn(day, 720);
    const rec = await startCupRun(1, now);
    const final = rec.run.map.nodes.find((x) => x.kind === 'final')!;
    await saveRun({ ...rec.run, path: [final.id], over: 'won' }, now);
    Object.assign(c.save, await db.fbSave.get('save'));
    return PAY.cupWin;
  },
};

it.each(PACK_SOURCES)('%s follows the reward rules before and from the switch', async (source) => {
  const eventDay = source === 'bounty' ? addDays(weekStart(date), 6) : date;
  const legacy = await context();
  legacy.save.switch2a = { on: addDays(eventDay, 1) };
  const legacyBudget = legacy.save.budget;
  const legacyBase = await grant[source](legacy, eventDay);
  const legacyEngine = engineOf(legacy.save);
  if (source === 'tech') {
    expect(legacyEngine.packs).toEqual([]);
    expect(legacyEngine.earned).toBe(legacyBase);
    expect(legacy.save.budget).toBe(legacyBudget);
  } else {
    expect(legacyEngine.packs.filter((p) => p.source === source)).toHaveLength(1);
  }

  setDatabase(new HealthDB(`packs2a-${++serial}`));
  await foundClub(before, { shirt: 'H1', crest: 'a' });
  const switched = await context();
  switched.save.switch2a = { on: source === 'bounty' ? weekStart(eventDay) : eventDay };
  const budget = switched.save.budget;
  const base = await grant[source](switched, eventDay);
  expect(engineOf(switched.save).packs).toEqual([]);
  const single = source === 'cup-final';
  expect(engineOf(switched.save).earned - base).toBeCloseTo(single ? 0 : 32 / 15);
  expect(switched.save.budget - budget).toBeCloseTo(single ? 0 : 0.048, 5);
});

it('opens every stored pack once at the switch with the existing opener and preserves the album', async () => {
  const oldCard = ALBUM_CARDS[0];
  const loan: LoanStay = { key: 'opened:1', loan: 'doku', unit: 'Pace', tier: 'gold', from: before, until: date, apps: [], goals: 0 };
  const packs: PackEarned[] = [
    { id: 'opened', on: before, source: 'week-finished', size: 'normal', season: 1 },
    { id: 'normal', on: before, source: 'bounty', size: 'normal', season: 1 },
    { id: 'big', on: before, source: 'track', size: 'big', season: 1 },
    { id: 'single', on: before, source: 'cup-final', size: 'single', season: 1 },
  ];
  await db.fbSave.update('save', {
    lastPlayed: before,
    tree: { ...engineOf((await db.fbSave.get('save'))!), packs },
    treeUser: { ...emptyUser(), opened: [{ id: 'opened', on: before, items: [{ kind: 'album', id: oldCard.id }, { kind: 'loan', id: loan.loan }] }] },
    globe: { ...emptyGlobe(), loans: [loan], met: [loan.loan] },
  });
  await playDue(atOn(morning, 240));
  const migrated = (await db.fbSave.get('save'))!;
  expect(migrated.switch2a?.on).toBe(date);
  expect(migrated.treeUser?.opened.map(({ id, on, items }) => [id, on, items.length])).toEqual([
    ['opened', before, 2], ['normal', date, 5], ['big', date, 8], ['single', date, 1],
  ]);
  expect(collected(migrated.treeUser!).has(oldCard.id)).toBe(true);
  expect(migrated.globe?.loans.find((stay) => stay.key === loan.key)).toMatchObject({ from: before, until: date });
  expect(await db.fbNews.get(`${date}:loan-out:${loan.key}`)).toBeUndefined();
  await playDue(atOn(addDays(morning, 1), 240));
  expect((await db.fbSave.get('save'))!.treeUser?.opened).toEqual(migrated.treeUser?.opened);
  expect(await db.fbNews.get(`${morning}:loan-out:${loan.key}`)).toBeDefined();
});

it('values the big track pack at the season stage and pays only once', async () => {
  const c = await context();
  c.save.switch2a = { on: date };
  c.season.tierOf.bra = 6; // World 2 division six maps to club stage five.
  c.save.tree = {
    ...engineOf(c.save),
    track: { season: 1, steps: [date], catchups: 18 },
    trackPaid: Array.from({ length: 18 }, (_, i) => `1:${i + 1}`),
  };
  const budget = c.save.budget;
  treeDay(c, date, 0);
  expect(engineOf(c.save).gains.find((gain) => gain.note === 'Track day 19')?.n).toBeCloseTo(32 / 15);
  expect(c.save.budget - budget).toBeCloseTo(0.120, 5);
  expect(c.news).toContainEqual(expect.objectContaining({ text: 'Track day 19 pays 2.133 research and 0.12m.' }));
  treeDay(c, date, 0);
  expect(c.save.budget - budget).toBeCloseTo(0.120, 5);
});

it('omits a pack tile on new parcel days even when a historical pack is still waiting', async () => {
  const c = await context();
  const save: FbSave = { ...c.save, switch2a: { on: date }, tree: { ...engineOf(c.save), packs: [
    { id: 'late', on: before, source: 'week-finished', size: 'normal', season: 1 },
  ] } };
  await db.fbSave.put(save);
  expect((await loadParcel((await loadTonight(date))!)).tiles).not.toContain('pack');
});

it('I4 opens a legacy final-win pack earned after the switch by finishing an older match', async () => {
  await db.fbSave.update('save', { switch2a: { on: date } });
  await playDue(atOn(date, 240));
  const save = (await db.fbSave.get('save'))!;
  const pending = headOf(save)!;
  const final = { ...pending, kicked: true, prep: { ...pending.prep, round: 'Final' }, input: { ...pending.input } };
  const winningSeed = Array.from({ length: 100 }, (_, seed) => seed).find((seed) => {
    final.input.seed = seed;
    const [ours, theirs] = playMatch(pausedInput(final, save, { watch: false })).score;
    return ours > theirs;
  });
  expect(winningSeed).toBeDefined();
  await db.fbSave.put(withWaiting({ ...save, switch2a: undefined }, waitingOf(save).map((match) => match.id === final.id ? final : match)));
  await playDue(atOn(morning, 240));
  expect((await db.fbSave.get('save'))?.switch2a?.on).toBe(date);
  expect(await finishPaused({ id: final.id, how: 'skipped' })).toMatchObject({ result: 'W', date: before });
  await finishPaused({ id: final.id, how: 'skipped' });
  const finished = (await db.fbSave.get('save'))!;
  const packs = engineOf(finished).packs.filter((pack) => pack.source === 'final-won');
  expect(packs).toHaveLength(1);
  expect(finished.treeUser?.opened.filter((pack) => pack.id === packs[0].id)).toEqual([
    expect.objectContaining({ on: date, items: expect.arrayContaining([expect.anything()]) }),
  ]);
});

it('renders the Club with an album door and without a Packs door', async () => {
  const club = (await loadClub(atOn(date, 720)))!;
  vi.mocked(useLiveQuery).mockReturnValueOnce(club).mockReturnValue(null);
  const hooks = await import('../../src/football/store/hooks');
  const model = await import('../../src/screens/football/tree/model');
  const world = await import('../../src/screens/football/world/WorldScreens');
  vi.mocked(hooks.usePlayers).mockReturnValue([]);
  vi.mocked(hooks.useSheet).mockReturnValue(undefined);
  vi.mocked(hooks.useTonight).mockReturnValue(undefined);
  vi.mocked(model.useModel).mockReturnValue(undefined);
  vi.mocked(world.useWorldDoors).mockReturnValue([]);
  const out = renderToStaticMarkup(<ClubHome />);
  expect(out).toContain('Around the club');
  expect(out).not.toContain('>Packs<');
  expect(out).toContain('>The album<');
});
