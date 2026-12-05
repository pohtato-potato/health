import './helpers/legacyWorld1';
import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, HealthDB, setDatabase } from '../../src/db/db';
import { addDays, atOn } from '../../src/domain/dates';
import { scoutLine } from '../../src/football/globe/scout';
import { videoDepth, videoNight, videoReport } from '../../src/football/globe/video';
import { readOf, weakSide, WIDTH_AXIS, WIDTH_NAME } from '../../src/football/matchday';
import { parcelTiles, TILE } from '../../src/football/parcel';
import { loadParcel } from '../../src/football/store/around';
import { loadTonight } from '../../src/football/store/hooks';
import { readScouted, scoutLevel } from '../../src/football/store/paused';
import { finishPaused, playDue } from '../../src/football/store/play';
import { foundClub } from '../../src/football/store/save';
import { emptyEngine, emptyUser } from '../../src/football/tree/types';
import type { ChanceEvent } from '../../src/football/types';

const night = '2026-11-06';
const morning = addDays(night, 1);
const morningAt = atOn(morning, 4 * 60);
const opp = { id: 'rival', shrinks: { Pace: -2 }, presses: { Rest: 1 } };

describe('video reports', () => {
  const base = { programme: true, room: false, analyst: false, centre: false, abroad: false, continental: false };
  it.each([
    [{ programme: false, room: true, analyst: true, centre: true, abroad: true, continental: true }, 0],
    [{}, 1],
    [{ room: true }, 2],
    [{ room: true, analyst: true }, 3],
    [{ room: true, analyst: true, centre: true }, 4],
    [{ analyst: true }, 1],
    [{ room: true, centre: true }, 2],
    [{ room: true, abroad: true }, 2],
    [{ room: true, continental: true }, 2],
    [{ room: true, abroad: true, continental: true }, 3],
    [{ room: true, analyst: true, centre: true, abroad: true, continental: true }, 4],
  ] as const)('calculates depth for %j', (options, depth) => {
    expect(videoDepth({ ...base, ...options })).toBe(depth);
  });

  it('adds the Programme line, weak side, weakest unit and scoring pattern in order', () => {
    const reports = ([0, 1, 2, 3, 4] as const).map((depth) => videoReport(opp, 'Rival FC', morning, depth, [12, 29, 45]));
    expect(reports.map((r) => r.lines.length)).toEqual([0, 1, 2, 3, 4]);
    expect(reports[1].lines).toEqual([scoutLine(opp, 'Rival FC', morning).line]);
    expect(reports[2].weak).toBe(weakSide(opp.id));
    expect(reports[2].lines[1]).toContain(WIDTH_NAME[weakSide(opp.id)]);
    expect(reports[3].weakUnit).toBe('Rest');
    expect(reports[4].when).toBe('early');
    expect(videoReport(opp, 'Rival FC', morning, 4, [45, 46]).when).toBe('late');
    expect(videoReport(opp, 'Rival FC', morning, 4, [12])).toMatchObject({ lines: reports[3].lines });
    expect(videoReport(opp, 'Rival FC', morning, 4, [12]).when).toBeUndefined();
  });

  it('puts the video tile in the former dice slot', () => {
    expect(parcelTiles({ cast: true, video: true, research: true })).toEqual(['cast', 'video', 'research']);
    expect(TILE.video.title).toBe('The video room');
    expect(parcelTiles({ ...{ dice: true }, video: true })).toEqual(['video']);
  });
});

