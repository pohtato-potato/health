import type { Person } from './types';

/**
 * A sacking is told by a Brabo match that has not been watched (`sackingSpoils`): until it is watched, the man is still
 * in the job on every page, and the one who took his place has not arrived. Returns the managers as the pages may show
 * them: the sacked man back at his club (his last stint open again), the replacement a free manager with that stint
 * left off. Everyone else comes back as given. `seen(matchId)` says the match is known and watched.
 */
export function maskSackings(people: Person[], seen: (matchId: string) => boolean): Person[] {
  const held = people.filter((p) => p.kind === 'free' && p.clubId === null && p.sackingSpoils && !seen(p.sackingSpoils) && p.clubs.at(-1)?.to !== undefined);
  if (!held.length) return people;
  const swap = new Map<string, Person>();
  for (const sacked of held) {
    const last = sacked.clubs.at(-1)!;
    const { to, ...stint } = last;
    swap.set(sacked.id, { ...sacked, kind: 'manager', clubId: last.clubId, clubs: [...sacked.clubs.slice(0, -1), stint], sackedSeason: undefined, sackingSpoils: undefined });
    const next = people.find((r) => r.id !== sacked.id && r.kind === 'manager' && r.clubId === last.clubId && (r.clubs.at(-1)?.from ?? '') >= to!);
    if (next) swap.set(next.id, { ...next, kind: 'free', clubId: null, clubs: next.clubs.slice(0, -1) });
  }
  return people.map((p) => swap.get(p.id) ?? p);
}
