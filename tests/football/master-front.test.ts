import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { emptyMaster } from '../../src/football/master/state';
import { foldNight } from '../../src/football/store/play';
import { worldWithPeople } from './fixture3a';

const DAY = '2026-12-06';

describe('the front page and the storymaster', () => {
  it("the pack's front entry leads the front page on its day", async () => {
    const w = await worldWithPeople(DAY);
    w.save.master = { ...emptyMaster(), chapter: 1, front: [
      { on: DAY, headline: 'Antwerp in uproar', text: 'The board meets tonight.', clubs: ['ars'] },
      { on: '2026-12-09', headline: 'Later news', text: 'Not yet.', clubs: [] },
    ] };
    foldNight(w, DAY, true);
    const front = w.save.worldDesk!.front;
    const first = w.stories.find((s) => s.id === front.ids[0])!;
    expect(first.facts).toMatchObject({ kind: 'master', headline: 'Antwerp in uproar', lead: true });
    expect(front.lines?.[first.id]).toBe('Antwerp in uproar');
    expect(w.stories.some((s) => s.kind === 'master' && s.facts.kind === 'master' && s.facts.headline === 'Later news')).toBe(false);
  });
  it('without a master lead the front page is built as before', async () => {
    const a = await worldWithPeople(DAY);
    foldNight(a, DAY, true);
    const b = await worldWithPeople(DAY);
    b.save.master = { ...emptyMaster(), chapter: 1 };
    foldNight(b, DAY, true);
    expect(b.save.worldDesk!.front).toEqual(a.save.worldDesk!.front);
    expect(a.stories.some((s) => s.kind === 'master')).toBe(false);
  });
});
