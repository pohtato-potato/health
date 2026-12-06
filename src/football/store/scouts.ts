import { db } from '../../db/db';
import type { DayKey } from '../../domain/dates';
import { inventedName } from '../data/names';
import { scopeOf } from '../fog/fog';
import { hashSeed, int, rng } from '../rng';
import { scoutTargets, type Scout } from '../scouts/scouts';
import { scoutWorld } from './fog';
import type { World } from './play';
import { OWN } from './season';
import type { FbSave } from './tables';
import { estimatedBirth, peopleAt, personFromSnapshot, xiOf } from '../world/people';
import { ageAt } from '../world/time';
import type { Person } from '../world/types';

export function scoutedIds(save: Pick<FbSave, 'scoutLog'>, date: DayKey): string[] {
  return [...new Set((save.scoutLog ?? []).filter((r) => r.day < date).reverse().flatMap((r) => r.e.people ?? []))];
}

export function prospectAge(p: Person, save: FbSave, date: DayKey): number {
  const origin = save.switch3a;
  return ageAt(p, save.season - (origin?.season ?? save.season), origin?.seedDate ?? origin?.on ?? date);
}

export function isProspect(p: Person, save: FbSave, date: DayKey): boolean {
  if (p.clubId !== null || p.retired !== null || !p.position || p.habitId || p.onLoanAt) return false;
  if (p.kind !== 'youth' && p.kind !== 'free') return false;
  const age = prospectAge(p, save, date);
  return age >= 15 && age <= 21;
}

export function recordScoutPeople(w: Pick<World, 'save' | 'people' | 'season'>, log: NonNullable<FbSave['scoutLog']>) {
  const rank = (a: Person, b: Person) => b.potential - a.potential || a.id.localeCompare(b.id);
  return log.map(({ day, e }) => {
    const scope = scopeOf(e.target);
    let found: Person[];
    if (scope.kind === 'club') {
      found = xiOf(peopleAt(w.people, scope.id), scope.id);
    } else if (scope.kind === 'div') {
      found = [...w.people.values()].filter((p) => p.clubId && p.clubId !== OWN && p.clubId !== 'brabo'
        && w.season.tierOf[p.clubId] === scope.tier && p.retired === null && (p.kind === 'player' || p.kind === 'youth'))
        .sort(rank).slice(0, 3);
    } else {
      found = [...w.people.values()].filter((p) => !p.known && isProspect(p, w.save, day)).sort(rank).slice(0, 2);
      for (let i = 0; found.length < 2 && i < 2; i++) {
        const id = `prospect:${day}:${i}`;
        const existing = w.people.get(id);
        if (existing) {
          if (isProspect(existing, w.save, day)) found.push(existing);
          continue;
        }
        const r = rng(hashSeed('scout-prospect', w.save.founded, day, String(i)));
        const nation = ['BEL', 'NED', 'FRA'][int(r, 0, 2)];
        const position = (['GK', 'DF', 'MF', 'FW'] as const)[int(r, 0, 3)];
        const origin = w.save.switch3a;
        const ageDate = origin?.seedDate ?? origin?.on ?? day;
        const age = int(r, 15, 18) - Math.floor((w.save.season - (origin?.season ?? w.save.season)) / 2);
        found.push(personFromSnapshot({ name: inventedName(nation, r), born: estimatedBirth(ageDate, age),
          nation, position, rating: int(r, 42, 56), potential: int(r, 59, 75), invented: true }, id, 'youth', null, day));
      }
    }
    for (const p of found) if (!p.known) w.people.set(p.id, { ...p, known: true });
    return { day, e: { ...e, people: found.map((p) => p.id) } };
  });
}

export async function loadScouts() {
  const save = await db.fbSave.get('save');
  if (!save?.scouts) return null;
  const season = await db.fbSeasons.get(save.season);
  return season ? { scouts: save.scouts, world: scoutWorld(save, season.tierOf) } : null;
}

export async function setAssignment(id: Scout['id'], target: string): Promise<void> {
  await db.transaction('rw', db.fbSave, db.fbSeasons, async () => {
    const save = await db.fbSave.get('save');
    const scout = save?.scouts?.find((s) => s.id === id);
    if (!save?.scouts || !scout || scout.target === target) return;
    const season = await db.fbSeasons.get(save.season);
    if (!season || !scoutTargets(scoutWorld(save, season.tierOf)).some((choice) => choice.id === target)) return;
    await db.fbSave.update('save', { scouts: save.scouts.map((s) => s.id === id ? { ...s, target, filled: 0 } : s) });
  });
}
