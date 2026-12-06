import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { exportData, restoreData } from '../../src/db/backup';
import { db } from '../../src/db/db';
import { canUndo, importPack, undoLastChapter } from '../../src/football/master/importPack';
import { worldWithPeople } from './fixture3a';

const TODAY = '2026-12-06';
const pack = (chapter = 1, extra: Record<string, unknown> = {}) => ({
  app: 'health', kind: 'storypack', version: 1, chapter, writtenAt: TODAY,
  notebook: 'private plans',
  chronicle: { title: 'The story so far', opening: 'It begins.', pages: [{ on: '2026-12-12', title: 'A page', text: 'Text.' }] },
  lore: [{ id: 'lore-1', clubs: [], people: [], text: 'Old debts.' }],
  wishlist: [{ want: 'A winter cup' }],
  events: [{ id: `c${chapter}e1`, on: '2026-12-09', move: { type: 'rival', a: 'brabo', b: 'sev', why: 'x' } }],
  ...extra,
});

let firstClub = '';
beforeEach(async () => {
  await worldWithPeople(TODAY);
  firstClub = (await db.fbClubs.toArray()).find((c) => c.id !== 'bra')!.id;
});

describe('importPack', () => {
  it('imports chapter 1 and queues its events', async () => {
    const r = await importPack(pack(), TODAY);
    expect(r).toEqual({ ok: true, chapter: 1 });
    const m = (await db.fbSave.get('save'))!.master!;
    expect(m.chapter).toBe(1);
    expect(m.queue.map((e) => e.id)).toEqual(['c1e1']);
    expect(m.notebook).toBe('private plans');
    expect(m.wishlist).toEqual([{ want: 'A winter cup', chapter: 1 }]);
    expect(m.chapters[0].title).toBe('The story so far');
    expect(m.lore).toHaveLength(1);
    expect(m.lastImport).toMatchObject({ chapter: 1, on: TODAY });
    expect(await db.fbSnapshots.count()).toBe(1);
  });
  it('refuses a pack with errors and changes nothing', async () => {
    const r = await importPack(pack(1, { chapter: 0, writtenAt: 'x' }), TODAY);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.length).toBe(2);
    expect((await db.fbSave.get('save'))!.master).toBeUndefined();
    expect(await db.fbSnapshots.count()).toBe(0);
  });
  it('refuses the same chapter twice', async () => {
    await importPack(pack(), TODAY);
    const r = await importPack(pack(), TODAY);
    expect(r).toEqual({ ok: false, errors: ['Chapter 1 is already in'] });
    expect((await db.fbSave.get('save'))!.master!.queue).toHaveLength(1);
  });
  it('takes a pack naming an ordinary club and rejects a made-up one', async () => {
    const ok = await importPack(pack(1, { events: [{ id: 'z', on: '2026-12-09', move: { type: 'sack', club: firstClub, why: 'x' } }] }), TODAY);
    expect(ok.ok).toBe(true);
    const bad = await importPack(pack(2, { events: [{ id: 'z', on: '2026-12-09', move: { type: 'sack', club: 'nowhere', why: 'x' } }] }), TODAY);
    expect(bad.ok).toBe(false);
  });
});

describe('undoLastChapter', () => {
  it('undo restores the world but keeps fbMatches', async () => {
    const before = (await db.fbSave.get('save'))!.budget;
    await importPack(pack(), TODAY);
    const save = (await db.fbSave.get('save'))!;
    await db.fbSave.put({ ...save, budget: before + 7 });
    const row = { id: 'm-played', date: TODAY, season: 1, day: 1, comp: 'league' } as never;
    await db.fbMatches.put(row);
    expect(canUndo((await db.fbSave.get('save'))!, '2026-12-10')).toBe(true);
    expect(await undoLastChapter('2026-12-10')).toEqual({ ok: true });
    const after = (await db.fbSave.get('save'))!;
    expect(after.budget).toBe(before);
    expect(after.master?.chapter ?? 0).toBe(0);
    expect(await db.fbMatches.get('m-played')).toBeTruthy();
    expect(await db.fbSnapshots.count()).toBe(0);
  });
  it('undo is refused after 7 days', async () => {
    await importPack(pack(), TODAY);
    expect(canUndo((await db.fbSave.get('save'))!, '2026-12-13')).toBe(true);
    expect(canUndo((await db.fbSave.get('save'))!, '2026-12-14')).toBe(false);
    const r = await undoLastChapter('2026-12-14');
    expect(r.ok).toBe(false);
    expect((await db.fbSave.get('save'))!.master!.chapter).toBe(1);
  });
  it('undo with nothing imported is refused', async () => {
    expect((await undoLastChapter(TODAY)).ok).toBe(false);
  });
  it('after days played, undo keeps Brabo matches and drops the queue', async () => {
    await importPack(pack(), TODAY);
    // days pass: Brabo plays two matches, the world's saved rows change
    await db.fbMatches.bulkPut([{ id: 'a', date: '2026-12-07', season: 1, day: 1, comp: 'league' }, { id: 'b', date: '2026-12-08', season: 1, day: 2, comp: 'league' }] as never[]);
    await db.fbNews.put({ id: 'late', date: '2026-12-08' } as never);
    expect((await undoLastChapter('2026-12-09')).ok).toBe(true);
    expect(await db.fbMatches.count()).toBe(2);
    expect(await db.fbNews.get('late')).toBeUndefined();
    expect((await db.fbSave.get('save'))!.master?.queue ?? []).toEqual([]);
  });
});

describe('backups', () => {
  it('a backup carries save.master and leaves out fbSnapshots', async () => {
    await importPack(pack(), TODAY);
    const file = await exportData();
    const json = JSON.parse(JSON.stringify(file));
    expect(json.tables.fbSave[0].master.chapter).toBe(1);
    expect(json.tables.fbSave[0].master.notebook).toBe('private plans');
    expect(json.tables.fbSave[0].master.log).toEqual([]);
    expect(json.tables.fbSave[0].master.chapters).toHaveLength(1);
    expect('fbSnapshots' in json.tables).toBe(false);
    await db.fbSave.clear();
    await restoreData(json);
    expect((await db.fbSave.get('save'))!.master!.chapter).toBe(1);
  });
});
