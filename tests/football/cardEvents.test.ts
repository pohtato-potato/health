import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { beforeEach, describe, expect, it } from 'vitest';
import { patchDay } from '../../src/db/actions';
import { db, HealthDB, setDatabase } from '../../src/db/db';
import { addDays, atOn } from '../../src/domain/dates';
import { DUPLICATE_RESEARCH } from '../../src/football/content/album';
import { playMatch } from '../../src/football/engine';
import { matchIdFor } from '../../src/football/pace';
import { pausedInput } from '../../src/football/store/paused';
import { finishPaused, playDue } from '../../src/football/store/play';
import { foundClub } from '../../src/football/store/save';
import type { FbNews, FbSave, StoredMatch } from '../../src/football/store/tables';
import { grantCard, treeLegends, userOf } from '../../src/football/store/tree';
import { waitingOf } from '../../src/football/store/waiting';
import { cardEventsFor, playerOfSeason } from '../../src/football/tree/cardEvents';
import { collected } from '../../src/football/tree/packs';
import { bank } from '../../src/football/tree/research';
import { emptyEngine, emptyUser } from '../../src/football/tree/types';
import { allAxes, type Tier } from '../../src/football/types';

const night = '2026-11-09';
const morning = addDays(night, 1);
const match = (score: StoredMatch['score'], comp: StoredMatch['comp'] = 'league') => ({
  score, comp, result: score[0] === score[1] ? 'D' : score[0] > score[1] ? 'W' : 'L',
} as StoredMatch);
const events = (m: StoredMatch, ctx: Partial<Parameters<typeof cardEventsFor>[1]> = {}) => cardEventsFor(m, {
  vsHigher: false, derby: false, bestMargin: 0, cleanRun: 0, fifties: [], ...ctx,
}).map(({ event }) => event);

describe('card events', () => {
  it('requires a win against a higher division or in a derby', () => {
    expect(events(match([1, 0]), { vsHigher: true, derby: true })).toEqual(['beat-higher', 'derby-win']);
    expect(events(match([0, 0]), { vsHigher: true, derby: true })).toEqual([]);
    expect(events(match([1, 0]))).toEqual([]);
  });

  it('requires a margin of at least three and a new record', () => {
    expect(events(match([4, 1]), { bestMargin: 2 })).toEqual(['record-win']);
    expect(events(match([3, 1]), { bestMargin: 1 })).toEqual([]);
    expect(events(match([4, 1]), { bestMargin: 3 })).toEqual([]);
    expect(events(match([0, 4]))).toEqual([]);
  });

  it('rewards every third league clean sheet in a run', () => {
    for (const cleanRun of [3, 6, 9]) expect(events(match([0, 0]), { cleanRun })).toEqual(['clean-3']);
    for (const cleanRun of [0, 2, 4]) expect(events(match([0, 0]), { cleanRun })).toEqual([]);
    expect(events(match([1, 0], 'bigcup'), { cleanRun: 3 })).toEqual([]);
    expect(events(match([1, 1]), { cleanRun: 3 })).toEqual([]);
  });

  it('uses the list of players who reached exactly 50 in this match', () => {
    expect(events(match([0, 1]), { fifties: [{ id: 'walk', name: 'Morning Walk' }] })).toEqual(['apps-50']);
    expect(events(match([0, 1]))).toEqual([]);
  });

  it('names the season’s top scorer from credited goals', () => {
    const goal = (player: string, name: string) => ({ i: 0, kind: 'goal' as const, player, name, unit: 'Pace' as const, line: '' });
    const current = { ...match([3, 0]), season: 2, credits: [goal('walk', 'Morning Walk'), goal('walk', 'Morning Walk'), goal('lift', 'Lift')] };
    const old = { ...current, season: 1, credits: Array.from({ length: 4 }, () => goal('lift', 'Lift')) };
    const saveOnly = { ...current, credits: [{ ...goal('lift', 'Lift'), kind: 'save' as const }] };
    expect(playerOfSeason([old, current, saveOnly], 2)).toMatchObject({ event: 'player-of-season', note: expect.stringContaining('Morning Walk') });
    expect(playerOfSeason([old, saveOnly], 2)).toBeUndefined();
  });
});

const treeSave = (on = night) => ({
  season: 2, switch2b: { on }, tree: emptyEngine(), treeUser: emptyUser(),
} as FbSave);

