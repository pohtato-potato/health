import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { patchDay } from '../../src/db/actions';
import { db, HealthDB, setDatabase } from '../../src/db/db';
import { addDays, atOn } from '../../src/domain/dates';
import { peopleSnapshot } from '../../src/football/data/people';
import worldData from '../../src/football/data/world.json';
import { emptyGlobe } from '../../src/football/globe/types';
import { playDue } from '../../src/football/store/play';
import { foundClub, resetFootball } from '../../src/football/store/save';
import * as twoA from '../../src/football/store/switch2a';
import * as twoB from '../../src/football/store/switch2b';
import * as threeA from '../../src/football/store/switch3a';
import { seedPeople, xiOf } from '../../src/football/world/people';
import { fixture2a } from './fixture2a';
import { sampleSnapshot, worldWithPeople } from './fixture3a';

const first = '2026-11-06';

afterEach(() => vi.restoreAllMocks());

describe('the 3a snapshot', () => {
  it('seeds eleven players, a manager and three youth at each of four world clubs, plus three free managers', () => {
    const snap = sampleSnapshot();
    const clubs = Object.keys(snap.clubs);
    const people = seedPeople(snap, first);
    expect(clubs).toHaveLength(4);
    expect(new Set(people.map((p) => p.id)).size).toBe(63);
    expect(new Set(people.map((p) => p.name)).size).toBe(63);
    for (const club of clubs) {
      expect(worldData.clubs.some((c) => c.id === club)).toBe(true);
      const here = people.filter((p) => p.clubId === club);
      expect(here.filter((p) => p.kind === 'player')).toHaveLength(11);
      expect(here.filter((p) => p.kind === 'player' && p.position === 'GK')).toHaveLength(1);
      expect(here.filter((p) => p.kind === 'youth')).toHaveLength(3);
      expect(here.find((p) => p.id === `m:${club}`)).toMatchObject({ kind: 'manager', clubs: [{ clubId: club, from: first }] });
      expect(xiOf(people, club)).toHaveLength(11);
    }
    expect(people.filter((p) => p.kind === 'free').map((p) => [p.id, p.clubId])).toEqual([
      ['f:0', null], ['f:1', null], ['f:2', null],
    ]);
    expect(people.every((p) => p.invented && p.rating % 5 === 0 && p.potential % 5 === 0)).toBe(true);
  });

  it('estimates missing birth dates by position and preserves supplied dates', () => {
    const snap = sampleSnapshot();
    const [club, squad] = Object.entries(snap.clubs)[0];
    squad.xi = squad.xi.map((p) => ({ ...p, born: undefined }));
    squad.manager.born = '1970-01-02';
    const people = seedPeople(snap, first);
    for (const [position, age] of [['GK', 28], ['DF', 26], ['MF', 24], ['FW', 24]] as const) {
      expect(people.find((p) => p.clubId === club && p.kind === 'player' && p.position === position))
        .toMatchObject({ approxAge: true, born: `${2026 - age}-11-06` });
    }
    expect(people.find((p) => p.id === `m:${club}`)).toMatchObject({ born: '1970-01-02' });
    expect(people.find((p) => p.id === `m:${club}`)?.approxAge).toBeUndefined();
  });

  it('tops up the XI with available youth and makes room for a keeper', () => {
    const snap = sampleSnapshot();
    const [club, squad] = Object.entries(snap.clubs)[0];
    squad.youth[0].position = 'GK';
    const people = seedPeople(snap, first);
    const seniors = people.filter((p) => p.clubId === club && p.kind === 'player');
    seniors.find((p) => p.position === 'GK')!.banned = 1;
    const outfield = seniors.filter((p) => p.position !== 'GK');
    outfield[0].retired = 1;
    outfield[1].onLoanAt = 'bra';
    const xi = xiOf(people, club);
    expect(xi).toHaveLength(11);
    expect(xi.filter((p) => p.kind === 'youth')).toHaveLength(3);
    expect(xi.some((p) => p.position === 'GK')).toBe(true);
    expect(xi.every((p) => p.clubId === club && p.retired === null && !p.banned && !p.onLoanAt)).toBe(true);

    for (const p of seniors) {
      p.retired = null;
      delete p.onLoanAt;
    }
    expect(xiOf(people, club).filter((p) => p.kind === 'youth').map((p) => p.position)).toEqual(['GK']);
  });
});

