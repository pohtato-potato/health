import type { StoredMatch } from '../store/tables';

export type CardEvent = 'beat-higher' | 'record-win' | 'clean-3' | 'derby-win' | 'apps-50' | 'player-of-season';
interface CardStory { event: CardEvent; note: string }

export function cleanSheetCard(m: StoredMatch, run: number): CardStory | undefined {
  if (m.comp === 'league' && m.score[1] === 0 && run > 0 && run % 3 === 0) {
    return { event: 'clean-3', note: `${run} league clean sheets in a row` };
  }
}

/** The score is Brabo first. The margin is the previous record, and the run includes this match. */
export function cardEventsFor(m: StoredMatch, ctx: {
  vsHigher: boolean;
  derby: boolean;
  bestMargin: number;
  cleanRun: number;
  fifties: { id: string; name: string }[];
}): CardStory[] {
  const events: CardStory[] = [];
  const margin = m.score[0] - m.score[1];
  if (m.result === 'W' && ctx.vsHigher) events.push({ event: 'beat-higher', note: 'Brabo beat a club from a higher division' });
  if (m.result === 'W' && margin >= 3 && margin > ctx.bestMargin) events.push({ event: 'record-win', note: `A record ${m.score.join('–')} win for Brabo` });
  const clean = cleanSheetCard(m, ctx.cleanRun);
  if (clean) events.push(clean);
  if (m.result === 'W' && ctx.derby) events.push({ event: 'derby-win', note: 'Brabo win the derby' });
  if (ctx.fifties.length) events.push({ event: 'apps-50', note: `50 Brabo appearances for ${ctx.fifties.map((p) => p.name).join(', ')}` });
  return events;
}

export function playerOfSeason(matches: StoredMatch[], season: number): CardStory | undefined {
  const scorers = new Map<string, { name: string; goals: number }>();
  for (const m of matches) {
    if (m.season !== season) continue;
    for (const c of m.credits ?? []) {
      if (c.kind === 'goal') scorers.set(c.player, { name: c.name, goals: (scorers.get(c.player)?.goals ?? 0) + 1 });
    }
  }
  const [top] = [...scorers.entries()].sort(([a, x], [b, y]) => y.goals - x.goals || (a < b ? -1 : a > b ? 1 : 0));
  if (top) return { event: 'player-of-season', note: `${top[1].name}, Brabo's player of the season with ${top[1].goals} ${top[1].goals === 1 ? 'goal' : 'goals'}` };
}