it('records a seeded card once, and pays the same research as a pack duplicate', () => {
  const save = treeSave();
  const first = grantCard(save, night, 'derby-win', 'match-1');
  expect(first.dup).toBe(false);
  expect(collected(userOf(save))).toEqual(new Set([first.card]));
  expect(grantCard(save, night, 'derby-win', 'match-1')).toEqual(first);
  expect(userOf(save).opened).toHaveLength(1);
  expect(bank(save.tree!, userOf(save))).toBe(0);
  const other = treeSave();
  expect(grantCard(other, night, 'derby-win', 'match-1')).toEqual(first);
  const item = userOf(other).opened[0].items[0];
  const withLegacyCard = treeSave();
  withLegacyCard.treeUser!.opened = [{ id: 'legacy-pack', on: addDays(night, -1), items: [item] }];
  expect(grantCard(withLegacyCard, night, 'derby-win', 'match-1')).toEqual({ card: first.card, dup: true });
  grantCard(withLegacyCard, night, 'derby-win', 'match-1');
  expect(bank(withLegacyCard.tree!, userOf(withLegacyCard))).toBe(DUPLICATE_RESEARCH[item.rarity!]);
  expect(withLegacyCard.tree!.packs).toEqual([]);
});

it('keeps the testimonial pack and adds a card only from the switch', () => {
  for (const on of [night, morning]) {
    const save = treeSave(on);
    save.treeUser!.researched = [{ id: 'n-testimonials', on: night, cost: 1 }];
    const news: FbNews[] = [];
    const legends = [{ id: 'walk', name: 'Morning Walk', why: 'apps' as const }];
    treeLegends({ save, news }, night, legends);
    treeLegends({ save, news }, night, legends);
    expect(save.tree!.packs.map((p) => p.id)).toEqual(['testimonial:walk']);
    expect(userOf(save).opened).toHaveLength(on === night ? 1 : 0);
    expect(news.filter((n) => n.id.includes(':card:'))).toHaveLength(on === night ? 1 : 0);
  }
});

