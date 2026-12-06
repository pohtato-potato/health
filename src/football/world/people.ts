import { dayKey, parseDay, type DayKey } from '../../domain/dates';
import type { Person, Position } from './types';

export interface SnapPerson {
  name: string;
  born?: string;
  nation: string;
  position?: Position;
  rating: number;
  potential: number;
  invented?: boolean;
}

export interface Snapshot {
  taken: string;
  /** The club-rating -> player-rating line the ratings sit on (player = a + b x club rating). */
  scale?: { a: number; b: number };
  clubs: Record<string, { manager: SnapPerson; xi: SnapPerson[]; youth: SnapPerson[] }>;
  free: SnapPerson[];
}

const ROLE_AGE: Record<Position, number> = { FW: 24, MF: 24, DF: 26, GK: 28 };

export function estimatedBirth(date: DayKey, age: number): DayKey {
  const born = parseDay(date);
  const month = born.getMonth();
  born.setFullYear(born.getFullYear() - age);
  if (born.getMonth() !== month) born.setDate(0); // Keep leap-day estimates in February.
  return dayKey(born);
}

export function personFromSnapshot(
  snap: SnapPerson, id: string, kind: Person['kind'], clubId: string | null, date: DayKey, ageDate = date,
): Person {
  const age = kind === 'manager' || kind === 'free' ? 50 : ROLE_AGE[snap.position ?? 'MF'];
  const born = snap.born?.length === 4 ? `${snap.born}-01-01` : snap.born;
  return {
    ...snap, id, kind, clubId, born: born || estimatedBirth(ageDate, age),
    ...(!born || snap.born?.length === 4 ? { approxAge: true } : {}),
    form: [], season: { goals: 0, yellows: 0, reds: 0, apps: 0 }, total: { goals: 0, apps: 0 },
    clubs: clubId === null ? [] : [{ clubId, from: date }], retired: null,
  };
}

export function seedPeople(snap: Snapshot, date: DayKey, ageDate = date): Person[] {
  const people: Person[] = [];
  for (const [clubId, { manager, xi, youth }] of Object.entries(snap.clubs)) {
    people.push(personFromSnapshot(manager, `m:${clubId}`, 'manager', clubId, date, ageDate));
    people.push(...xi.map((p, n) => personFromSnapshot(p, `p:${clubId}:${n}`, 'player', clubId, date, ageDate)));
    people.push(...youth.map((p, n) => personFromSnapshot(p, `y:${clubId}:${n}`, 'youth', clubId, date, ageDate)));
  }
  return people.concat(snap.free.map((p, n) => personFromSnapshot(p, `f:${n}`, 'free', null, date, ageDate)));
}

/** A fold's people, indexed by current club. Re-set rows after in-place edits to track them for storage. */
export class WorldPeople extends Map<string, Person> {
  private readonly clubs = new Map<string, Map<string, Person>>();
  private readonly clubById = new Map<string, string>();
  private readonly dirty = new Set<string>();

  constructor(stored: Person[]) {
    super();
    for (const p of stored) this.set(p.id, p);
    this.dirty.clear();
  }

  override set(id: string, person: Person): this {
    const previous = this.clubById.get(id);
    if (previous !== person.clubId) this.removeFromClub(id);
    if (person.clubId !== null) {
      let squad = this.clubs.get(person.clubId);
      if (!squad) this.clubs.set(person.clubId, squad = new Map());
      squad.set(id, person);
      this.clubById.set(id, person.clubId);
    }
    this.dirty.add(id);
    return super.set(id, person);
  }

  override delete(id: string): boolean {
    this.removeFromClub(id);
    this.dirty.delete(id);
    return super.delete(id);
  }

  override clear(): void {
    super.clear();
    this.clubs.clear();
    this.clubById.clear();
    this.dirty.clear();
  }

  private removeFromClub(id: string): void {
    const club = this.clubById.get(id);
    if (club === undefined) return;
    this.clubs.get(club)!.delete(id);
    this.clubById.delete(id);
  }

  atClub(clubId: string): Iterable<Person> {
    return this.clubs.get(clubId)?.values() ?? [];
  }

  changed(): Person[] {
    return Array.from(this.dirty, (id) => this.get(id)!);
  }
}

export function peopleAt(people: ReadonlyMap<string, Person>, clubId: string): Iterable<Person> {
  return people instanceof WorldPeople ? people.atClub(clubId) : Array.from(people.values()).filter((p) => p.clubId === clubId);
}

const byRating = (a: Person, b: Person) => b.rating - a.rating || a.id.localeCompare(b.id);

export function changeClub(p: Person, clubId: string | null, date: DayKey): void {
  const last = p.clubs.at(-1);
  if (last && last.to === undefined) last.to = date;
  p.clubId = clubId;
  if (clubId !== null) p.clubs.push({ clubId, from: date });
}

export const availablePlayer = (p: Person): boolean =>
  (p.kind === 'player' || p.kind === 'youth') && p.retired === null && !(p.banned && p.banned > 0) && !p.onLoanAt;

export function xiOf(people: Iterable<Person>, clubId: string): Person[] {
  const seniors: Person[] = [];
  const youth: Person[] = [];
  for (const p of people) {
    if (p.clubId !== clubId || !availablePlayer(p)) continue;
    if (p.kind === 'player') seniors.push(p);
    if (p.kind === 'youth') youth.push(p);
  }
  const available = [...seniors.sort(byRating), ...youth.sort(byRating)];
  const xi = available.slice(0, 11);
  if (!xi.some((p) => p.position === 'GK')) {
    const keeper = available.find((p) => p.position === 'GK');
    if (keeper) xi[xi.length - 1] = keeper;
    else if (xi.length) {
      const defender = xi.findLastIndex((p) => p.position === 'DF');
      const place = defender >= 0 ? defender : xi.length - 1;
      xi[place] = { ...xi[place], position: 'GK', standInKeeper: true };
    }
  }
  return xi.sort(byRating);
}
