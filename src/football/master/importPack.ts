// Import a story pack, and undo the last chapter (narrowly).
import { db } from '../../db/db';
import { addDays, type DayKey } from '../../domain/dates';
import { OWN } from '../store/season';
import type { FbSave } from '../store/tables';
import { checkPack } from './pack';
import { emptyMaster, type MasterState } from './state';

/** Undo is offered for this many days after an import. */
export const UNDO_DAYS = 7;

export async function importPack(raw: unknown, today: DayKey): Promise<{ ok: true; chapter: number } | { ok: false; errors: string[] }> {
  const save0 = await db.fbSave.get('save');
  if (!save0) return { ok: false, errors: ['There is no football club yet.'] };
  const ids = new Set((await db.fbClubs.toArray()).map((c) => c.id));
  ids.add(OWN);
  const r = checkPack(raw, ids, save0.lastPlayed);
  if (!r.ok) return r;
  const { pack } = r;
  return db.transaction('rw', db.fbSave, async () => {
    const save = (await db.fbSave.get('save')) as FbSave;
    const m: MasterState = { ...emptyMaster(), ...(save.master ?? {}) };
    if (pack.chapter <= m.chapter) return { ok: false as const, errors: [`Chapter ${pack.chapter} is already in`] };
    const c = pack.chapter;
    const lore = new Map(m.lore.map((l) => [l.id, l]));
    for (const l of pack.lore ?? []) lore.set(l.id, { id: l.id, clubs: l.clubs ?? [], people: l.people ?? [], text: l.text, chapter: c });
    const next: MasterState = {
      ...m,
      chapter: c,
      notebook: pack.notebook ?? '',
      lore: [...lore.values()],
      queue: [...m.queue, ...(pack.events ?? []).map((e) => ({ ...e, chapter: c }))],
      wishlist: [...m.wishlist, ...(pack.wishlist ?? []).map((w) => ({ ...w, chapter: c }))],
      chapters: [...m.chapters, { chapter: c, importedOn: today, title: pack.chronicle.title, opening: pack.chronicle.opening, pages: pack.chronicle.pages ?? [] }],
      front: [...m.front, ...(pack.front ? [{ ...pack.front, clubs: pack.front.clubs ?? [], chapter: c }] : [])],
      lastImport: { chapter: c, on: today, at: Date.now(), prevNotebook: m.notebook, prevWishlist: m.wishlist },
    };
    await db.fbSave.put({ ...save, master: next });
    return { ok: true as const, chapter: c };
  });
}

export function canUndo(save: FbSave, today: DayKey): boolean {
  const li = save.master?.lastImport;
  return !!li && today <= addDays(li.on, UNDO_DAYS);
}

/**
 * Takes the last chapter back, narrowly: what it has not played yet (its queued moves, chronicle chapter and pages,
 * front entries, forms, rivalries, storylines and lore) goes, and the notebook and wishlist come back as they were.
 * What already happened (stories, transfers, scores, Brabo's matches and squad) stays. Only the last chapter, and only
 * once: afterwards an earlier chapter cannot be undone.
 */
export async function undoLastChapter(today: DayKey): Promise<{ ok: true } | { ok: false; why: string }> {
  return db.transaction('rw', db.fbSave, async () => {
    const save = await db.fbSave.get('save');
    const m = save?.master;
    const li = m?.lastImport;
    if (!save || !m || !li) return { ok: false as const, why: 'There is no chapter to undo.' };
    if (!canUndo(save, today)) return { ok: false as const, why: 'It is more than 7 days since that chapter came in, so it can no longer be undone.' };
    const other = <T extends { chapter?: number }>(x: T) => x.chapter !== li.chapter;
    const { lastImport: _gone, ...rest } = m;
    const next: MasterState = {
      ...rest,
      chapter: Math.max(0, m.chapter - 1),
      notebook: li.prevNotebook,
      wishlist: li.prevWishlist,
      queue: m.queue.filter(other),
      chapters: m.chapters.filter((c) => c.chapter !== li.chapter),
      front: m.front.filter(other),
      forms: m.forms.filter(other),
      rivalries: m.rivalries.filter(other),
      storylines: m.storylines.filter(other),
      lore: m.lore.filter(other),
    };
    await db.fbSave.put({ ...save, master: next });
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
