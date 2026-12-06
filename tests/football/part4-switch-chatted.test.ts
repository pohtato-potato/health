// Part 4 switch-on: Brabo matches from before the last night count as already told, so the chat opens on the latest result.
import { expect, it, vi } from 'vitest';

vi.mock('../../src/football/store/story4', () => ({ reviewLeaders: () => {} }));
vi.mock('../../src/football/store/switch3a', () => ({ on3a: () => true }));

it('marks older Brabo matches as chatted when the dressing room opens', async () => {
  const { switchTo4 } = await import('../../src/football/store/switch4');
  const { OWN } = await import('../../src/football/store/season');
  const m = (id: string, date: string, home: string, away: string) => ({ id, date, home, away });
  const w = {
    save: {} as Record<string, unknown>,
    news: [] as unknown[],
    past: [m('a', '2026-11-30', 'new', OWN)],
    matches: [m('b', '2026-12-04', OWN, 'new'), m('c', '2026-12-03', 'juv', 'rom')],
  };
  switchTo4(w as never, '2026-12-05');
  expect((w.save.part4 as { chatted: string[] }).chatted).toEqual(['a']);
});
