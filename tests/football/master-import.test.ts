import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { exportData, restoreData } from '../../src/db/backup';
import { db } from '../../src/db/db';
import { canUndo, importPack, undoLastChapter } from '../../src/football/master/importPack';
import { kickOff } from '../../src/football/store/play';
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
    expect(m.queue[0].chapter).toBe(1);
    expect(m.lastImport).toMatchObject({ prevNotebook: '', prevWishlist: [] });
  });
  it('refuses a pack with errors and changes nothing', async () => {
    const r = await importPack(pack(1, { chapter: 0, writtenAt: 'x' }), TODAY);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.length).toBe(2);
    expect((await db.fbSave.get('save'))!.master).toBeUndefined();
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
  it('undo takes back what the chapter had not played, keeps Brabo matches, and restores notebook and wishlist', async () => {
    await importPack(pack(1, { notebook: 'one', wishlist: [{ want: 'first' }] }), TODAY);
    await importPack(pack(2, { notebook: 'two', wishlist: [{ want: 'second' }], front: { on: '2026-12-20', headline: 'H', text: 'T' }, lore: [{ id: 'lore-2', text: 'New.' }] }), TODAY);
    const row = { id: 'm-played', date: TODAY, season: 1, day: 1, comp: 'league' } as never;
    await db.fbMatches.put(row);
    expect(canUndo((await db.fbSave.get('save'))!, '2026-12-10')).toBe(true);
    expect(await undoLastChapter('2026-12-10')).toEqual({ ok: true });
    const m = (await db.fbSave.get('save'))!.master!;
    expect(m.chapter).toBe(1);
    expect(m.notebook).toBe('one');
    expect(m.wishlist).toEqual([{ want: 'first', chapter: 1 }]);
    expect(m.queue.map((e) => e.id)).toEqual(['c1e1']);
    expect(m.chapters.map((c) => c.chapter)).toEqual([1]);
    expect(m.front).toEqual([]);
    expect(m.lore.map((l) => l.id)).toEqual(['lore-1']);
    expect(m.lastImport).toBeUndefined();
    expect(await db.fbMatches.get('m-played')).toEqual(row);
    // An earlier chapter cannot be undone now.
    expect(canUndo((await db.fbSave.get('save'))!, '2026-12-10')).toBe(false);
    expect((await undoLastChapter('2026-12-10')).ok).toBe(false);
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
  it('after a day is played, undo removes the future move, keeps the applied story and Brabo matches, and steps the chapter back', async () => {
    const news = (id: string, on: string, headline: string) => ({ id, on, move: { type: 'news', where: 'roundup', headline, text: 'x', clubs: [], people: [] } });
    await importPack(pack(1, { events: [news('a', TODAY, 'APPLIED-STORY'), news('b', '2026-12-20', 'FUTURE-STORY')] }), TODAY);
    await kickOff(TODAY);
    const mid = (await db.fbSave.get('save'))!.master!;
    expect(mid.queue.map((e) => e.id)).toEqual(['b']);
    expect(mid.log.map((l) => [l.eventId, l.ok])).toEqual([['a', true]]);
    const matches = await db.fbMatches.toArray();
    const stories = (await db.fbStories.toArray()).filter((x) => x.kind === 'master');
    expect(stories).toHaveLength(1);
    expect((await undoLastChapter('2026-12-07')).ok).toBe(true);
    const m = (await db.fbSave.get('save'))!.master!;
    expect(m.queue).toEqual([]);
    expect(m.chapter).toBe(0);
    expect(await db.fbStories.get(stories[0].id)).toBeTruthy();
    expect(await db.fbMatches.toArray()).toEqual(matches);
  });
});

describe('backups', () => {
  it('a backup carries save.master', async () => {
    await importPack(pack(), TODAY);
    const file = await exportData();
    const json = JSON.parse(JSON.stringify(file));
    expect(json.tables.fbSave[0].master.chapter).toBe(1);
    expect(json.tables.fbSave[0].master.notebook).toBe('private plans');
    expect(json.tables.fbSave[0].master.log).toEqual([]);
    expect(json.tables.fbSave[0].master.chapters).toHaveLength(1);
    await db.fbSave.clear();
    await restoreData(json);
    expect((await db.fbSave.get('save'))!.master!.chapter).toBe(1);
  });
});
