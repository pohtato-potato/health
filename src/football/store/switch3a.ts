import type { DayKey } from '../../domain/dates';
import { peopleSnapshot } from '../data/people';
import { nationFor } from '../globe/nations';
import type { FbPlayer, Unit } from '../players/types';
import { personFromSnapshot, seedPeople, type Snapshot } from '../world/people';
import type { Position } from '../world/types';
import type { World } from './play';
import type { FbSave } from './tables';

const POSITION: Record<Unit, Position> = {
  Pace: 'FW', Power: 'FW', Rest: 'GK', Fuel: 'MF', Routine: 'MF', Shape: 'DF',
};

export function on3a(save: Pick<FbSave, 'switch3a'>, date: DayKey): boolean {
  return Boolean(save.switch3a && date >= save.switch3a.on);
}

export function switchTo3a(w: World, date: DayKey, snap: Snapshot = peopleSnapshot): void {
  if (w.save.switch3a || !w.save.switch2b) return;

  for (const person of seedPeople(snap, date, snap.taken)) w.people.set(person.id, person);

  const globe = w.save.globe;
  function linkPlayer(p: FbPlayer, clubId: string, from: DayKey) {
    const id = `habit:${p.id}`;
    const person = personFromSnapshot({
      name: p.name, nation: globe?.nations[p.id] ?? nationFor(p.id, p.name).code,
      position: POSITION[p.unit], rating: p.overall, potential: Math.max(p.overall, p.best),
    }, id, 'player', clubId, date, snap.taken);
    person.clubs[0].from = from;
    w.people.set(id, { ...person, habitId: p.id });
  }

  for (const p of w.roster.values()) {
    if (p.status === 'left' && p.freeAgent?.club) linkPlayer(p, p.freeAgent.club, p.freeAgent.on);
  }
  for (const stay of globe?.loanOuts ?? []) {
    if (date < stay.from || date > stay.until) continue;
    const p = w.roster.get(stay.habitId);
    if (p && p.status !== 'left') linkPlayer(p, stay.clubId, stay.from);
  }
  w.save.switch3a = { on: date, season: w.season.id, seedDate: snap.taken };
  w.news.push({ id: `${date}:switch3a`, date, kind: 'club', text: `The world has its people: real squads as of ${snap.taken}.` });
}
