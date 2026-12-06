import { db } from '../../db/db';
import { tablesFor } from '../store/league';
import type { FbNews, FbSeason } from '../store/tables';

export const NEWS_TOP = 10;
/** What a headline weighs when its season is folded: the world's own news first, the day's chatter last. */
const NEWS_WEIGHT: Record<FbNews['kind'], number> = { world: 5, club: 4, roundup: 3, press: 2, studio: 1, back: 1 };

type NewsSummary = NonNullable<NonNullable<FbSeason['summary']>['news']>;

/** Counts by kind and the heaviest headlines, merged into what the season already holds. */
export function foldNews(rows: FbNews[], prior?: NewsSummary): NewsSummary {
  const counts: Record<string, number> = { ...prior?.counts };
  for (const r of rows) counts[r.kind] = (counts[r.kind] ?? 0) + 1;
  const heavy = [...rows].sort((a, b) => NEWS_WEIGHT[b.kind] - NEWS_WEIGHT[a.kind] || b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  return { counts, top: [...heavy.map((r) => r.text), ...(prior?.top ?? [])].slice(0, NEWS_TOP) };
}

/** Archive completed seasons and drop the detailed rows in the same transaction. */
export async function prune({ season }: { season: number }): Promise<void> {
  const oldest = season - 1;
  await db.transaction('rw', [db.fbSeasons, db.fbWorldMatches, db.fbStories, db.fbMatches, db.fbNews, db.fbSave], async () => {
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
    // News older than the previous season folds into the season it belongs to, then goes.
    // A match's own lines (studio, press, the papers) go with the match, which stays in the history book.
    const old = await db.fbNews.where('date').below(previous.start).toArray();
    const kept = new Set((await db.fbMatches.bulkGet([...new Set(old.flatMap((n) => n.matchId ? [n.matchId] : []))]))
      .flatMap((m) => m ? [m.id] : []));
    const stale = old.filter((n) => !n.matchId || !kept.has(n.matchId));
    if (stale.length) {
      const seasons = (await db.fbSeasons.orderBy('id').toArray()).filter((row) => row.id < oldest);
      for (const row of seasons) {
        const next = seasons[seasons.indexOf(row) + 1]?.start ?? previous.start;
        const mine = stale.filter((n) => n.date < next && (n.date >= row.start || row === seasons[0]));
        if (!mine.length) continue;
        const summary = row.summary ?? { tables: row.final?.tables ?? tablesFor(row), topScorers: [] };
        await db.fbSeasons.update(row.id, { summary: { ...summary, news: foldNews(mine, summary.news) } });
      }
      await db.fbNews.bulkDelete(stale.map((n) => n.id));
    }
    // The desk keeps two seasons: the round-ups and the lines used in them.
    const save = await db.fbSave.get('save');
    const desk = save?.worldDesk;
    if (desk && (desk.roundups.some((r) => r.date < previous.start) || desk.used.some((u) => u.date < previous.start))) {
      await db.fbSave.update('save', { worldDesk: {
        ...desk, roundups: desk.roundups.filter((r) => r.date >= previous.start), used: desk.used.filter((u) => u.date >= previous.start),
      } });
    }
    await db.fbWorldMatches.where('season').below(oldest).delete();
    await db.fbStories.where('date').below(previous.start).delete();
  });
}

