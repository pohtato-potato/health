import { WORLD, worldClub } from '../data/world';
import { hashSeed, int, rng } from '../rng';
import { OWN } from '../store/season';
import { availablePlayer, changeClub, estimatedBirth, personFromSnapshot } from './people';
import { story } from './stories';
import type { Person, Position, Story } from './types';

export function ageAt(p: Person, seasonsSinceSeed: number, seedDate: string): number {
  const birthdayPending = seedDate.slice(5) < p.born.slice(5);
  return Number(seedDate.slice(0, 4)) - Number(p.born.slice(0, 4))
    - Number(birthdayPending) + (p.habitId ? 0 : Math.floor(seasonsSinceSeed / 2));
}

interface TurnOptions {
  season: number;
  seasonsSinceSeed: number;
  seedDate: string;
  seed: number;
  names: (nation: string, r: () => number) => string;
  date?: string;
  clubs?: { id: string; nation: string; floor: number }[];
}

const targets: Record<Position, number> = { GK: 1, DF: 4, MF: 3, FW: 3 };
const positions: Position[] = ['GK', 'DF', 'MF', 'FW'];
const positionOf = (p: Person) => p.position ?? 'MF';
const eligibleYouth = (p: Person) => p.kind === 'youth' && !p.habitId;
const worldSide = (id: string) => id !== OWN && id !== 'brabo';

export function seasonTurn(people: Map<string, Person>, o: TurnOptions): Story[] {
  const date = o.date ?? o.seedDate;
  const stories: Story[] = [];
  const squads = new Map<string, Person[]>();
  const metadata = new Map(o.clubs?.map((club) => [club.id, club]));
  for (const p of people.values()) {
    if (p.clubId && worldSide(p.clubId) && !p.habitId && !squads.has(p.clubId)) squads.set(p.clubId, []);
    if (p.retired !== null || (p.kind !== 'player' && p.kind !== 'youth')) continue;
    if (p.clubId === null && p.clubs.at(-1)?.to !== undefined) continue; // The player has left the world market.
    p.season = { goals: 0, yellows: 0, reds: 0, apps: 0 };
    if (p.habitId) {
      people.set(p.id, p);
      continue;
    }

    const age = ageAt(p, o.seasonsSinceSeed, o.seedDate);
    const r = rng(hashSeed(String(o.seed), p.id));
    if (!p.onLoanAt && (age >= 39 || (age >= 33 && r() < (5 + 7 * (age - 33)) / 100))) {
      const star = !p.invented && p.rating >= 85;
      const clubId = p.clubId;
      p.retired = o.season;
      changeClub(p, null, date);
      people.set(p.id, p);
      stories.push(story(date, { kind: 'retirement', personId: p.id, age, ...p.total, star }, {
        weight: star ? 80 : 30, subjects: { clubs: clubId ? [clubId] : [], people: [p.id], habits: [] },
      }));
      continue;
    }
    const growth = age < 24 ? Math.round(0.3 * Math.max(0, p.potential - p.rating))
      : age < 31 ? int(r, -1, 1) : age < 35 ? -int(r, 1, 3) : -int(r, 2, 4);
    p.rating = Math.max(1, p.rating + growth + int(r, -1, 1));
    people.set(p.id, p);
  }
  for (const p of people.values()) {
    if (p.clubId && availablePlayer(p)) squads.get(p.clubId)?.push(p);
  }

  const seniorCount = (squad: Person[]) => squad.filter((p) => p.kind === 'player').length;
  const hasKeeper = (squad: Person[]) => squad.some((p) => p.kind === 'player' && p.position === 'GK');
  const needsPlayer = (squad: Person[]) => seniorCount(squad) < 11 || !hasKeeper(squad);
  function need(squad: Person[]): Position {
    const counts: Record<Position, number> = { GK: 0, DF: 0, MF: 0, FW: 0 };
    for (const p of squad) if (p.kind === 'player') counts[positionOf(p)]++;
    if (counts.GK === 0) return 'GK';
    return positions.reduce((a, b) => targets[b] - counts[b] > targets[a] - counts[a] ? b : a);
  }
  function debut(p: Person, clubId: string) {
    p.kind = 'player';
    people.set(p.id, p);
    stories.push(story(date, { kind: 'debut', personId: p.id, clubId, age: ageAt(p, o.seasonsSinceSeed, o.seedDate) }, {
      weight: 40, subjects: { clubs: [clubId], people: [p.id], habits: [] },
    }));
  }

  const clubs = [...squads.keys()].sort();
  for (const clubId of clubs) {
    const squad = squads.get(clubId)!;
    const youth = squad.filter(eligibleYouth).sort((a, b) => b.rating - a.rating || a.id.localeCompare(b.id));
    while (needsPlayer(squad) && youth.length) {
      const position = need(squad);
      const match = youth.findIndex((p) => positionOf(p) === position);
      if (match < 0 && seniorCount(squad) >= (hasKeeper(squad) ? 11 : 10)) break;
      debut(youth.splice(Math.max(0, match), 1)[0], clubId);
    }
  }

  for (const clubId of clubs) {
    const squad = squads.get(clubId)!;
    let intake = 0;
    while (needsPlayer(squad)) {
      const position = need(squad);
      const youth = clubs.flatMap((id) => {
        const other = squads.get(id)!;
        return id !== clubId && !needsPlayer(other) ? other.filter(eligibleYouth) : [];
      }).filter((p) => positionOf(p) === position || (position !== 'GK' && p.position !== 'GK'))
        .sort((a, b) => Number(positionOf(b) === position) - Number(positionOf(a) === position)
          || b.rating - a.rating || a.id.localeCompare(b.id))[0];
      if (youth) {
        const donor = squads.get(youth.clubId!)!;
        donor.splice(donor.indexOf(youth), 1);
        changeClub(youth, clubId, date);
        squad.push(youth);
        debut(youth, clubId);
        continue;
      }

      const club = metadata.get(clubId);
      const def = worldClub(clubId);
      const nation = club?.nation ?? def?.country ?? squad[0]?.nation ?? '';
      const rating = club?.floor ?? (def?.division ? WORLD.bands[def.division][0] : WORLD.bands[8][0]);
      const id = `intake:${o.season}:${clubId}:${intake++}`;
      const r = rng(hashSeed(String(o.seed), id));
      const born = estimatedBirth(o.seedDate, 17 - Math.floor(o.seasonsSinceSeed / 2));
      const p = personFromSnapshot({
        name: o.names(nation, r), nation, position, rating, potential: rating + int(r, 3, 8), born, invented: true,
      }, id, 'player', clubId, date);
      people.set(id, p);
      squad.push(p);
      debut(p, clubId);
    }
  }
  return stories;
}
