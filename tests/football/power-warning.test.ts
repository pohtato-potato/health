import { describe, expect, it } from 'vitest';
import { powerWarning } from '../../src/football/powerWarning';
import type { TrainingSession } from '../../src/domain/types';

const sess = { id: 's', date: '2030-03-04', session: 'A', planName: 'p', startedAt: 0, status: 'done', short: false, exercises: [] } as TrainingSession;
const at = (h: number, m: number) => new Date(2030, 2, 4, h, m, 0, 0);
const LINE = 'Power has nothing logged today.';

describe('powerWarning', () => {
  it('stays quiet at 21:59', () => expect(powerWarning(at(21, 59), [], 2, 4)).toBeUndefined());
  it('shows the line at 22:00 with nothing logged and the week unmet', () => expect(powerWarning(at(22, 0), [], 2, 4)).toBe(LINE));
  it('stays quiet once the week is met', () => expect(powerWarning(at(22, 0), [], 4, 4)).toBeUndefined());
  it('stays quiet when a session is logged today', () => expect(powerWarning(at(23, 30), [sess], 2, 4)).toBeUndefined());
  it('still shows it just before the day turns over', () => expect(powerWarning(at(23, 59), [], 0, 4)).toBe(LINE));
});
