import { describe, expect, it } from 'vitest';
import { axisInputFor, previousSetupMs, setupMsOf, type Health } from '../../src/football/store/gather';
import type { SetEntry, TrainingSession } from '../../src/domain/types';

const ms = (y: number, mo: number, d: number, h = 12) => new Date(y, mo - 1, d, h, 0, 0, 0).getTime();
const session = (id: string, date: string, endedAt: number): TrainingSession =>
  ({ id, date, session: 'A', planName: 'p', startedAt: endedAt - 3600_000, endedAt, status: 'done', short: false, exercises: [] }) as TrainingSession;
const set = (id: string, sessionId: string, date: string, mark?: '!!'): SetEntry =>
  ({ id, sessionId, date, session: 'A', exerciseId: 'e', exercise: 'Squat', setNo: 1, side: 'both', loadKg: 20, reps: 10, at: 0, ...(mark ? { mark } : {}) }) as SetEntry;
const health = (sessions: TrainingSession[], sets: SetEntry[]): Health =>
  ({ settings: { targets: [], checklist: [] }, days: new Map(), sessions, kcal: new Map(), measures: [], sets, meals: new Map(), walks: [], routes: [] }) as unknown as Health;

describe('records since the last match was set up', () => {
  // A record in a session dated 3 March, logged late on 5 March.
  const h = health([session('s1', '2030-03-03', ms(2030, 3, 5, 20))], [set('a', 's1', '2030-03-03', '!!')]);
  it('counts for the first match set up after the log, not for one set up before it', () => {
    const before = axisInputFor(h, '2030-03-04', { rule: 2, sinceMs: ms(2030, 3, 4, 4), untilMs: ms(2030, 3, 5, 4) });
    expect(before.recordsSinceLastMatch).toBe(0);
    const after = axisInputFor(h, '2030-03-05', { rule: 2, sinceMs: ms(2030, 3, 5, 4), untilMs: ms(2030, 3, 6, 4) });
    expect(after.recordsSinceLastMatch).toBe(1);
  });
  it('is gone for the match after that one', () => {
    const next = axisInputFor(h, '2030-03-06', { rule: 2, sinceMs: ms(2030, 3, 6, 4), untilMs: ms(2030, 3, 7, 4) });
    expect(next.recordsSinceLastMatch).toBe(0);
  });
  it('skips sets without a record mark', () => {
    const plain = health([session('s1', '2030-03-03', ms(2030, 3, 5, 20))], [set('a', 's1', '2030-03-03')]);
    expect(axisInputFor(plain, '2030-03-05', { rule: 2, sinceMs: 0, untilMs: ms(2030, 3, 6, 4) }).recordsSinceLastMatch).toBe(0);
  });
  it('rule 1 counts none', () => {
    expect(axisInputFor(h, '2030-03-05').recordsSinceLastMatch).toBe(0);
    expect(axisInputFor(h, '2030-03-05').powerRule).toBe(1);
  });
});

describe('a late import', () => {
  // Dated 3 March, imported on 5 March after the 4 March match was set up.
  const late = { ...session('s1', '2030-03-03', ms(2030, 3, 3, 19)), importedAt: ms(2030, 3, 5, 9) };
  const h = health([late], [set('a', 's1', '2030-03-03', '!!')]);
  it('counts for the first match set up after the import, not for the one before', () => {
    expect(axisInputFor(h, '2030-03-04', { rule: 2, sinceMs: ms(2030, 3, 3, 4), untilMs: ms(2030, 3, 4, 4) }).recordsSinceLastMatch).toBe(0);
    expect(axisInputFor(h, '2030-03-05', { rule: 2, sinceMs: ms(2030, 3, 4, 4), untilMs: ms(2030, 3, 6, 4) }).recordsSinceLastMatch).toBe(1);
    expect(axisInputFor(h, '2030-03-06', { rule: 2, sinceMs: ms(2030, 3, 6, 4), untilMs: ms(2030, 3, 7, 4) }).recordsSinceLastMatch).toBe(0);
  });
});

describe('the previous Brabo match', () => {
  it('uses setupAt, or 04:00 the morning after the match date for an old stored row', () => {
    expect(setupMsOf({ date: '2030-03-04', setupAt: 123 })).toBe(123);
    expect(setupMsOf({ date: '2030-03-04' })).toBe(ms(2030, 3, 5, 4));
  });
  it('takes the latest one set up before now', () => {
    const list = [{ date: '2030-03-01' }, { date: '2030-03-03', setupAt: ms(2030, 3, 4, 4) }, { date: '2030-03-05' }];
    expect(previousSetupMs(list, ms(2030, 3, 5, 3))).toBe(ms(2030, 3, 4, 4));
    expect(previousSetupMs([], 5)).toBe(0);
  });
});

describe('weekly working sets', () => {
  const day = (n: number) => `2030-03-${String(n).padStart(2, '0')}`; // 2030-03-04 is a Monday
  const sessions: TrainingSession[] = [];
  const sets: SetEntry[] = [];
  const week = (monday: number, n: number) => {
    sessions.push(session(`w${monday}`, day(monday), ms(2030, 3, monday, 18)));
    for (let i = 0; i < n; i++) sets.push(set(`w${monday}-${i}`, `w${monday}`, day(monday)));
  };
  it('has no average with under 2 weeks of history', () => {
    week(4, 10);
    expect(axisInputFor(health(sessions, sets), day(12), { rule: 2 }).weekSetsAvg).toBeUndefined();
  });
  it('averages the previous full weeks and counts this week so far', () => {
    week(11, 20); // second week: 20 sets (first week is the 10 above)
    week(18, 5);
    const h = health(sessions, sets);
    const i = axisInputFor(h, day(19), { rule: 2 });
    expect(i.weekSetsSoFar).toBe(5);
    expect(i.weekSetsAvg).toBe(15);
  });
});

describe('what rule 2 counts (Minor 2)', () => {
  const day = (n: number) => `2030-03-${String(n).padStart(2, '0')}`;
  it('ignores skipped sets and sets of a session that is not finished', () => {
    const done = session('d', day(4), ms(2030, 3, 4, 18));
    const open = { ...session('o', day(5), ms(2030, 3, 5, 18)), status: 'active' } as TrainingSession;
    const skipped = { ...set('s1', 'd', day(4), '!!'), skipped: true } as SetEntry;
    const h = health([done, open], [skipped, set('s2', 'd', day(4)), set('s3', 'o', day(5), '!!'), set('s4', 'o', day(5))]);
    const i = axisInputFor(h, day(6), { rule: 2, sinceMs: 0, untilMs: ms(2030, 3, 7, 4) });
    expect(i.recordsSinceLastMatch).toBe(0);
    expect(i.weekSetsSoFar).toBe(1);
  });
});
