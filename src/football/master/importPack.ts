// Import a story pack (with a snapshot first), and undo the last chapter.
import { db, TABLES } from '../../db/db';
import { addDays, type DayKey } from '../../domain/dates';
import { OWN } from '../store/season';
import type { FbSave } from '../store/tables';
import { checkPack } from './pack';
import { emptyMaster, type FbSnapshot, type MasterState } from './state';

/** Undo is offered for this many days after an import. */
export const UNDO_DAYS = 7;
const FB = TABLES.filter((t) => t.startsWith('fb'));

export async function importPack(raw: unknown, today: DayKey): Promise<{ ok: true; chapter: number } | { ok: false; errors: string[] }> {
  const save0 = await db.fbSave.get('save');
  if (!save0) return { ok: false, errors: ['There is no football club yet.'] };
  const ids = new Set((await db.fbClubs.toArray()).map((c) => c.id));
  ids.add(OWN);
  const r = checkPack(raw, ids, save0.lastPlayed);
  if (!r.ok) return r;
  const { pack } = r;
  return db.transaction('rw', [...FB.map((t) => db.table(t)), db.fbSnapshots], async () => {
    const save = (await db.fbSave.get('save')) as FbSave;
    const m: MasterState = { ...emptyMaster(), ...(save.master ?? {}) };
    if (pack.chapter <= m.chapter) return { ok: false as const, errors: [`Chapter ${pack.chapter} is already in`] };
    const tables: Record<string, unknown[]> = {};
    for (const t of FB) tables[t] = await db.table(t).toArray();
    const snap: FbSnapshot = { id: `snap-${pack.chapter}`, takenOn: today, chapter: pack.chapter, tables };
    await db.fbSnapshots.clear();
    await db.fbSnapshots.put(snap);
    const lore = new Map(m.lore.map((l) => [l.id, l]));
    for (const l of pack.lore ?? []) lore.set(l.id, { id: l.id, clubs: l.clubs ?? [], people: l.people ?? [], text: l.text });
    const next: MasterState = {
      ...m,
      chapter: pack.chapter,
      notebook: pack.notebook ?? '',
      lore: [...lore.values()],
      queue: [...m.queue, ...(pack.events ?? []).map((e) => ({ ...e, chapter: pack.chapter }))],
      wishlist: [...m.wishlist, ...(pack.wishlist ?? []).map((w) => ({ ...w, chapter: pack.chapter }))],
      chapters: [...m.chapters, { chapter: pack.chapter, importedOn: today, title: pack.chronicle.title, opening: pack.chronicle.opening, pages: pack.chronicle.pages ?? [] }],
      front: [...m.front, ...(pack.front ? [{ ...pack.front, clubs: pack.front.clubs ?? [] }] : [])],
      lastImport: { chapter: pack.chapter, on: today, snapshotId: snap.id },
    };
    await db.fbSave.put({ ...save, master: next });
    return { ok: true as const, chapter: pack.chapter };
  });
}

export function canUndo(save: FbSave, today: DayKey): boolean {
  const li = save.master?.lastImport;
  return !!li && today <= addDays(li.on, UNDO_DAYS);
}

/** Puts the football tables and the save back to before the last import, except Brabo's played matches. */
export async function undoLastChapter(today: DayKey): Promise<{ ok: true } | { ok: false; why: string }> {
  return db.transaction('rw', [...FB.map((t) => db.table(t)), db.fbSnapshots], async () => {
    const save = await db.fbSave.get('save');
    const li = save?.master?.lastImport;
    if (!save || !li) return { ok: false as const, why: 'There is no chapter to undo.' };
    if (!canUndo(save, today)) return { ok: false as const, why: 'It is more than 7 days since that chapter came in, so it can no longer be undone.' };
    const snap = await db.fbSnapshots.get(li.snapshotId);
    if (!snap) return { ok: false as const, why: 'The copy from before that chapter is gone.' };
    for (const t of FB) {
      if (t === 'fbMatches') continue;
      await db.table(t).clear();
      const rows = snap.tables[t] ?? [];
      if (rows.length) await db.table(t).bulkPut(rows);
    }
    await db.fbSnapshots.delete(snap.id);
    return { ok: true as const };
  });
}

/** Drops the big moment card (sent, or not now). */
export async function clearBigMoment(): Promise<void> {
  await db.transaction('rw', db.fbSave, async () => {
    const save = await db.fbSave.get('save');
    if (!save?.master?.bigMoment) return;
    const { bigMoment: _gone, ...rest } = save.master;
    await db.fbSave.put({ ...save, master: rest });
  });
}
