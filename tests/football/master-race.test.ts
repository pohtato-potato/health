import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../src/db/db';
import { clearBigMoment, importPack, undoLastChapter } from '../../src/football/master/importPack';
import { emptyMaster } from '../../src/football/master/state';
import { loadWorld, saveWorld } from '../../src/football/store/play';
import { worldWithPeople } from './fixture3a';

const TODAY = '2026-12-06';
const pack = (chapter: number) => ({
  app: 'health', kind: 'storypack', version: 1, chapter, writtenAt: TODAY,
  chronicle: { title: `Chapter ${chapter}`, opening: 'It begins.' },
  events: [{ id: `r${chapter}`, on: '2026-12-09', move: { type: 'rival', a: 'brabo', b: 'sev', why: 'x' } }],
});
const chapterNow = async () => (await db.fbSave.get('save'))!.master?.chapter ?? 0;

beforeEach(async () => { await worldWithPeople(TODAY); });

describe('a fold that is saving while the owner imports, undoes or dismisses', () => {
  it('an import between loadWorld and saveWorld survives: the save is refused so the night plays again', async () => {
    const save = (await db.fbSave.get('save'))!;
    const w = await loadWorld(save, TODAY);
    expect((await importPack(pack(1), TODAY)).ok).toBe(true);
    expect(await saveWorld(w, save, () => true)).toBe(false);
    expect(await chapterNow()).toBe(1);
    // Played again from what is stored now, it saves and keeps the chapter.
    const save2 = (await db.fbSave.get('save'))!;
    expect(await saveWorld(await loadWorld(save2, TODAY), save2, () => true)).toBe(true);
    expect(await chapterNow()).toBe(1);
  });
  it('an undo between loadWorld and saveWorld survives too', async () => {
    await importPack(pack(1), TODAY);
    const save = (await db.fbSave.get('save'))!;
    const w = await loadWorld(save, TODAY);
    expect((await undoLastChapter(TODAY)).ok).toBe(true);
    expect(await saveWorld(w, save, () => true)).toBe(false);
    expect(await chapterNow()).toBe(0);
  });
  it('a big moment dismissed while the fold played stays dismissed', async () => {
    await db.fbSave.update('save', { master: { ...emptyMaster(), chapter: 1, bigMoment: { kind: 'title', date: TODAY, text: 'Brabo are champions' } } });
    const save = (await db.fbSave.get('save'))!;
    const w = await loadWorld(save, TODAY);
    await clearBigMoment();
    expect(await saveWorld(w, save, () => true)).toBe(true);
    expect((await db.fbSave.get('save'))!.master!.bigMoment).toBeUndefined();
  });
  it('a big moment the fold itself sets is kept', async () => {
    await db.fbSave.update('save', { master: { ...emptyMaster(), chapter: 1, bigMoment: { kind: 'title', date: TODAY, text: 'old' } } });
    const save = (await db.fbSave.get('save'))!;
    const w = await loadWorld(save, TODAY);
    await clearBigMoment();
    w.save.master = { ...w.save.master!, bigMoment: { kind: 'run', date: TODAY, text: 'new' } };
    expect(await saveWorld(w, save, () => true)).toBe(true);
    expect((await db.fbSave.get('save'))!.master!.bigMoment?.text).toBe('new');
  });
});
