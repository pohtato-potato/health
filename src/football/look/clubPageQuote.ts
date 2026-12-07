import { fillFor } from '../master/fills';
import type { FbSave } from '../store/tables';
import { quoteFor, situationOf } from './quotes';

/**
 * A manager's line, picked one way for his own page and his club's page: the storymaster's words, else the bank, by what
 * the owner has watched against his club. A meeting not yet watched says nothing, not even "never met".
 * `matches` are Brabo's matches against anyone (watched or not); `watched` says which have been.
 */
export function managerQuote(a: {
  save: Pick<FbSave, 'master' | 'lastPlayed'> | undefined; name: string; clubId?: string; today: string;
  matches: { id: string; opp: string; date: string; result: 'W' | 'D' | 'L' }[];
  watched: (id: string) => boolean; waitingClubs: string[];
}): { text: string; fromFill: boolean } {
  const said = a.save ? fillFor(a.save, 'quote', a.name) : undefined;
  if (said?.value.trim()) return { text: said.value.trim(), fromFill: true };
  if (!a.clubId) return { text: quoteFor(a.name, situationOf(undefined, false), a.today), fromFill: false };
  const met = a.matches.filter((m) => m.opp === a.clubId);
  const meetings = met.filter((m) => a.watched(m.id)).map((m) => ({ date: m.date, result: m.result }));
  const soon = a.waitingClubs.includes(a.clubId);
  return { text: quoteFor(a.name, situationOf(meetings.length === 0 && met.length > 0 ? undefined : meetings, soon), a.today), fromFill: false };
}
