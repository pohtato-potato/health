import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { addEntry, updateEntry } from '../src/db/actions';
import { db, HealthDB, setDatabase } from '../src/db/db';
import { undoEdit } from '../src/db/edits';

beforeEach(async () => {
  setDatabase(new HealthDB('undo-entry-correction'));
  await db.open();
});

describe('undoing a corrected food entry', () => {
  it('puts the old numbers back even when the correction cleared a field', async () => {
    const e = await addEntry({ date: '2026-10-13', meal: 'lunch', at: 1, kind: 'quick', name: 'Plate', portion: '1', kcal: 100, protein: 5 });
    await updateEntry(e.id, { kcal: 150, own: undefined });
    const edit = await db.edits.orderBy('id').last();
    expect(await undoEdit(edit!.id!)).toBe(true);
    expect((await db.entries.get(e.id))?.kcal).toBe(100);
  });
});
