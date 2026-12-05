import type { DayKey } from '../../domain/dates';
import type { World } from '../store/play';
import { hideUnwatched } from './spoilers';
import type { Story, StoryFacts } from './types';

export const STORIES_PER_DAY = 40;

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
  if (count > STORIES_PER_DAY) w.stories.splice(lowest, 1);
}

export function visibleStories(stories: Story[], watched: (matchId: string) => boolean): Story[] {
  return hideUnwatched(stories, (s) => s.spoils, watched);
}
