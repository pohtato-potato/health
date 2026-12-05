import type { DayKey } from '../../domain/dates';
import type { World } from '../store/play';
import type { Story, StoryFacts, WorldMatch } from './types';

export function story(
  date: DayKey,
  facts: StoryFacts,
  { weight, subjects, spoils = null }: { weight: number; subjects: Story['subjects']; spoils?: string | null },
): Story {
  // Fact values are scalars or an ordered score tuple. Only field order needs normalizing.
  const key = JSON.stringify(facts, Object.keys(facts).sort());
  return { id: `${date}:${facts.kind}:${key}`, date, kind: facts.kind, facts, weight, subjects, spoils };
}

export function pushStory(w: Pick<World, 'stories'>, s: Story): void {
  const existing = w.stories.findIndex((other) => other.id === s.id);
  if (existing === -1) w.stories.push(s);
  else w.stories[existing] = s;

  let count = 0;
  let lowest = -1;
  for (const [index, other] of w.stories.entries()) {
    if (other.date !== s.date) continue;
    count++;
    if (lowest === -1 || other.weight <= w.stories[lowest].weight) lowest = index;
  }
  if (count > 40) w.stories.splice(lowest, 1);
}

type StoryMatch = Pick<WorldMatch, 'id' | 'home' | 'away' | 'score'> & { spoils?: string };

export function recordResultStory(w: Pick<World, 'stories'>, date: DayKey, m: StoryMatch, homeRating: number, awayRating: number): void {
  const margin = m.score[0] - m.score[1];
  const gap = homeRating - awayRating;
  const upset = (margin > 0 && gap <= -8) || (margin < 0 && gap >= 8);
  if (Math.abs(margin) < 4 && !upset) return;
  pushStory(w, story(date, { kind: 'result', matchId: m.id, home: m.home, away: m.away, score: m.score, upset }, {
    weight: 8 + Math.min(4, Math.abs(margin)) + (upset ? 2 : 0) + (m.spoils === m.id ? 3 : 0),
    subjects: { clubs: [m.home, m.away], people: [], habits: [] }, spoils: m.spoils,
  }));
}

export function recordGoalStory(w: Pick<World, 'stories'>, date: DayKey, m: StoryMatch,
  scorer: { id: string; clubId: string; careerGoals: number; habitId?: string }, count: number): void {
  if (!count) return;
  const milestone = [100, 50].find((n) => scorer.careerGoals >= n && scorer.careerGoals - count < n);
  if (count < 3 && !milestone) return;
  const { id: personId, clubId, habitId } = scorer;
  pushStory(w, story(date, { kind: 'goals', personId, clubId, matchId: m.id, count, ...(milestone ? { milestone } : {}) }, {
    weight: (milestone ? 13 : 11) + (m.spoils === m.id ? 3 : 0),
    subjects: { clubs: [clubId], people: [personId], habits: habitId ? [habitId] : [] }, spoils: m.spoils,
  }));
}

export function visibleStories(stories: Story[], watched: (matchId: string) => boolean): Story[] {
  return stories.filter((s) => s.spoils === null || watched(s.spoils));
}