describe('the video room overnight', () => {
  let dbNumber = 0;
  beforeEach(async () => {
    setDatabase(new HealthDB(`fb-video-${++dbNumber}`));
    await db.open();
    await foundClub(night, { shirt: 'H1', crest: 'a' });
    await db.fbSave.update('save', {
      switch2b: { on: night },
      treeUser: { ...emptyUser(), researched: [{ id: 's-programme', on: night, cost: 1 }] },
    });
  });

  it('logs the next morning’s opponent, grants the width bonus and delivers a video tile', async () => {
    const previous = (await loadTonight(night))!.fixture!.opp;
    await db.fbBundles.put({ id: 'training-video', progress: {}, paid: night, work: 24 });
    await db.fbSave.update('save', { builds: { current: 'training-video', queue: [] } });
    await playDue(morningAt);
    const tonight = (await loadTonight(morning))!;
    const club = tonight.opp!;
    expect(club.id).not.toBe(previous);
    expect(tonight.save.videoLog).toEqual([{ day: night, club: club.id }]);
    expect(scoutLevel(tonight.save, club.id)).toBe('full');
    expect(scoutLevel(tonight.save, club.id, night)).toBe('none');
    const width = weakSide(club.id);
    const read = readOf({ width }, club, readScouted(scoutLevel(tonight.save, club.id, morning)));
    expect(read.widthRight).toBe(true);
    expect(read.mods).toEqual([{ axis: WIDTH_AXIS[width], d: 1, why: 'Good read: into their weak side', kind: 'plan' }]);
    expect(tonight.morning.video).toMatchObject({ depth: 2, weak: width });
    const parcel = await loadParcel(tonight);
    expect(parcel.tiles).toContain('video');
    expect(parcel.tiles).not.toContain('scout');
    expect(parcel.result).toBeUndefined();
    const season = (await db.fbSeasons.get(tonight.save.season))!;
    const bundles = new Map((await db.fbBundles.toArray()).map((bundle) => [bundle.id, bundle]));
    videoNight({ save: tonight.save, season, bundles }, night);
    expect(tonight.save.videoLog).toEqual([{ day: night, club: club.id }]);
    await playDue(morningAt);
    expect((await db.fbSave.get('save'))?.videoLog).toEqual([{ day: night, club: club.id }]);
  });

  it('keeps the Programme line without revealing fog facts when there is no room', async () => {
    await playDue(morningAt);
    const tonight = (await loadTonight(morning))!;
    expect(tonight.save.videoLog).toBeUndefined();
    expect(scoutLevel(tonight.save, tonight.fixture!.opp)).toBe('none');
    expect(tonight.morning.video).toMatchObject({ depth: 1 });
  });

  it('leaves nights before the switch out of the video log', async () => {
    await db.fbSave.update('save', { switch2b: { on: morning } });
    await db.fbBundles.put({ id: 'training-video', progress: {}, done: night });
    await playDue(morningAt);
    expect((await db.fbSave.get('save'))?.videoLog).toBeUndefined();
  });

  it('reads scoring minutes against Brabo and respects the analyst’s leave', async () => {
    const researched = ['s-programme', 'r-videoroom'].map((id) => ({ id, on: night, cost: 1 }));
    await db.fbSave.update('save', { treeUser: { ...emptyUser(), researched } });
    await db.fbBundles.bulkPut([
      { id: 'training-video', progress: {}, done: night },
      { id: 'training-3', progress: {}, done: night },
    ]);
    await playDue(morningAt);
    const match = (await finishPaused({ how: 'skipped' }))!;
    const club = (await loadTonight(morning))!.fixture!.opp;
    const chance = (minute: number, overrides: Partial<ChanceEvent> = {}): ChanceEvent =>
      ({ ...match.events.chances[0], minute, side: 'def', ok: false, ...overrides });
    const goals = [chance(12), chance(45), chance(70)];
    const ignored = [chance(80, { side: 'atk' }), chance(82, { kept: true }), chance(84, { ok: true })];
    await db.fbMatches.bulkPut([
      { ...match, id: 'past-brabo', opp: club, events: { ...match.events, chances: [...goals, ...ignored] } },
      { ...match, id: 'past-elsewhere', home: 'other', away: club, opp: club, events: { ...match.events, chances: [chance(81), chance(89)] } },
      { ...match, id: 'same-day', opp: club, date: morning, events: { ...match.events, chances: [chance(81), chance(89)] } },
    ]);
    expect((await loadTonight(morning))!.morning.video).toMatchObject({ depth: 4, when: 'early' });
    await db.fbSave.update('save', { tree: { ...emptyEngine(), leave: ['analyst'] } });
    const report = (await loadTonight(morning))!.morning.video;
    expect(report?.depth).toBe(2);
    expect(report?.weakUnit).toBeUndefined();
    expect(report?.when).toBeUndefined();
  });
});
