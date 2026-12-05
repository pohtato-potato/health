import { describe, expect, it, vi } from 'vitest';
import type { World } from '../../src/football/store/play';
import { pushStory, story, visibleStories } from '../../src/football/world/stories';
import type { Story } from '../../src/football/world/types';

const date = '2026-12-06';
const subjects = { clubs: ['home', 'away'], people: [], habits: [] };
const result = (matchId: string, weight = 50, spoils?: string | null, day = date) =>
  story(day, { kind: 'result', matchId, home: 'home', away: 'away', score: [3, 0], upset: false },
    { weight, subjects, spoils });

describe('world stories', () => {
  it('uses stable ids for equal facts even when the field order and metadata differ', () => {
    const original = result('match-1');
    const same = story(date, {
      upset: false, score: [3, 0], away: 'away', home: 'home', matchId: 'match-1', kind: 'result',
    }, { weight: 80, subjects, spoils: 'match-1' });
    expect(original.id.startsWith(`${date}:result:`)).toBe(true);
    expect(same.id).toBe(original.id);
    expect(result('match-2').id).not.toBe(original.id);
    expect(original).toMatchObject({ date, kind: 'result', subjects, weight: 50, spoils: null });
  });

  it('keeps the 40 highest-weight stories per day', () => {
    const w = { stories: [] as Story[] } as World;
    const yesterday = result('yesterday', 0, null, '2026-12-05');
    pushStory(w, yesterday);
    const daily = Array.from({ length: 41 }, (_, i) => result(`match-${i}`, i + 1));
    daily.forEach((s) => pushStory(w, s));
    expect(w.stories).toEqual([yesterday, ...daily.slice(1)]);
    pushStory(w, result('low-weight', 0));
    expect(w.stories).toEqual([yesterday, ...daily.slice(1)]);
  });

  it('hides only unwatched spoilers and always shows stories with null spoils', () => {
    const ordinary = result('world-match', 50, null);
    const unwatched = result('unwatched', 50, 'unwatched');
    const seen = result('watched', 50, 'watched');
    const watched = vi.fn((id: string) => id === 'watched');
    expect(visibleStories([ordinary, unwatched, seen], watched)).toEqual([ordinary, seen]);
    expect(watched.mock.calls).toEqual([['unwatched'], ['watched']]);
  });
});
