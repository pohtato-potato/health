import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { exportData, restoreData } from '../../src/db/backup';
import { db } from '../../src/db/db';
import { applyMasterDay } from '../../src/football/master/apply';
import { fillFor, fillsFor } from '../../src/football/master/fills';
import { undoLastChapter, importPack } from '../../src/football/master/importPack';
import { checkPack, type Move, type PackEvent } from '../../src/football/master/pack';
import { emptyMaster } from '../../src/football/master/state';
import type { World } from '../../src/football/store/play';
import { OWN } from '../../src/football/store/season';
import { peopleAt } from '../../src/football/world/people';
import type { Person } from '../../src/football/world/types';
import { worldWithPeople } from './fixture3a';

const CLUBS = new Set(['sev', 'rafc', 'bra']);
const mk = (move: unknown) => ({
  app: 'health', kind: 'storypack', version: 1, chapter: 1, writtenAt: '2026-12-07',
  chronicle: { title: 'T', opening: 'O' }, events: [{ id: 'x', on: '2026-12-09', move }],
});
const errs = (move: unknown) => { const r = checkPack(mk(move), CLUBS); return r.ok ? [] : r.errors; };
const fill = (field: string, subject: string, value: string, detail?: string) => ({ type: 'fill', field, subject, value, ...(detail === undefined ? {} : { detail }) });

describe('fill: the checks', () => {
  it('accepts a good fill of every field', () => {
    const good = [
      fill('award', 'month:2026-12:player', 'Round Winner', 'a round reason'),
      fill('award', 'season:3:goal', 'Round Winner'),
      fill('quote', 'Round Boss', 'Round words.'),
      fill('number', 'Round Player', '9'), fill('number', 'Round Player', '99'),
      fill('assists', 'Round Player', '0'), fill('assists', 'Round Player', '99'),
      fill('past', 'Round Player', 'Round Town', '2010 to 2014'),
      fill('trip', 's2', '2026-12-31'),
      fill('stars', 'Round Find', '5'),
      fill('line', 'sev', 'A few round words.'),
    ];
    for (const g of good) expect(errs(g), JSON.stringify(g)).toEqual([]);
  });
  it('refuses a bad field, a bad value, a missing part', () => {
    const bad = [
      fill('colour', 'a', 'b'),
      fill('award', 'month:2026-13:player', 'W'), fill('award', 'month:2026-02-01:player', 'W'), fill('award', 'month:2026-12:cup', 'W'),
      fill('award', 'season:0:player', 'W'), fill('award', 'season:x:player', 'W'), fill('award', 'season:1:', 'W'), fill('award', 'player', 'W'),
      fill('number', 'P', '0'), fill('number', 'P', '100'), fill('number', 'P', '09'), fill('number', 'P', '1.5'), fill('number', 'P', ' 9'), fill('number', 'P', '-3'),
      fill('assists', 'P', '100'), fill('assists', 'P', '-1'), fill('assists', 'P', ''),
      fill('stars', 'P', '0'), fill('stars', 'P', '6'),
      fill('trip', 's4', '2026-12-31'), fill('trip', 's1', '2026-02-30'), fill('trip', 's1', '31 Dec'),
      fill('line', 'zzz', 'words'), fill('line', 'brabo', 'words'), fill('line', 'bra', 'words'),
      fill('quote', 'P', 'x'.repeat(2001)), fill('quote', 'P'.repeat(201), 'x'),
      fill('number', 'P', '9', 'why'), fill('quote', 'P', 'x', 'why'),
      fill('past', 'P', 'Town', 'y'.repeat(2001)),
      { type: 'fill', field: 'quote', subject: 'P' },
      { type: 'fill', field: 'quote', subject: 'P', value: 9 },
      { type: 'fill', field: 'number', subject: 'P', value: 9 },
      { type: 'fill', field: 'quote', subject: 'P', value: 'x', mood: 'sad' },
    ];
    for (const b of bad) expect(errs(b), JSON.stringify(b)).not.toEqual([]);
  });
  it('a refusal never quotes the fill text', () => {
    const secret = 'SECRETWORDS';
    for (const m of [fill('number', 'P', secret), fill('trip', 's9', secret), fill('quote', 'P', secret, secret), fill('award', secret, secret), fill('line', secret, secret), fill(secret, secret, secret)]) {
      const e = errs(m);
      expect(e).not.toEqual([]);
      expect(e.join()).not.toContain(secret);
    }
  });
});

const DAY = '2026-12-06';
let w: World;
let n = 0;
const ev = (on: string, move: unknown, chapter?: number): PackEvent => ({ id: `f${++n}`, on, move: move as Move, ...(chapter ? { chapter } : {}) });
const queue = (...evs: PackEvent[]) => { w.save.master = { ...emptyMaster(), chapter: 1, queue: evs }; };
const others = () => [...w.clubs.keys()].filter((c) => c !== OWN);
const personAt = (club: string, kind: Person['kind']): Person => [...peopleAt(w.people, club)].find((p) => p.kind === kind && !p.habitId)!;
const log = () => w.save.master!.log;
/** Everything in the world but the master state, as text (Maps and Sets included). */
const snap = (): string => JSON.stringify({ ...w, save: { ...w.save, master: null } }, (_k, v) => (v instanceof Map ? [...v] : v instanceof Set ? [...v] : v));
const fills = () => w.save.master!.fills ?? [];

