import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { patchDay, setTargets } from '../../src/db/actions';
import { HealthDB, db, setDatabase } from '../../src/db/db';
import { addDays } from '../../src/domain/dates';
import { finishPaused, kickOff, migrateSave } from '../../src/football/store/play';
import { playDueDone } from './helpers/matchday';
import { foundClub } from '../../src/football/store/save';
import { waitingOf } from '../../src/football/store/waiting';
import { endedOf, type StoredMatch } from '../../src/football/store/tables';
import { atOn } from '../../src/domain/dates';

const T = { kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 8000, waterMl: 0, sleepMin: 450, sessionsPerWeek: 3 };
let n = 0;
beforeEach(async () => {
  setDatabase(new HealthDB(`fb-ended-${++n}`));
  await db.open();
  await setTargets(T, '2026-01-01');
  for (let i = 0; i < 20; i++) await patchDay(addDays('2026-10-01', i), { steps: 9000 + i * 100, sleep: { asleep: 1380, woke: 420 } });
  await foundClub('2026-10-10', { shirt: 'H1', crest: 'a' });
});

describe('how a match ended', () => {
  it('records watched, skipped and assistant', async () => {
    await kickOff('2026-10-10');
    const frozen = waitingOf(await db.fbSave.get('save'))[0].prep.oppXi ?? [];
    const readPeople = vi.spyOn(db.fbPeople, 'toArray');
    const writePeople = vi.spyOn(db.fbPeople, 'bulkPut');
    const w = await finishPaused({ how: 'watched' }).then((match) => {
      expect(readPeople).not.toHaveBeenCalled();
      const updated = writePeople.mock.calls.flatMap(([people]) => people.map(({ id }) => id));
      expect(updated.sort()).toEqual(frozen.map(({ id }) => id).sort());
      return match;
    }).finally(() => {
      readPeople.mockRestore();
      writePeople.mockRestore();
    });
    expect(w?.ended).toBe('watched'); expect(w?.watched).toBe(true);
    await kickOff('2026-10-11');
    const s = (await finishPaused({ how: 'skipped' }))!;
    expect(s.ended).toBe('skipped'); expect(s.watched).toBe(true);
    await kickOff('2026-10-12');
    const a = (await finishPaused({ how: 'assistant' }))!;
    expect(a.ended).toBe('assistant'); expect(a.watched).toBe(false);
  });
  it('a match the assistant finishes (a later fixture needs it, or the helper) is assistant', async () => {
    await kickOff('2026-10-10');
    await playDueDone(atOn('2026-10-13', 12 * 60)); // every night's match waits; the assistant finishes them
    const ms = await db.fbMatches.toArray();
    expect(ms.length).toBeGreaterThan(0);
    expect(ms.every((m) => m.ended === 'assistant')).toBe(true);
  });
  it('endedOf reads old rows', () => {
    expect(endedOf({ auto: true, watched: true } as StoredMatch)).toBe('assistant');
    expect(endedOf({ auto: false, watched: true } as StoredMatch)).toBe('watched');
    expect(endedOf({ auto: false, watched: false } as StoredMatch)).toBe('assistant');
    expect(endedOf({ auto: true, watched: true, ended: 'skipped' } as StoredMatch)).toBe('skipped');
  });
  it('the migration writes ended once and leaves rows that have it', async () => {
    await kickOff('2026-10-10');
    await finishPaused({ how: 'watched' });
    const [m] = await db.fbMatches.toArray();
    await db.fbMatches.bulkPut([
      { ...m, id: 'old1', auto: true, watched: true, ended: undefined },
      { ...m, id: 'old2', auto: false, watched: true, ended: undefined },
      { ...m, id: 'kept', auto: true, watched: true, ended: 'skipped' },
    ]);
    const s = (await db.fbSave.get('save'))!;
    await db.fbSave.put({ ...s, endedMigrated: undefined });
    await migrateSave();
    const by = async (id: string) => (await db.fbMatches.get(id))!.ended;
    expect(await by('old1')).toBe('assistant');
    expect(await by('old2')).toBe('watched');
    expect(await by('kept')).toBe('skipped');
    expect((await db.fbSave.get('save'))!.endedMigrated).toBe(true);
    await db.fbMatches.update('old1', { ended: 'skipped' });
    await migrateSave();
    expect(await by('old1')).toBe('skipped');
  });
});
