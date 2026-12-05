import type { DayKey } from '../../domain/dates';
import type { Roster } from '../store/players';
import type { FbNews } from '../store/tables';
import { changeClub } from '../world/people';
import type { Person } from '../world/types';
import type { FbPlayer } from './types';

export const UNUSED_DAYS = 28;

export function returnNews(p: Pick<FbPlayer, 'id' | 'name'>, date: DayKey): FbNews {
  return { id: `${date}:back:${p.id}`, date, kind: 'club', text: `Back from the wilderness: ${p.name}.`, parcel: 'squad' };
}

export function leaveWorldClub(id: string, people: Iterable<Person>, date: DayKey): void {
  for (const person of people) {
    if (person.habitId === id && person.clubId) changeClub(person, null, date);
  }
}

export function departureNews(before: Roster, after: Roster, date: DayKey, people?: Iterable<Person>): FbNews[] {
  const left: string[] = [];
  const back: FbNews[] = [];
  for (const p of after.values()) {
    const wasLeft = before.get(p.id)?.status === 'left';
    if (!wasLeft && p.status === 'left') left.push(p.name);
    if (wasLeft && p.status !== 'left') {
      if (people) leaveWorldClub(p.id, people, date);
      back.push(returnNews(p, date));
    }
  }
  if (!left.length) return back;
  const text = left.length === 1 ? `${left[0]} left the club.` : `${left.length} players left the club: ${left.join(', ')}.`;
  return [{ id: `${date}:left`, date, kind: 'club', text, parcel: 'squad' }, ...back];
}
