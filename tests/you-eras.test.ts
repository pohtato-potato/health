import { describe, expect, it } from 'vitest';
import { eras } from '../src/domain/youStats';
import type { Settings } from '../src/domain/types';

const targets = [{ from: '2026-10-10', targets: {}, name: 'Maintenance' }] as unknown as Settings['targets'];
const show = (s: Pick<Settings, 'targets' | 'myEras'>) => eras(s, '2026-10-01', '2026-11-30').map((e) => `${e.from} ${e.to} ${e.name}`);

describe('eras', () => {
  it('reads the same as before when you have started none', () => {
    expect(show({ targets })).toEqual(['2026-10-01 2026-10-09 The beginning', '2026-10-10 2026-11-30 Maintenance']);
    expect(show({ targets, myEras: [] })).toEqual(show({ targets }));
  });
  it('cuts in an era you started, and goes back to the targets after it ends', () => {
    expect(show({ targets, myEras: [{ id: 'a', name: 'Exams', from: '2026-11-01', to: '2026-11-10' }] })).toEqual([
      '2026-10-01 2026-10-09 The beginning', '2026-10-10 2026-10-31 Maintenance', '2026-11-01 2026-11-10 Exams', '2026-11-11 2026-11-30 Maintenance',
    ]);
  });
  it('keeps an open era running and leaves a future one for later', () => {
    expect(show({ targets, myEras: [{ id: 'a', name: 'Now', from: '2026-11-20' }, { id: 'b', name: 'Later', from: '2026-12-20' }] }).at(-1)).toBe('2026-11-20 2026-11-30 Now');
  });
});