describe('the 3a switch', () => {
  it('requires 2b, seeds once and applies from the switch date', async () => {
    const w = await worldWithPeople(first);
    delete w.save.switch3a;
    delete w.save.switch2b;
    w.people.clear();
    w.news.length = 0;
    threeA.switchTo3a(w, first);
    expect(w.save.switch3a).toBeUndefined();
    expect(w.people.size).toBe(0);
    expect(w.news).toEqual([]);

    w.save.switch2b = { on: first };
    const snap = sampleSnapshot();
    threeA.switchTo3a(w, first, snap);
    const [person] = w.people.values();
    person.rating = 5;
    threeA.switchTo3a(w, addDays(first, 1));
    expect(w.people.size).toBe(63);
    expect(w.people.get(person.id)?.rating).toBe(5);
    expect(w.news).toEqual([{
      id: `${first}:switch3a`, date: first, kind: 'club', text: `The world has its people: real squads as of ${snap.taken}.`,
    }]);
    expect(w.save.switch3a).toEqual({ on: first, season: w.season.id, seedDate: snap.taken });
    expect(threeA.on3a(w.save, addDays(first, -1))).toBe(false);
    expect(threeA.on3a(w.save, first)).toBe(true);
  });

  it('links a signed former player and an active outbound youngster at their clubs', async () => {
    const w = await worldWithPeople(first);
    delete w.save.switch3a;
    w.people.clear();
    const [club, loanClub] = Object.keys(sampleSnapshot().clubs);
    const [former, unsigned, loaned, expired] = fixture2a().roster.values();
    const from = addDays(first, -2);
    w.roster.set(former.id, { ...former, status: 'left', freeAgent: { club, on: from } });
    w.roster.set(unsigned.id, { ...unsigned, status: 'left' });
    w.roster.set(loaned.id, { ...loaned, status: 'academy' });
    w.roster.set(expired.id, { ...expired, status: 'academy' });
    w.save.globe = {
      ...emptyGlobe(),
      loans: [{ key: 'inbound', loan: 'incoming', unit: 'Pace', tier: 'gold', from, until: first, apps: [], goals: 0, market: true, club }],
      loanOuts: [
        { habitId: loaned.id, clubId: loanClub, from, until: first },
        { habitId: expired.id, clubId: loanClub, from, until: addDays(first, -1) },
      ],
    };
    const stays = structuredClone(w.save.globe);

    threeA.switchTo3a(w, first, sampleSnapshot());

    expect([...w.people.values()].filter((p) => p.habitId)).toEqual([
      expect.objectContaining({ habitId: former.id, clubId: club, rating: former.overall, clubs: [{ clubId: club, from }] }),
      expect.objectContaining({ habitId: loaned.id, clubId: loanClub, rating: loaned.overall, clubs: [{ clubId: loanClub, from }] }),
    ]);
    expect(w.save.globe).toEqual(stays);
  });

  async function foldGap(started2a: boolean) {
    setDatabase(new HealthDB(`fb-switch3a-gap-${started2a}`));
    for (let i = 0; i < 5; i++) await patchDay(addDays(first, i), { steps: 10000 });
    await foundClub(first, { shirt: 'H1', crest: 'a' });
    const twoADate = started2a ? addDays(first, -1) : first;
    if (started2a) await db.fbSave.update('save', { switch2a: { on: twoADate } });

    const switch2a = vi.spyOn(twoA, 'switchTo2a');
    const switch2b = vi.spyOn(twoB, 'switchTo2b');
    const switch3a = vi.spyOn(threeA, 'switchTo3a');
    const last = addDays(first, 4);
    const morning = atOn(addDays(first, 5), 240);
    await playDue(atOn(addDays(first, 1), 240) - 1);
    expect((await db.fbSave.get('save'))?.switch3a).toBeUndefined();
    await playDue(morning);

    expect(switch2a.mock.calls.map(([, day]) => day)).toEqual(started2a ? [] : [first]);
    expect(switch2b.mock.calls.map(([, day]) => day)).toEqual([first]);
    expect(switch3a.mock.calls.map(([, day]) => day)).toEqual([first]);
    if (!started2a) expect(switch2a.mock.invocationCallOrder[0]).toBeLessThan(switch2b.mock.invocationCallOrder[0]);
    expect(switch2b.mock.invocationCallOrder[0]).toBeLessThan(switch3a.mock.invocationCallOrder[0]);
    const save = (await db.fbSave.get('save'))!;
    expect(save).toMatchObject({
      switch2a: { on: twoADate }, switch2b: { on: first }, switch3a: { on: first }, lastPlayed: last,
    });
    const season = (await db.fbSeasons.get(save.season))!;
    expect(Object.values(season.dates)).toEqual(Array.from({ length: 5 }, (_, i) => addDays(first, i)));
    expect(Object.values(season.results).flat().length).toBeGreaterThan(0);
    const people = await db.fbPeople.toArray();
    const news = await db.fbNews.toArray();
    const seededIds = seedPeople(peopleSnapshot, first).map((p) => p.id).sort();
    const stories = await db.fbStories.toArray();
    const arrivals = stories.flatMap(({ facts }) =>
      (facts.kind === 'transfer' || facts.kind === 'deadline') && facts.from === null ? [facts.personId] : []);
    expect(people.map((p) => p.id).sort()).toEqual([...seededIds, ...arrivals].sort());
    expect(news.filter((n) => n.id.endsWith(':switch3a')).map((n) => n.date)).toEqual([first]);
    expect(await playDue(morning)).toEqual([]);
    expect(switch3a).toHaveBeenCalledTimes(1);
    expect(await db.fbPeople.toArray()).toEqual(people);
    expect(await db.fbSave.get('save')).toEqual(save);
    expect(await db.fbSeasons.get(save.season)).toEqual(season);
    expect(await db.fbNews.toArray()).toEqual(news);
    expect(await db.fbStories.toArray()).toEqual(stories);

    await resetFootball();
    expect(await db.fbPeople.count()).toBe(0);
  }

  it('switch3a after a 5-night gap', () => foldGap(true));
  it('runs 2a, 2b and 3a in order after a 5-night gap spanning all three releases', () => foldGap(false));
});
