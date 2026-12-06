import type { DayKey } from '../../domain/dates';
import { peopleSnapshot } from '../data/people';
import { habitPerson } from '../world/former';
import { seedPeople, type Snapshot } from '../world/people';
import type { World } from './play';
import type { FbSave } from './tables';

export function on3a(save: Pick<FbSave, 'switch3a'>, date: DayKey): boolean {
  return Boolean(save.switch3a && date >= save.switch3a.on);
}

export function switchTo3a(w: World, date: DayKey, snap: Snapshot = peopleSnapshot): void {
  if (w.save.switch3a || !w.save.switch2b) return;

  for (const person of seedPeople(snap, date, snap.taken)) w.people.set(person.id, person);

  const globe = w.save.globe;
  for (const p of w.roster.values()) {
    if (p.status === 'left' && p.freeAgent?.club) {
      const person = habitPerson(p, p.freeAgent.club, p.freeAgent.on, globe?.nations[p.id], snap.taken);
      w.people.set(person.id, { ...person, former: true });
    }
  }
  for (const stay of globe?.loanOuts ?? []) {
    if (date < stay.from || date > stay.until) continue;
    const p = w.roster.get(stay.habitId);
    if (p && p.status !== 'left') {
      const person = habitPerson(p, stay.clubId, stay.from, globe?.nations[p.id], snap.taken);
      w.people.set(person.id, person);
    }
  }
  w.save.switch3a = { on: date, season: w.season.id, seedDate: snap.taken };
  w.news.push({ id: `${date}:switch3a`, date, kind: 'club', text: `The world has its people: real squads as of ${snap.taken}.` });
}
