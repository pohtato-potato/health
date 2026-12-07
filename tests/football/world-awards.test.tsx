import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { userOf } from '../../src/football/store/tree';
import { monthAwards, monthRows, seasonAwards, writeAwards, type AwardRow } from '../../src/football/world/awards';
import { WdAwardsView } from '../../src/screens/football/world/WdAwards';
import { worldWithPeople } from './fixture3a';

const row = (id: string, o: Partial<AwardRow> = {}): AwardRow => ({ id, habit: false, tier: 3, games: 20, marks: 120, goals: 5, ...o });
const date = '2026-12-06';

describe('awards', () => {
  it('a habit player with the most goals wins the Golden Boot over real players', () => {
    const awards = seasonAwards([row('real-a', { goals: 14 }), row('walk', { habit: true, goals: 22, tier: 5 }), row('real-b', { goals: 9, tier: 1 })]);
    const boot = awards.find((a) => a.award === 'boot')!;
    expect(boot.ranked[0]).toMatchObject({ id: 'walk', habit: true, value: 22 });
    expect(boot.ranked.map((r) => r.id)).toEqual(['walk', 'real-a', 'real-b']);
  });

  it('fewer than 6 games cannot win player of the season, and each division has its own', () => {
    const awards = seasonAwards([
      row('few', { games: 5, marks: 49 }), row('steady', { games: 20, marks: 120 }), row('other', { tier: 4, games: 8, marks: 50 }),
    ]);
    const players = awards.filter((a) => a.award === 'player');
    expect(players.map((a) => a.tier)).toEqual([3, 4]);
    expect(players[0].ranked.map((r) => r.id)).toEqual(['steady']);
  });

  it('young player is 21 and under; mean mark times games is the sum of marks', () => {
    const awards = seasonAwards([row('old', { age: 22, marks: 200 }), row('kid', { age: 18, marks: 110 }), row('lad', { age: 21, marks: 130 })]);
    expect(awards.find((a) => a.award === 'young')!.ranked.map((r) => r.id)).toEqual(['lad', 'kid']);
  });

  it('a manager award never goes to a habit', () => {
    const awards = seasonAwards([], [{ id: 'm:a', value: 3 }, { id: 'habit-manager', habit: true, value: 99 }, { id: 'm:b', value: 1 }]);
    expect(awards.find((a) => a.award === 'manager')!.ranked.map((r) => r.id)).toEqual(['m:a', 'm:b']);
  });

  it('a month needs 2 games and reads only that month', () => {
    const season = [row('a', { games: 10, marks: 60, goals: 3 }), row('b', { games: 3, marks: 20, goals: 1 })];
    const month = monthRows(season, { a: [8, 48, 2], b: [3, 20, 1] });
    expect(month.map((r) => [r.id, r.games, r.marks, r.goals])).toEqual([['a', 2, 12, 1]]);
    expect(monthAwards(month).find((a) => a.award === 'player')!.ranked[0].id).toBe('a');
    expect(monthAwards([row('c', { games: 1 })]).some((a) => a.award === 'player')).toBe(false);
  });

  it('a habit top 3 writes the story and the card once', async () => {
    const w = await worldWithPeople(date);
    w.roster.set('walk', { id: 'walk', name: 'Morning Walk' } as never);
    const awards = seasonAwards([row('walk', { habit: true, goals: 22 }), row('real-a', { goals: 14 }), row('real-b', { goals: 9 })]);
    writeAwards(w, date, awards, 'season');
    writeAwards(w, date, awards, 'season');
    const stories = w.stories.filter((s) => s.kind === 'award');
    expect(stories.length).toBe(2); // the Golden Boot and a player of the season place
    expect(stories.every((s) => s.weight === 90 && s.facts.kind === 'award' && s.facts.habit)).toBe(true);
    const cards = userOf(w.save).opened.filter((o) => o.id.includes(':card:award:'));
    expect(cards.length).toBe(2);
    expect(w.save.worldAwards).toHaveLength(1);
    expect(w.save.worldAwards![0].awards[0].ranked.some((r) => r.name === 'Morning Walk')).toBe(true);
  });

  it('the awards page lists the top three and marks habits', () => {
    const out = html(<WdAwardsView issues={[{ date, season: 2, period: 'season', awards: [
      { award: 'boot', ranked: [{ id: 'walk', name: 'Morning Walk', habit: true, value: 22 }, { id: 'a', name: 'Ansel Cray', habit: false, value: 14 }] },
    ] }]} extras={{ clubOf: { a: 'ars' } }} />);
    expect(out).toContain('Golden Boot');
    const text = out.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    expect(text).toContain('Morning Walk');
    expect(text).toContain('22 goals');
    expect(text).toContain('Second · 14 goals');
    expect(out).toContain('href="#/football/player?id=walk"'); // a habit winner links to his habit page
    expect(out).toContain('href="#/football/world/person?id=a"');
    expect(html(<WdAwardsView issues={[]} />)).toContain('The first awards are given on the 1st');
  });
});
