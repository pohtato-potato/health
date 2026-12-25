import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { defaultSettings } from '../src/db/actions';
import { db, TABLES } from '../src/db/db';
import { migrateToV2 } from '../src/db/migrate';
import { buildFullBackup, readBackupFile, restoreAll } from '../src/db/fullBackup';
import { exportData, parseBackup, restoreData } from '../src/db/backup';

const wipe = () => Promise.all(db.tables.map((t) => t.clear()));
const dump = async () => {
  const out: Record<string, unknown[]> = {};
  for (const t of TABLES) out[t] = await db.table(t).toArray();
  // A backup is JSON, so a key holding undefined and a missing key are the same thing.
  return JSON.parse(JSON.stringify(out)) as typeof out;
};

async function seed() {
  await db.settings.put({ ...defaultSettings(), goalDate: '2027-03-01', reviewDay: 2 });
  await db.days.put({ date: '2026-11-04', restDay: true, watch: { sleep: 81, readiness: 64 }, ticks: { 'a:0': 9 }, steps: 4321 });
  await db.days.put({ date: '2026-11-05', watch: { readiness: 0 }, noDrinks: true });
  await db.table('measurements').put({ id: 'm1', date: '2026-11-04', kind: 'waistRelaxed', cm: 80 });
  await db.table('corrections').put({ id: 'c1', date: '2026-11-04', what: 'Steps', was: 'not logged', now: '4321', note: 'made up', at: 1 });
}

describe('a full backup and restore', () => {
  beforeEach(async () => {
    await wipe();
  });

  it('brings every table, photo and clip back as it was', async () => {
    await seed();
    await db.table('photos').put({ id: 'p1', date: '2026-11-04', pose: 'front', blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' }) });
    await db.table('clips').put({ id: 'k1', date: '2026-11-04', type: 'video/webm', blob: new Blob([new Uint8Array([4, 5])], { type: 'video/webm' }) });
    await migrateToV2(db); // as on any phone that has opened the app
    const before = await dump();
    const { bytes, name } = await buildFullBackup();
    const parsed = await readBackupFile(new File([bytes as BlobPart], name));
    await wipe();
    await restoreAll(parsed);
    expect(await dump()).toEqual(before);
    expect(await db.days.get('2026-11-04')).toMatchObject({ restDay: true, watch: { sleep: 81, readiness: 64 } });
    expect((await db.days.get('2026-11-05'))?.watch).toEqual({ readiness: 0 });
    const photo = (await db.table('photos').get('p1')) as { blob: Blob; pose: string };
    expect(photo.pose).toBe('front');
    expect([...new Uint8Array(await photo.blob.arrayBuffer())]).toEqual([1, 2, 3]);
    const clip = (await db.table('clips').get('k1')) as { blob: Blob };
    expect([...new Uint8Array(await clip.blob.arrayBuffer())]).toEqual([4, 5]);
  });

  it('carries your own eras and lines, and takes a backup from before them', async () => {
    const myEras = [{ id: 'era-a', name: 'Made-up stretch', from: '2026-11-02', to: '2026-11-20' }];
    const lines = { '2026-11-02': 'A made-up week.', '2026-11': 'A made-up month.' };
    await db.settings.put({ ...defaultSettings(), myEras, lines });
    await db.days.put({ date: '2026-11-04', steps: 100 });
    const { bytes, name } = await buildFullBackup();
    const parsed = await readBackupFile(new File([bytes as BlobPart], name));
    await wipe();
    await restoreAll(parsed);
    expect(await db.settings.get('app')).toMatchObject({ myEras, lines });

    const older = await exportData();
    const s = older.tables.settings![0] as unknown as Record<string, unknown>;
    delete s.myEras;
    delete s.lines;
    await wipe();
    await restoreData(parseBackup(JSON.stringify(older)));
    const back = await db.settings.get('app');
    expect(back?.myEras).toBeUndefined();
    expect(back?.lines).toBeUndefined();
    expect(await db.days.count()).toBe(1);
  });

  it('takes an older backup without restDay or watch, and adds neither', async () => {
    await seed();
    const file = await exportData();
    file.tables.days = [{ date: '2026-11-01', steps: 100 }];
    delete file.tables.corrections;
    await restoreData(parseBackup(JSON.stringify(file)));
    const days = await db.days.toArray();
    expect(days).toEqual([{ date: '2026-11-01', steps: 100 }]);
    expect(await db.table('corrections').count()).toBe(0);
  });
});
