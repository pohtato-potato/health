import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { saveMeasurement, saveWaistReading } from '../src/db/actions';
import { exportData, restoreData } from '../src/db/backup';
import { db, HealthDB, setDatabase } from '../src/db/db';

let n = 0;
beforeEach(async () => {
  setDatabase(new HealthDB(`waist-save-${++n}`));
  await db.open();
});

describe('saveWaistReading: the morning log waist', () => {
  it('writes a measurement dated that day', async () => {
    await saveWaistReading('2026-11-30', { waistStanding: 34.2, waistRelaxed: 36 });
    expect(await db.measurements.toArray()).toEqual([expect.objectContaining({ date: '2026-11-30', waistStanding: 34.2, waistRelaxed: 36 })]);
  });
  it('merges into an existing same-day measurement', async () => {
    const a = await saveMeasurement({ date: '2026-11-30', shoulders: 46 });
    await saveWaistReading('2026-11-30', { waistRelaxed: 36 });
    const all = await db.measurements.toArray();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ id: a.id, shoulders: 46, waistRelaxed: 36 });
  });
  it('saves nothing when nothing was entered', async () => {
    await saveWaistReading('2026-11-30', {});
    expect(await db.measurements.count()).toBe(0);
  });
});

describe('the new check-in readings travel in a backup', () => {
  it('keeps arms, dead hang and chin-ups through export and restore', async () => {
    await saveMeasurement({ date: '2026-12-01', armL: 13.5, armR: 14, hangSeconds: 42, chinUps: 4 });
    const backup = await exportData();
    await db.measurements.clear();
    await restoreData(backup);
    expect(await db.measurements.toArray()).toEqual([expect.objectContaining({ armL: 13.5, armR: 14, hangSeconds: 42, chinUps: 4 })]);
  });
});
