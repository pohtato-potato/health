// Football revamp part 1, task 6: matches wait in a list on the save until they are watched or skipped.
import './helpers/legacyWorld1';
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { patchDay, setTargets } from '../../src/db/actions';
import { HealthDB, db, setDatabase } from '../../src/db/db';
import { addDays, atOn } from '../../src/domain/dates';
import { finishPaused, playDue, recordLive } from '../../src/football/store/play';
import { foundClub } from '../../src/football/store/save';
import type { PausedMatch } from '../../src/football/store/tables';
import { headOf, waitingOf, withAdded, without } from '../../src/football/store/waiting';
const pausedMatch = async () => headOf(await db.fbSave.get('save'));

const T = { kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 8000, waterMl: 0, sleepMin: 450, sessionsPerWeek: 3 };
let n = 0;
beforeEach(async () => {
  setDatabase(new HealthDB(`fb-waiting-${++n}`));
  await db.open();
  await setTargets(T, '2026-01-01');
  for (let i = 0; i < 20; i++) await patchDay(addDays('2026-10-01', i), { steps: 9000 + i * 100, sleep: { asleep: 1380, woke: 420 } });
  await foundClub('2026-10-10', { shirt: 'H1', crest: 'a' });
});
const noon = (d: string) => atOn(d, 12 * 60);
const fake = (date: string, slot?: number): PausedMatch => ({ id: `${date}:1${slot ? `#${slot}` : ''}`, date, prep: { slot } } as unknown as PausedMatch);

describe('the waiting list', () => {
  it('a save with a legacy `paused` reads as a one-match list with calls, half-time and halfSeen intact, and loses `paused` on the next save', async () => {
    await playDue(noon('2026-10-11'));
    const save = (await db.fbSave.get('save'))!;
    const p = { ...(headOf(save)!), picks: [{ chance: 0, option: 2 }] as unknown as PausedMatch['picks'], half2: 'press' as const, halfSeen: true };
    const { waiting: _w, ...rest } = save;
    await db.fbSave.put({ ...rest, paused: p } as never);
    expect(waitingOf((await db.fbSave.get('save'))!)).toEqual([p]);
    expect(await pausedMatch()).toEqual(p);
    await recordLive({});
    const after = (await db.fbSave.get('save'))! as unknown as Record<string, unknown>;
    expect('paused' in after && after.paused !== undefined).toBe(false);
    expect(after.waiting).toEqual([p]);
  });
  it('keeps the list oldest first', () => {
    let l: PausedMatch[] = [];
    for (const d of ['2030-03-03', '2030-03-01', '2030-03-02']) l = withAdded(l, fake(d));
    expect(l.map((p) => p.date)).toEqual(['2030-03-01', '2030-03-02', '2030-03-03']);
    expect(withAdded(l, fake('2030-03-02', 1)).map((p) => p.id)).toEqual(['2030-03-01:1', '2030-03-02:1', '2030-03-02:1#1', '2030-03-03:1']);
    expect(without(l, '2030-03-02:1').map((p) => p.date)).toEqual(['2030-03-01', '2030-03-03']);
  });
  it('the next night no longer finishes a waiting match; matches pile up', async () => {
    await playDue(noon('2026-10-11'));
    await playDue(noon('2026-10-12'));
    await playDue(noon('2026-10-13'));
    const save = (await db.fbSave.get('save'))!;
    expect(waitingOf(save).map((p) => p.date)).toEqual(['2026-10-10', '2026-10-11', '2026-10-12']);
    expect(await db.fbMatches.count()).toBe(0);
  });
  it('recordLive with no id writes to the head, even after a newer match is added', async () => {
    await playDue(noon('2026-10-11'));
    await playDue(noon('2026-10-12'));
    await recordLive({ halfSeen: true });
    const l = waitingOf((await db.fbSave.get('save'))!);
    expect(l[0].halfSeen).toBe(true);
    expect(l[1].halfSeen).toBeUndefined();
    await recordLive({ halfSeen: true }, l[1].id);
    expect(waitingOf((await db.fbSave.get('save'))!)[1].halfSeen).toBe(true);
  });
  it('finishes the match asked for, and a second finish of the same id returns the stored match and writes nothing', async () => {
    await playDue(noon('2026-10-11'));
    await playDue(noon('2026-10-12'));
    const [a, b] = waitingOf((await db.fbSave.get('save'))!);
    const m = await finishPaused({ how: 'skipped', id: b.id });
    expect(m?.id).toBe(b.id);
    expect(waitingOf((await db.fbSave.get('save'))!).map((p) => p.id)).toEqual([a.id]);
    const before = JSON.stringify(await db.fbMatches.toArray());
    const again = await finishPaused({ how: 'watched', id: b.id });
    expect(again).toEqual(m);
    expect(JSON.stringify(await db.fbMatches.toArray())).toBe(before);
    expect((await db.fbMatches.get(b.id))?.ended).toBe('skipped');
    expect((await finishPaused({ how: 'skipped' }))?.id).toBe(a.id);
    expect(await pausedMatch()).toBeUndefined();
  });
});
