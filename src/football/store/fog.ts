// The world in fog, read (desk spec §4, Fork 2). Nothing here writes: what is known is worked out from the save
// (fog/fog.ts).
import { addDays, dayOfLogging, type DayKey } from '../../domain/dates';
import { LOANS } from '../content/loans';
import { WORLD_CHAMPS_2 } from '../data/continental';
import { WORLD_CLUBS } from '../data/world';
import { clubById, tierName } from '../data/load';
import type { WorldView } from '../desk/types';
import { factsOf, fogged, knownPct, loanLeads, scopeOf, type Fact, type FogSource, type ScoutEffect } from '../fog/fog';
import { reportOf, type ScoutReport } from '../fog/report';
import type { ScoutWorld } from '../scouts/scouts';
import type { Tier } from '../types';
import { OWN } from './season';
import type { FbSave } from './tables';
import { on3a } from './switch3a';

/** Today's logging day: scout reports count from the morning after their trip. */
export const fogToday = (now = Date.now()) => dayOfLogging(now);

/** Every fogged club in reach: the league's by their tier this season, and the clubs abroad (tier 0). */
export function fogClubs(tierOf: Record<string, Tier> | undefined): { id: string; tier: number }[] {
  const league = Object.entries(tierOf ?? {}).filter(([id]) => id !== OWN && fogged(id)).map(([id, tier]) => ({ id, tier }));
  const have = new Set(league.map((c) => c.id));
  // World 2: abroad is every real club not in the league this season (the outside pool) and the world's champions.
  const abroad = [...WORLD_CLUBS.filter((c) => c.place !== 'neighbour').map((c) => c.id), ...WORLD_CHAMPS_2.map((c) => c.id)];
  return [...league, ...abroad.filter((id) => !have.has(id)).map((id) => ({ id, tier: 0 }))];
}

/** Every club within reach, with all the facts found so far. */
export function scoutWorld(save: FbSave, tierOf: Record<string, Tier>, today?: DayKey): ScoutWorld {
  return {
    ownTier: tierOf[OWN] ?? 6,
    ...(on3a(save, today ?? save.lastPlayed ?? save.founded) ? { people: true } : {}),
    clubs: fogClubs(tierOf).map((c) => ({ ...c, name: clubById(c.id).name, facts: factsOf(save, c.id, today) })),
  };
}

/** The Desk's view of the fog includes reports still on their way. */
export function worldView(save: FbSave, tierOf: Record<string, Tier> | undefined): WorldView | undefined {
  if (!tierOf) return undefined;
  const world = scoutWorld(save, tierOf);
  return { ...world, clubs: world.clubs.map((c) => ({ ...c, facts: [...c.facts] })) };
}

/** A target's name: a club, a division, or the clubs abroad. */
export const targetWords = (target: string) => {
  const sc = scopeOf(target);
  return sc.kind === 'abroad' ? 'The clubs abroad' : sc.kind === 'div' ? tierName(sc.tier as Tier) : clubById(sc.id).name;
};

/** The scout reports that came in this morning: trips that ended yesterday, and any loan target a 6 turned up. */
export function morningReports(save: FbSave, today: DayKey, tierOf?: Record<string, Tier>): { reports: ScoutReport[]; leads: { club: string; clubName: string; player: string }[] } {
  const y = addDays(today, -1);
  const reports: ScoutReport[] = [];
  const player = (loan: string) => LOANS.find((x) => x.id === loan)?.name ?? 'A player';
  const addReport = (e: ScoutEffect, lead?: { club: string; loan: string }) => {
    const r = reportOf(e, y, { name: targetWords, known: (id) => factsOf(save, id, today), player, lead });
    if (e.people) r.people = e.people;
    reports.push(r.club && tierOf ? { ...r, tier: tierOf[r.club] ?? 0 } : r);
  };
  const used = new Set<string>();
  for (const s of (save.desk?.spends ?? []).filter((x) => x.day === y)) {
    const lead = s.effects.find((e) => e.kind === 'lead');
    for (const e of s.effects) {
      if (e.kind !== 'scout') continue;
      if (lead?.kind === 'lead') used.add(`${s.id}`);
      addReport(e, lead);
    }
  }
  for (const { day, e } of save.scoutLog ?? []) if (day === y) addReport(e);
  const leads = (save.desk?.spends ?? []).filter((s) => s.day === y && !used.has(s.id)).flatMap((s) => s.effects.flatMap((e) => (e.kind === 'lead' ? [{ club: e.club, clubName: clubById(e.club).name, player: LOANS.find((x) => x.id === e.loan)?.name ?? 'A player' }] : [])));
  return { reports, leads };
}

/** One club as the fog shows it today. */
export interface ClubFog { facts: Set<Fact>; pct: number; met: boolean }
export const clubFog = (save: FogSource, id: string, today = fogToday()): ClubFog => ({ facts: factsOf(save, id, today), pct: knownPct(save, id, today), met: save.met.includes(id) });

export { loanLeads };
