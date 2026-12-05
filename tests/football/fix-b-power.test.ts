// Fix wave B: Power rule 2 windows (I1) and Hevy records (I2), and what counts (Minor 2).
import './helpers/legacyWorld1';
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { patchDay, setTargets } from '../../src/db/actions';
import { HealthDB, db, setDatabase } from '../../src/db/db';
import { addDays } from '../../src/domain/dates';
import { saveHevyWorkout } from '../../src/domain/hevy/save';
import { powerFromTraining2 } from '../../src/football/axes';
import { axisInputFor, loadHealth, setupMsOf, type PowerOpts } from '../../src/football/store/gather';
import { finishPaused, playDue } from '../../src/football/store/play';
import { foundClub } from '../../src/football/store/save';
import { waitingOf } from '../../src/football/store/waiting';

const seen: { date: string; power?: PowerOpts }[] = [];
vi.mock('../../src/football/store/gather', async (orig) => {
  const m = await orig<typeof import('../../src/football/store/gather')>();
  return { ...m, powerRuleFor: () => 2 as const, nightFor: (h: never, date: string, power?: PowerOpts) => { seen.push({ date, power }); return m.nightFor(h, date, power); } };
});

const T = { kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 8000, waterMl: 0, sleepMin: 450, sessionsPerWeek: 3 };
const at = (date: string, h: number) => { const [y, mo, d] = date.split('-').map(Number); return new Date(y, mo - 1, d, h, 0, 0, 0); };
let n = 0;
beforeEach(async () => {
  seen.length = 0;
  setDatabase(new HealthDB(`fb-fixb-power-${++n}`));
  await db.open();
  await setTargets(T, '2026-01-01');
  for (let i = 0; i < 40; i++) await patchDay(addDays('2026-10-01', i), { steps: 9000 + i * 100, sleep: { asleep: 1380, woke: 420 } });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(at('2026-10-10', 12));
  await foundClub('2026-10-10', { shirt: 'H1', crest: 'a' });
});
afterEach(() => vi.useRealTimers());

describe('I1: a stored match keeps the time it was set up', () => {
  it('the next match counts records only from when the previous one (stored by now) was set up', async () => {
    vi.setSystemTime(at('2026-10-11', 7));
    await playDue();
    const [first] = waitingOf((await db.fbSave.get('save'))!);
    expect(first.setupAt).toBe(at('2026-10-11', 7).getTime());
    await finishPaused({ how: 'watched', id: first.id });
    const stored = (await db.fbMatches.get(first.id))!;
    expect(stored.setupAt).toBe(first.setupAt);
    seen.length = 0;
    vi.setSystemTime(at('2026-10-12', 7));
    await playDue();
    const call = seen.find((x) => x.date === '2026-10-11')!;
    expect(call.power!.sinceMs).toBe(at('2026-10-11', 7).getTime());
  });
  it('a row from before setupAt was kept falls back to the morning after its date at 04:00', () => {
    expect(setupMsOf({ date: '2030-03-04' })).toBe(at('2030-03-05', 4).getTime());
  });
});

const hevy = (date: string, kg: number, reps: number) => saveHevyWorkout({
  date, startTime: '18:00', minutes: 60, session: 'G', planName: 'Gym', cardio: [],
  exercises: [{ exerciseId: 'bench-test', name: 'Bench', load: 'barbell', sets: [{ setNo: 1, loadKg: kg, reps }, { setNo: 2, loadKg: kg, reps: reps - 1 }] }],
});

describe('I2: a Hevy record carries a record mark and lifts Power', () => {
  it('the first import is the baseline; a later one that beats it is !!, and Brabo reads one record', async () => {
    await hevy('2026-10-02', 40, 8);
    expect((await db.sets.toArray()).every((x) => !x.mark)).toBe(true);
    const s2 = await hevy('2026-10-05', 40, 10);
    const marks = (await db.sets.where('sessionId').equals(s2.id).sortBy('setNo')).map((x) => x.mark);
    expect(marks[0]).toBe('!!');
    const h = await loadHealth();
    const on = axisInputFor(h, '2026-10-06', { rule: 2, sinceMs: 0, untilMs: Infinity });
    expect(on.recordsSinceLastMatch).toBe(1);
    const off = axisInputFor(h, '2026-10-06', { rule: 2, sinceMs: Date.now() + 1000, untilMs: Infinity });
    expect(off.recordsSinceLastMatch).toBe(0);
    const power = (i: typeof on) => powerFromTraining2({ today: i.sessionsToday, weekDoneBefore: i.weekDoneBefore, perWeek: i.targets.sessionsPerWeek, records: i.recordsSinceLastMatch, weekSets: i.weekSetsSoFar, avgSets: i.weekSetsAvg });
    expect(power(on) - power(off)).toBe(1);
  });
});

describe('Minor 3: a refresh keeps the 4 am captains and starters', () => {
  it('the prep stores them, and a late session does not change the refreshed input', async () => {
    const { waitingInput } = await import('../../src/football/store/play');
    vi.setSystemTime(at('2026-10-11', 7));
    await playDue();
    const [p] = waitingOf((await db.fbSave.get('save'))!);
    expect(p.prep.captains).toBeDefined();
    const before = await waitingInput(p.id);
    await db.sessions.put({ id: 'late', date: '2026-10-10', session: 'A', planName: 'x', startedAt: 1, endedAt: 2, status: 'done', short: false, exercises: ['e1', 'e2'] } as never);
    expect(await waitingInput(p.id)).toEqual(before);
  });
});