beforeEach(async () => { w = await worldWithPeople(DAY); n = 0; w.save.lastPlayed = DAY; });

describe('fill: applying', () => {
  it('writes each field on its day and nothing else changes but master', () => {
    const c = others().find((x) => personAt(x, 'manager') && personAt(x, 'player'))!;
    const pl = personAt(c, 'player'), mg = personAt(c, 'manager');
    queue(
      ev(DAY, fill('award', 'month:2026-12:player', pl.name, 'a reason')), ev(DAY, fill('quote', mg.name, 'Round words.')),
      ev(DAY, fill('number', pl.name, '7')), ev(DAY, fill('assists', pl.name, '12')), ev(DAY, fill('past', pl.name, 'Round Town', '2010 to 2014')),
      ev(DAY, fill('trip', 's1', '2026-12-30')), ev(DAY, fill('stars', pl.name, '4')), ev(DAY, fill('line', c, 'Some words.')),
    );
    const before = snap();
    applyMasterDay(w, DAY);
    expect(log().map((l) => l.ok)).toEqual(Array(8).fill(true));
    expect(fills().map((f) => f.field)).toEqual(['award', 'quote', 'number', 'assists', 'past', 'trip', 'stars', 'line']);
    expect(fills()[0]).toMatchObject({ subject: 'month:2026-12:player', value: pl.name, detail: 'a reason', on: DAY, chapter: 1 });
    expect(snap()).toBe(before);
    expect(w.stories.filter((s) => s.kind === 'master')).toEqual([]);
  });
  it('the log never holds fill text', () => {
    const pl = personAt(others().find((x) => personAt(x, 'player'))!, 'player');
    queue(ev(DAY, fill('quote', 'Nobody Atall', 'SECRETWORDS')), ev(DAY, fill('number', pl.name, '5')), ev(DAY, fill('line', 'nowhere', 'SECRETWORDS')));
    applyMasterDay(w, DAY);
    expect(log().map((l) => l.ok)).toEqual([false, true, false]);
    expect(JSON.stringify(log())).not.toContain('SECRETWORDS');
  });
  it('the same field and subject: the newer replaces; past appends, 20 at most per person', () => {
    const pl = personAt(others().find((x) => personAt(x, 'player'))!, 'player');
    queue(ev(DAY, fill('number', pl.name, '5')), ev(DAY, fill('number', pl.name, '6')), ev(DAY, fill('award', 'season:1:boot', 'A', 'x')), ev(DAY, fill('award', 'season:1:player', 'B')),
      ...Array.from({ length: 22 }, (_, i) => ev(DAY, fill('past', pl.name, `Club ${i}`, `${2000 + i}`))));
    applyMasterDay(w, DAY);
    expect(fillsFor(w.save, 'number', pl.name).map((f) => f.value)).toEqual(['6']);
    expect(fillFor(w.save, 'award', 'season:1:boot')!.value).toBe('A');
    expect(fillFor(w.save, 'award', 'season:1:player')!.value).toBe('B');
    const past = fillsFor(w.save, 'past', pl.name);
    expect(past).toHaveLength(20);
    expect(past[0].value).toBe('Club 2');
    expect(past[19].value).toBe('Club 21');
    expect(fillFor(w.save, 'past', pl.name)!.value).toBe('Club 21');
  });
  it('keeps at most 500, dropping the oldest', () => {
    queue(...Array.from({ length: 510 }, (_, i) => ev(DAY, fill('award', `season:${i + 1}:goal`, `w${i}`))));
    applyMasterDay(w, DAY);
    expect(fills()).toHaveLength(500);
    expect(fills()[0].subject).toBe('season:11:goal');
    expect(fills()[499].subject).toBe('season:510:goal');
  });
  it('an unknown person, a Brabo habit player and Brabo are skipped and logged; an award may name a Brabo player', () => {
    const c = others().find((x) => personAt(x, 'player') && personAt(x, 'manager'))!;
    const mine = personAt(c, 'player'); mine.habitId = 'steps' as never;
    const former = personAt(c, 'manager'); former.former = true;
    queue(
      ev(DAY, fill('quote', 'Nobody Atall', 'x')),
      ev(DAY, fill('number', mine.name, '9')), ev(DAY, fill('assists', mine.name, '9')), ev(DAY, fill('past', mine.name, 'Town')), ev(DAY, fill('stars', mine.name, '3')),
      ev(DAY, fill('quote', former.name, 'x')),
      ev(DAY, fill('line', OWN, 'x')), ev(DAY, fill('line', 'brabo', 'x')),
      ev(DAY, fill('award', 'month:2026-12:player', mine.name, 'why')),
    );
    applyMasterDay(w, DAY);
    expect(log().map((l) => l.ok)).toEqual([false, false, false, false, false, false, false, false, true]);
    expect(fills().map((f) => f.field)).toEqual(['award']);
    expect(fillFor(w.save, 'award', 'month:2026-12:player')!.value).toBe(mine.name);
  });
  it('a manager is not a player: number for a manager, quote for a player are skipped', () => {
    const c = others().find((x) => personAt(x, 'player') && personAt(x, 'manager'))!;
    queue(ev(DAY, fill('number', personAt(c, 'manager').name, '5')), ev(DAY, fill('quote', personAt(c, 'player').name, 'x')));
    applyMasterDay(w, DAY);
    expect(log().map((l) => l.ok)).toEqual([false, false]);
  });
  it('a fill queued for tomorrow waits', () => {
    queue(ev('2026-12-07', fill('trip', 's1', '2026-12-30')));
    applyMasterDay(w, DAY);
    expect(fills()).toEqual([]);
    expect(w.save.master!.queue).toHaveLength(1);
    applyMasterDay(w, '2026-12-07');
    expect(fills()).toHaveLength(1);
  });
});

