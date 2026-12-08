/** The round-up's highlights: a hat-trick, the biggest home win and the biggest away win. Pure; the loader is in worldRoundup. */

export interface HGoal {
  /** The scorer's id, for counting; two goals by the same id are one player's. */
  who: string;
  name: string;
  /** The side the goal counted for: 0 home, 1 away. An own goal counts for the other side than its scorer's. */
  side: 0 | 1;
  own?: boolean;
  link?: { kind: 'person' | 'habit'; id: string };
}

export interface HMatch {
  id: string;
  date: string;
  comp: string;
  home: string;
  away: string;
  score: [number, number];
  goals: HGoal[];
}

export type Highlight =
  | { kind: 'hat-trick'; match: HMatch; name: string; link?: HGoal['link']; goals: number; club: string }
  | { kind: 'home-win' | 'away-win'; match: HMatch; by: number; club: string };

/** The smallest margin that counts as a big win. */
export const BIG_WIN = 2;

const WORDS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
export const goalsInWords = (n: number): string => WORDS[n] || String(n);

/** One person's best match: the most goals of his own side's, none of them own goals; three or more. */
function hatTrick(matches: HMatch[]): Highlight | undefined {
  let best: { match: HMatch; goal: HGoal; n: number } | undefined;
  for (const match of matches) {
    const counts = new Map<string, { goal: HGoal; n: number }>();
    for (const g of match.goals) {
      if (g.own) continue;
      const row = counts.get(g.who) ?? { goal: g, n: 0 };
      row.n++;
      counts.set(g.who, row);
    }
    for (const { goal, n } of counts.values()) {
      if (n < 3) continue;
      const later = best && (match.date !== best.match.date ? match.date > best.match.date : match.id > best.match.id);
      if (!best || n > best.n || (n === best.n && later)) best = { match, goal, n };
    }
  }
  return best && {
    kind: 'hat-trick', match: best.match, name: best.goal.name, link: best.goal.link, goals: best.n,
    club: best.goal.side === 0 ? best.match.home : best.match.away,
  };
}

/** The biggest win by the home (or away) side, by a margin of at least two; ties by more goals in the match, then id. */
function bigWin(matches: HMatch[], away: boolean): Highlight | undefined {
  const margin = (m: HMatch) => (away ? m.score[1] - m.score[0] : m.score[0] - m.score[1]);
  const total = (m: HMatch) => m.score[0] + m.score[1];
  const [best] = matches.filter((m) => margin(m) >= BIG_WIN)
    .sort((a, b) => margin(b) - margin(a) || total(b) - total(a) || a.id.localeCompare(b.id));
  return best && { kind: away ? 'away-win' : 'home-win', match: best, by: margin(best), club: away ? best.away : best.home };
}

/** The highlights that exist, in the order they are shown: hat-trick, home win, away win. */
export function highlightsOf(matches: HMatch[]): Highlight[] {
  return [hatTrick(matches), bigWin(matches.filter((m) => m.comp === 'league'), false), bigWin(matches.filter((m) => m.comp === 'league'), true)]
    .filter((h): h is Highlight => h !== undefined);
}

/** "Biggest home win, by 4 goals". */
export const winWords = (kind: 'home-win' | 'away-win', by: number): string => `Biggest ${kind === 'home-win' ? 'home' : 'away'} win, by ${by} goals`;
