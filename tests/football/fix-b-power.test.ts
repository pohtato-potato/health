// Fix wave B: Power rule 2 windows (I1) and Hevy records (I2), and what counts (Minor 2).
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { patchDay, setTargets } from '../../src/db/actions';
import { HealthDB, db, setDatabase } from '../../src/db/db';
import { addDays } from '../../src/domain/dates';
import { setupMsOf, type PowerOpts } from '../../src/football/store/gather';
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