describe('fill: reading', () => {
  const save = (lastPlayed: string | undefined, list: { field: string; subject: string; value: string; on: string }[]) =>
    ({ lastPlayed, master: { ...emptyMaster(), fills: list.map((f) => ({ ...f, chapter: 1 })) } }) as never;
  it('returns nothing dated after the last played day, and the newest', () => {
    const s = save('2026-12-06', [
      { field: 'trip', subject: 's1', value: '2026-12-20', on: '2026-12-05' }, { field: 'trip', subject: 's1', value: '2026-12-21', on: '2026-12-08' },
    ]);
    expect(fillFor(s, 'trip', 's1')!.value).toBe('2026-12-20');
    expect(fillsFor(s, 'trip').map((f) => f.value)).toEqual(['2026-12-20']);
    expect(fillFor(save(undefined, []), 'trip', 's1')).toBeUndefined();
    expect(fillsFor(save('2026-12-09', [{ field: 'trip', subject: 's1', value: 'v', on: '2026-12-08' }]), 'trip', 's2')).toEqual([]);
  });
  it('a hand-edited save with fills not a list, or odd rows, gives nothing rather than throwing', () => {
    const odd = (fills: unknown) => ({ lastPlayed: '2026-12-09', master: { chapter: 1, fills } }) as never;
    for (const f of ['text', 7, { a: 1 }, null]) {
      expect(fillsFor(odd(f), 'quote')).toEqual([]);
      expect(fillFor(odd(f), 'quote', 'X')).toBeUndefined();
    }
    const rows = odd([null, 4, 'x', { field: 'quote' }, { field: 'quote', subject: 'X', value: 'ok', on: '2026-12-08', chapter: 1 }]);
    expect(fillsFor(rows, 'quote').map((r) => r.value)).toEqual(['ok']);
    expect(fillFor(rows, 'quote', 'X')!.value).toBe('ok');
  });
  it('an old save without fills reads as empty', () => {
    expect(fillFor({ lastPlayed: DAY } as never, 'quote', 'X')).toBeUndefined();
    expect(fillsFor({ lastPlayed: DAY, master: { chapter: 1 } } as never, 'quote')).toEqual([]);
  });
});

describe('fill: saves, packs and backups', () => {
  it('an old pack (no fills) and an old save (no fills) still load and apply', async () => {
    const r = await importPack({ app: 'health', kind: 'storypack', version: 1, chapter: 1, writtenAt: DAY, chronicle: { title: 'T', opening: 'O' } }, DAY);
    expect(r.ok).toBe(true);
    w.save.master = { chapter: 1, queue: [] } as never;
    expect(() => applyMasterDay(w, DAY)).not.toThrow();
  });
  it('a fill pack imports, applies, survives a backup round trip, and undo drops only queued fills', async () => {
    const club = (await db.fbClubs.toArray()).find((c) => c.id !== OWN)!.id;
    const r = await importPack({ ...mk(fill('line', club, 'Some words.')), events: [
      { id: 'a', on: '2026-12-07', move: fill('line', club, 'Some words.') }, { id: 'b', on: '2026-12-20', move: fill('trip', 's1', '2027-01-05') },
    ] }, DAY);
    expect(r).toEqual({ ok: true, chapter: 1 });
    const save = (await db.fbSave.get('save'))!;
    const w2 = { ...w, save } as World;
    applyMasterDay(w2, '2026-12-07');
    await db.fbSave.put(w2.save);
    const file = await exportData();
    await db.fbSave.clear();
    await restoreData(file);
    const back = (await db.fbSave.get('save'))!;
    expect(back.master!.fills).toEqual([expect.objectContaining({ field: 'line', subject: club, value: 'Some words.', on: '2026-12-07', chapter: 1 })]);
    expect(await undoLastChapter('2026-12-08')).toEqual({ ok: true });
    const after = (await db.fbSave.get('save'))!.master!;
    expect(after.queue).toEqual([]);
    expect(after.fills).toHaveLength(1);
  });
});
