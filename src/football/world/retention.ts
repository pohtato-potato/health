import { db } from '../../db/db';
import { tablesFor } from '../store/league';
import type { FbSeason } from '../store/tables';

/** Archive completed seasons and drop the detailed rows in the same transaction. */
export async function prune({ season }: { season: number }): Promise<void> {
  const oldest = season - 1;
  await db.transaction('rw', [db.fbSeasons, db.fbWorldMatches, db.fbStories, db.fbMatches], async () => {
    const previous = await db.fbSeasons.get(oldest);
    if (!previous) return;
    const older = await db.fbSeasons.where('id').below(oldest).toArray();
    for (const row of older) {
      if (row.summary) continue;
      const goals = new Map<string, number>();
      const score = (personId: string) => goals.set(personId, (goals.get(personId) ?? 0) + 1);
      const world = await db.fbWorldMatches.where('season').equals(row.id).toArray();
      for (const match of world) for (const goal of match.scorers) {
        if (!goal.own) score(goal.personId);
      }
      const brabo = await db.fbMatches.where('season').equals(row.id).toArray();
      for (const match of brabo) for (const credit of match.credits ?? []) {
        if (credit.kind === 'opp-goal') score(credit.player);
        if (credit.kind === 'goal') {
          const real = credit.player.match(/^(?:youth:)?real:(.+)$/)?.[1];
          if (real) score(real);
        }
      }
      const summary: NonNullable<FbSeason['summary']> = {
        tables: row.final?.tables ?? tablesFor(row),
        topScorers: [...goals].map(([personId, goals]) => ({ personId, goals }))
          .sort((a, b) => b.goals - a.goals || a.personId.localeCompare(b.personId)).slice(0, 10),
      };
      await db.fbSeasons.update(row.id, { summary });
    }
    await db.fbWorldMatches.where('season').below(oldest).delete();
    await db.fbStories.where('date').below(previous.start).delete();
  });
}