describe('waiting match card grants', () => {
  let dbNumber = 0;
  beforeEach(async () => {
    setDatabase(new HealthDB(`fb-card-events-${++dbNumber}`));
    await db.open();
    await foundClub(night, { shirt: 'H1', crest: 'a', world: 2 });
    await patchDay(night, { steps: 8000 });
  });

  it.each([49, 48])('credits the 50th appearance only after settlement (started with %i)', async (apps) => {
    await playDue(atOn(morning, 4 * 60));
    const waiting = waitingOf(await db.fbSave.get('save'));
    const first = waiting[0];
    const player = (await db.fbPlayers.toArray())[0];
    expect(first.date).toBe(night);
    expect(player).toBeDefined();
    await db.fbPlayers.update(player.id, { apps });
    await db.fbSave.update('save', {
      waiting: [{ ...first, kicked: true, prep: { ...first.prep, xi: [{ player: player.id, unit: player.unit, place: 'test', name: player.name, rating: 50 }] } }, ...waiting.slice(1)],
    });
    const id = `${night}:card:apps-50`;
    expect(await db.fbNews.get(id)).toBeUndefined();
    expect(userOf((await db.fbSave.get('save'))!).opened).toHaveLength(0);
    await finishPaused({ how: 'watched', id: first.id });
    expect((await db.fbPlayers.get(player.id))?.apps).toBe(apps + 1);
    const line = await db.fbNews.get(id);
    if (apps === 49) expect(line?.text).toContain(player.name);
    else expect(line).toBeUndefined();
    const opened = userOf((await db.fbSave.get('save'))!).opened;
    await finishPaused({ how: 'watched', id: first.id });
    await playDue(atOn(morning, 4 * 60));
    expect(userOf((await db.fbSave.get('save'))!).opened).toEqual(opened);
    expect(await db.fbNews.get(id)).toEqual(line);
  });

  it.each([true, false])('withholds result cards until the match settles (switch active: %s)', async (active) => {
    await db.fbSave.update('save', { switch2b: { on: active ? night : morning } });
    await playDue(atOn(morning, 4 * 60));
    const save = (await db.fbSave.get('save'))!;
    const [first, ...rest] = waitingOf(save);
    const season = (await db.fbSeasons.get(save.season))!;
    const higherTier = (first.prep.braboTier - 1) as Tier;
    await db.fbSeasons.update(season.id, { tierOf: { ...season.tierOf, [first.prep.oppId]: higherTier } });
    const fixture = { ...first, kicked: true, prep: { ...first.prep, derby: true } };
    const input = pausedInput(fixture, save, { watch: false });
    const seed = Array.from({ length: 1000 }, (_, i) => i + 1).find((i) => {
      const [goals, conceded] = playMatch({ ...input, seed: i }).score;
      return goals - conceded >= 3;
    });
    expect(seed).toBeDefined();
    fixture.input = { ...fixture.input, seed: seed! };
    await db.fbSave.update('save', { waiting: [fixture, ...rest] });
    const cardNews = async () => (await db.fbNews.where('date').equals(night).toArray()).filter((n) => n.id.includes(':card:'));
    expect(await cardNews()).toEqual([]);
    const result = await finishPaused({ id: first.id, how: 'skipped' });
    expect(result!.score[0] - result!.score[1]).toBeGreaterThanOrEqual(3);
    const rows = await cardNews();
    expect(rows.map((n) => n.id)).toEqual(active ? ['beat-higher', 'derby-win', 'record-win'].map((event) => `${night}:card:${event}`) : []);
    expect(rows.every((n) => n.matchId === first.id)).toBe(true);
    expect(userOf((await db.fbSave.get('save'))!).opened).toHaveLength(rows.length);
  });

  it.each(['later date', 'later day', 'later slot'])('credits a 3–0 record watched after a 4–0 from a %s', async (order) => {
    await playDue(atOn(morning, 4 * 60));
    const save = (await db.fbSave.get('save'))!;
    const [first] = waitingOf(save);
    const waiting = ([3, 4] as const).map((goals, i) => {
      const date = i && order === 'later date' ? morning : night;
      // Give the later day a lower slot to test that the day takes precedence.
      const slot = order === 'later day' ? 1 - i : order === 'later slot' ? i : 0;
      const day = first.prep.day + (i && order !== 'later slot' ? 1 : 0);
      const fixture = {
        ...first, id: matchIdFor(date, undefined, slot), date, kicked: true,
        prep: { ...first.prep, day, slot },
        input: { ...first.input, values: allAxes(20), typical: allAxes(20) },
      };
      const input = pausedInput(fixture, save, { watch: false });
      const seed = Array.from({ length: 1000 }, (_, n) => n + 1).find((n) => {
        const score = playMatch({ ...input, seed: n }).score;
        return score[0] === goals && score[1] === 0;
      });
      expect(seed).toBeDefined();
      return { ...fixture, input: { ...fixture.input, seed: seed! } };
    });
    await db.fbSave.update('save', { waiting });
    for (const i of [1, 0]) {
      const result = await finishPaused({ id: waiting[i].id, how: 'watched' });
      expect(result?.score).toEqual([3 + i, 0]);
    }
    const records = (await db.fbNews.toArray()).filter((n) => n.id.includes(':card:record-win'));
    expect(records.map((n) => n.matchId)).toEqual(expect.arrayContaining(waiting.map((p) => p.id)));
  });

  it('awards the top scorer only when World 2 closes the season', async () => {
    await playDue(atOn(morning, 4 * 60));
    const [first] = waitingOf(await db.fbSave.get('save'));
    await finishPaused({ id: first.id, how: 'skipped' });
    const goal = { i: 0, kind: 'goal' as const, player: 'walk', name: 'Morning Walk', unit: 'Pace' as const, line: '' };
    await db.fbMatches.update(first.id, { credits: [goal, goal] });
    await db.fbSave.update('save', { seasonOver: night });
    const id = `${morning}:card:player-of-season`;
    expect(await db.fbNews.get(id)).toBeUndefined();
    const close = atOn(addDays(morning, 1), 4 * 60);
    await playDue(close);
    const line = await db.fbNews.get(id);
    expect(line?.text).toContain('Morning Walk');
    const count = async () => userOf((await db.fbSave.get('save'))!).opened.filter((o) => o.id.startsWith(`${id}:`)).length;
    expect(await count()).toBe(1);
    await playDue(close);
    expect(await count()).toBe(1);
  });

  it('waits for a gap to close before granting a run of league clean sheets', async () => {
    await playDue(atOn(morning, 4 * 60));
    const save = (await db.fbSave.get('save'))!;
    const first = waitingOf(save).find((p) => p.prep.comp === 'league')!;
    const input = pausedInput(first, save, { watch: false });
    const seed = Array.from({ length: 100 }, (_, i) => i + 1).find((i) => playMatch({ ...input, seed: i }).score.every((n) => n === 0));
    expect(seed).toBeDefined();
    const waiting = [0, 1, 2].map((slot) => ({
      ...first, id: matchIdFor(night, undefined, slot), kicked: true, input: { ...first.input, seed: seed! },
      prep: { ...first.prep, slot, day: first.prep.day + slot },
    }));
    await db.fbSave.update('save', { waiting });
    const id = `${night}:card:clean-3`;
    for (const fixture of [...waiting].reverse()) {
      const stored = await finishPaused({ id: fixture.id, how: 'watched' });
      expect(stored?.score).toEqual([0, 0]);
      const line = await db.fbNews.get(id);
      if (fixture === waiting[0]) expect(line).toMatchObject({ matchId: waiting[2].id });
      else expect(line).toBeUndefined();
    }
    expect(userOf((await db.fbSave.get('save'))!).opened).toHaveLength(1);
  });
});
