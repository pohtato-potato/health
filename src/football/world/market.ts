import { WINDOW_1, WINDOW_2 } from '../calendar';
import { inventedName } from '../data/names';
import { WORLD, worldClub } from '../data/world';
import { hashSeed, int, rng, shuffle } from '../rng';
import { OWN } from '../store/season';
import { availablePlayer, changeClub, estimatedBirth, personFromSnapshot } from './people';
import { story } from './stories';
import type { Person, Position, Story } from './types';

interface MarketClub { id: string; tier: number; rating: number; place: number }
interface WindowOptions {
  season: number; day: number; deadline: boolean; seed: number;
  date?: string; seedDate?: string; seasonsSinceSeed?: number;
}
interface ManagerRow { id: string; place: number; expected: number; played: number; lostRun: number; spoils?: string; tableSpoils?: string }
interface ManagerOptions { season: number; matchday: number; seed: number; date?: string }
type Mood = 'buying' | 'selling' | 'standing' | 'rebuilding';

const isWorldClub = (id: string) => id !== OWN && id !== 'brabo';
const canMove = (p: Person) => (!p.habitId || Boolean(p.former && p.clubId)) && (p.clubId === null || isWorldClub(p.clubId));
export const byClubRating = (a: { id: string; rating: number }, b: { id: string; rating: number }) =>
  b.rating - a.rating || a.id.localeCompare(b.id);
const positionOf = (p: Person) => p.position ?? 'MF';
const targets: Record<Position, number> = { GK: 1, DF: 4, MF: 3, FW: 3 };
const positions: Position[] = ['GK', 'DF', 'MF', 'FW'];

function moodOf(club: MarketClub, expected: number, size: number, r: () => number): Mood {
  const gap = club.place > 0 ? club.place - expected : 0;
  if (gap >= 4 && expected > size / 2) return 'rebuilding';
  if (gap >= 2) return 'buying';
  if (gap <= -3) return 'selling';
  const draw = r();
  if (expected <= Math.ceil(size / 3) && draw < 0.5) return 'buying';
  if (draw < 0.2) return 'selling';
  if (draw < 0.35) return 'rebuilding';
  return 'standing';
}

function needsOf(squad: Person[]): Position[] {
  const quality = (pos: Position) => squad.filter((p) => positionOf(p) === pos)
    .sort((a, b) => b.rating - a.rating).slice(0, targets[pos])
    .reduce((total, p) => total + p.rating, 0) / targets[pos];
  const ranked = positions.map((position) => ({ position, quality: quality(position) }));
  return ranked.sort((a, b) => a.quality - b.quality).map((p) => p.position);
}

