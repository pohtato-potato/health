import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { saveMorningLog } from '../src/db/actions';
import { db, HealthDB, setDatabase } from '../src/db/db';
import { undoEdit } from '../src/db/edits';

beforeEach(async () => {
  setDatabase(new HealthDB(`rest-day-${Math.random()}`));
  await db.open();
});

describe('rest day and watch scores', () => {
  it('saves them, leaves them alone when not given, and removes them when cleared', async () => {
    await saveMorningLog('2026-10-13', { restDay: true, watch: { sleep: 80 } }, '2026-10-12');
    await saveMorningLog('2026-10-13', { weightKg: 70 }, '2026-10-12');
    expect(await db.days.get('2026-10-13')).toMatchObject({ restDay: true, watch: { sleep: 80 } });
    const edit = await saveMorningLog('2026-10-13', { restDay: false, watch: {} }, '2026-10-12');
    const day = await db.days.get('2026-10-13');
    expect(day && ('restDay' in day || 'watch' in day)).toBe(false);
    await undoEdit(edit);
    expect(await db.days.get('2026-10-13')).toMatchObject({ restDay: true, watch: { sleep: 80 } });
  });
});
