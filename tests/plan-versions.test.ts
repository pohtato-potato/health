import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { getSettings, patchSettings } from '../src/db/actions';
import { exportData, parseBackup, restoreData } from '../src/db/backup';
import { HealthDB, db, setDatabase } from '../src/db/db';
import { PLAN } from './fixtures';

let n = 0;
beforeEach(async () => {
  setDatabase(new HealthDB(`plan-versions-${++n}`));
  await db.open();
});

const file = async () => parseBackup(JSON.stringify(await exportData()));

describe('saved plan versions', () => {
  it('go into a backup and come back with a restore', async () => {
    await patchSettings({ plan: PLAN, planVersions: [{ at: 1, plan: PLAN }] });
    const backup = await file();
    await patchSettings({ planVersions: [] });
    await restoreData(backup);
    expect((await getSettings()).planVersions).toEqual([{ at: 1, plan: PLAN }]);
  });

  it('an older backup without them still restores', async () => {
    await patchSettings({ plan: PLAN });
    const old = await file();
    expect(old.tables.settings![0]).not.toHaveProperty('planVersions');
    await patchSettings({ planVersions: [{ at: 1, plan: PLAN }] });
    await restoreData(old);
    const s = await getSettings();
    expect(s.plan?.name).toBe(PLAN.name);
    expect(s.planVersions).toBeUndefined();
  });
});