export function windowDay(people: Map<string, Person>, clubs: MarketClub[], o: WindowOptions): Story[] {
  const start = WINDOW_2.includes(o.day) ? WINDOW_2[0] : WINDOW_1[0];
  const windowSeed = hashSeed(String(o.seed), 'window', String(o.season), String(start));
  const r = rng(hashSeed(String(windowSeed), String(o.day)));
  const date = o.date ?? `${2000 + o.season}-01-${String(o.day).padStart(2, '0')}`;
  const squads = new Map<string, Person[]>();
  for (const p of people.values()) {
    const loaned = p.onLoanAt === 'brabo' && p.retired === null && (p.kind === 'player' || p.kind === 'youth');
    if (!p.clubId || !isWorldClub(p.clubId) || (!availablePlayer(p) && !loaned)) continue;
    const squad = squads.get(p.clubId) ?? [];
    if (!squads.has(p.clubId)) squads.set(p.clubId, squad);
    squad.push(p);
  }

  const market = [...new Set(clubs.map((c) => c.tier))].sort((a, b) => a - b).flatMap((tier) => {
    const division = clubs.filter((c) => c.tier === tier).sort(byClubRating);
    return division.flatMap((club, i) => {
      const squad = squads.get(club.id);
      const mood = moodOf(club, i + 1, division.length, rng(hashSeed(String(windowSeed), club.id)));
      return squad?.length ? [{ ...club, squad, mood }] : [];
    });
  });
  const buyers = shuffle(r, market.filter((c) => c.mood === 'buying' || c.mood === 'rebuilding'));
  const sellers = market.filter((c) => c.mood !== 'standing');
  const moved = new Set<string>();
  const stories: Story[] = [];
  const buyersUsed = new Set<string>();
  const moves = int(r, 5, 10);
  type Club = (typeof market)[number];

  function deal(p: Person, seller: Club | null, buyer: Club | null) {
    const from = seller?.id ?? null;
    const to = buyer?.id ?? 'abroad';
    const big = !!seller && !!buyer && buyer.rating >= seller.rating + 6 && p.rating >= buyer.rating - 5;
    const facts = { personId: p.id, from, to, size: big ? 'big' as const : 'small' as const,
      fee: seller ? Math.max(1, p.rating - 55) * (big ? 300_000 : 100_000) : 0 };
    if (seller) seller.squad.splice(seller.squad.indexOf(p), 1);
    if (buyer) {
      buyer.squad.push(p);
      buyersUsed.add(buyer.id);
    }
    changeClub(p, buyer?.id ?? null, date);
    people.set(p.id, p);
    moved.add(p.id);
    stories.push(story(date, o.deadline ? { ...facts, kind: 'deadline', deadline: true } : { ...facts, kind: 'transfer', deadline: false }, {
      weight: big ? 80 : o.deadline ? 50 : 30,
      subjects: { people: [p.id], clubs: [seller?.id, buyer?.id].filter((id): id is string => id !== undefined), habits: [] },
    }));
  }

  function offerings(club: Club) {
    const available = club.squad.filter(availablePlayer);
    const keepers = available.filter((p) => p.position === 'GK').length;
    return club.squad.filter((p) => canMove(p) && !moved.has(p.id)
      && (p.onLoanAt === 'brabo' || (available.length > 11 && (p.position !== 'GK' || keepers > 1))));
  }

  for (let i = 0; i < moves; i++) {
    if (i === 0) {
      const seller = shuffle(r, sellers.filter((c) => c.mood !== 'buying')).find((c) => offerings(c).some((p) => !p.onLoanAt));
      if (seller) {
        deal(offerings(seller).filter((p) => !p.onLoanAt).sort((a, b) => a.rating - b.rating || a.id.localeCompare(b.id))[0], seller, null);
        continue;
      }
    }
    if (i === 1 && buyers.length) {
      const buyer = buyers.find((c) => !buyersUsed.has(c.id)) ?? buyers[0];
      const position = needsOf(buyer.squad.filter(availablePlayer))[0];
      const id = `abroad:${o.season}:${o.day}:${buyer.id}`;
      const nation = worldClub(buyer.id)?.country ?? buyer.squad[0].nation;
      const age = int(r, 17, 20);
      const born = estimatedBirth(o.seedDate ?? date, age - Math.floor((o.seasonsSinceSeed ?? 0) / 2));
      const rating = WORLD.bands[buyer.tier]?.[0] ?? buyer.rating;
      const p = personFromSnapshot({
        name: inventedName(nation, r), nation, position, rating, potential: rating + int(r, 4, 9), born, invented: true,
      }, id, 'youth', null, date);
      people.set(id, p);
      deal(p, null, buyer);
      continue;
    }

    const upward = r() < 0.15;
    const offers = sellers.flatMap((seller) => offerings(seller).map((p) => ({ p, seller })));
    const rankedBuyers = [...buyers].sort((a, b) => Number(buyersUsed.has(a.id)) - Number(buyersUsed.has(b.id)));
    for (const buyer of rankedBuyers) {
      const candidates = offers.filter(({ p, seller }) => seller.id !== buyer.id
        && (upward || seller.rating >= buyer.rating - 2) && p.rating >= buyer.rating - 12);
      if (!candidates.length) continue;
      const needs = needsOf(buyer.squad.filter(availablePlayer));
      candidates.sort((a, b) => needs.indexOf(positionOf(a.p)) - needs.indexOf(positionOf(b.p))
        || Number(b.seller.mood === 'selling') - Number(a.seller.mood === 'selling')
        || (upward ? a.seller.rating - b.seller.rating : Math.abs(a.seller.rating - buyer.rating) - Math.abs(b.seller.rating - buyer.rating))
        || b.p.rating - a.p.rating || a.p.id.localeCompare(b.p.id));
      const { p, seller } = candidates[0];
      deal(p, seller, buyer);
      break;
    }
  }
  return stories;
}

export function managerCheck(people: Map<string, Person>, table: ManagerRow[], o: ManagerOptions): Story[] {
  const date = o.date ?? `${2000 + o.season}-02-${String(o.matchday).padStart(2, '0')}`;
  const stories: Story[] = [];
  const employed = new Map<string, Person>();
  const formerClubs = new Set<string>();
  const vacancies = new Map<string, { since: string; spoils?: string }>();
  const pool: Person[] = [];
  for (const p of people.values()) {
    if (p.retired !== null || (p.kind !== 'manager' && p.kind !== 'free')) continue;
    if (p.kind === 'manager' && p.clubId !== null) employed.set(p.clubId, p);
    if (!canMove(p)) continue;
    for (const stint of p.clubs) if (stint.to !== undefined) formerClubs.add(stint.clubId);
    const last = p.clubs.at(-1);
    if (p.kind === 'free' && last?.to && (vacancies.get(last.clubId)?.since ?? '') < last.to) {
      vacancies.set(last.clubId, { since: last.to, spoils: p.sackingSpoils });
    }
    if (p.kind === 'free' && p.clubId === null && p.sackedSeason !== o.season) pool.push(p);
  }
  pool.sort((a, b) => b.rating - a.rating || a.id.localeCompare(b.id));

  for (const row of table) {
    if (!isWorldClub(row.id)) continue;
    const boss = employed.get(row.id);
    if (!boss || !canMove(boss)) continue;
    const reason = row.lostRun >= 5 ? 'losing-run'
      : row.played >= 6 && row.place - row.expected >= 4 ? 'underperforming' : undefined;
    const previous = boss.managerRisk;
    if (previous?.season === o.season && previous.matchday >= o.matchday) continue;
    const days = reason ? 1 + (previous?.season === o.season && previous.matchday === o.matchday - 1 ? previous.days : 0) : 0;
    boss.managerRisk = { season: o.season, matchday: o.matchday, days };
    if (!days || rng(hashSeed(String(o.seed), String(o.season), String(o.matchday), row.id, boss.id))() >= days / 10) {
      people.set(boss.id, boss);
      continue;
    }

    const spoils = row.spoils ?? (reason === 'underperforming' ? row.tableSpoils : undefined);
    boss.kind = 'free';
    boss.sackedSeason = o.season;
    boss.sackingSpoils = spoils;
    vacancies.set(row.id, { since: date, spoils });
    changeClub(boss, null, date);
    people.set(boss.id, boss);
    employed.delete(row.id);
    formerClubs.add(row.id);
    stories.push(story(date, { kind: 'sacking', clubId: row.id, managerId: boss.id, reason }, {
      weight: 70, subjects: { clubs: [row.id], people: [boss.id], habits: [] }, spoils,
    }));
  }
  for (const row of table) {
    if (!isWorldClub(row.id) || employed.has(row.id) || !formerClubs.has(row.id) || !pool.length) continue;
    const boss = pool.shift()!;
    boss.kind = 'manager';
    boss.managerRisk = { season: o.season, matchday: o.matchday, days: 0 };
    changeClub(boss, row.id, date);
    people.set(boss.id, boss);
    employed.set(row.id, boss);
    stories.push(story(date, { kind: 'hiring', clubId: row.id, managerId: boss.id }, {
      weight: 60, subjects: { clubs: [row.id], people: [boss.id], habits: [] }, spoils: vacancies.get(row.id)?.spoils,
    }));
  }
  return stories;
}
