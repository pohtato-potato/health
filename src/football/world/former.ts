import { addDays, type DayKey } from '../../domain/dates';
import { clubById } from '../data/load';
import { availablePlayer, changeClub, personFromSnapshot, xiOf } from './people';
import { nationFor } from '../globe/nations';
import { emptyGlobe } from '../globe/types';
import { PROMOTED_START } from '../players/youth';
import type { FbPlayer, Unit } from '../players/types';
import { hashSeed, int, rng } from '../rng';
import type { World } from '../store/play';
import { OWN } from '../store/season';
import type { FbSave } from '../store/tables';
import type { Person, Position } from './types';
import { pushStory, story } from './stories';

const POSITION: Record<Unit, Position> = {
  Pace: 'FW', Power: 'FW', Rest: 'GK', Fuel: 'MF', Routine: 'MF', Shape: 'DF',
};
const REQUIRED: Record<Position, number> = { GK: 1, DF: 4, MF: 3, FW: 3 };

export function facingNote(people: Iterable<Person>, oppId: string, roster: ReadonlyMap<string, FbPlayer>): string | undefined {
  const p = xiOf(people, oppId).find((player) => player.habitId);
  if (!p?.habitId) return undefined;
  return `Brabo may face ${roster.get(p.habitId)?.name ?? p.name} tonight — he's at ${clubById(oppId).name} now.`;
}

export function loanOutIds(save: Pick<FbSave, 'globe'>, date: DayKey): Set<string> {
  return new Set((save.globe?.loanOuts ?? []).filter((s) => s.from <= date && s.until >= date).map((s) => s.habitId));
}

export function habitPerson(p: Pick<FbPlayer, 'id' | 'name' | 'unit' | 'overall' | 'best'>, clubId: string, from: DayKey, nation?: string, ageDate = from): Person {
  return { ...personFromSnapshot({
    name: p.name, nation: nation ?? nationFor(p.id, p.name).code,
    position: POSITION[p.unit], rating: p.overall, potential: Math.max(p.overall, p.best),
  }, `habit:${p.id}`, 'player', clubId, from, ageDate), habitId: p.id };
}

type LoanWorld = Pick<World, 'save' | 'roster' | 'squad' | 'season' | 'clubs' | 'people' | 'stories' | 'past' | 'matches'>;

export function loanOutNight(w: LoanWorld, date: DayKey, o: { manager: boolean; afterMatches?: boolean }): void {
  const globe = w.save.globe ?? emptyGlobe();
  const stays = globe.loanOuts ?? [];
  const unitOf = (id: string) => w.roster.get(id)?.unit ?? w.squad.find((p) => p.id === id)?.axis;
  if (o.afterMatches) {
    const keep = stays.filter((stay) => {
      if (stay.until > date && (!stay.recallOn || stay.recallOn > date)) return true;
      const player = w.roster.get(stay.habitId);
      const youth = w.squad.find((y) => y.id === stay.habitId);
      const person = w.people.get(stay.personId ?? `habit:${stay.habitId}`);
      const apps = Math.max(0, (person?.total.apps ?? 0) - (stay.appsAtStart ?? 0));
      const goals = Math.max(0, (person?.total.goals ?? 0) - (stay.goalsAtStart ?? 0));
      if (person?.habitId === stay.habitId) {
        changeClub(person, stay.personId && stay.personId !== `habit:${stay.habitId}` ? 'brabo' : null, date);
        if (person.clubId === 'brabo') delete person.habitId;
        delete person.banned;
        w.people.set(person.id, person);
      }
      const days = apps > 0 ? int(rng(hashSeed('loan-out-form', stay.habitId, stay.from)), 3, 5) : 0;
      const loanFormUntil = days ? addDays(date, days) : undefined;
      if (days && player && player.status !== 'left') w.roster.set(player.id, { ...player, loanFormUntil });
      if (days && youth?.status === 'growing') w.squad = w.squad.map((y) => y.id === youth.id ? { ...y, loanFormUntil } : y);
      const brought = days && (player?.status === 'reserve' || player?.status === 'squad' || youth?.status === 'growing')
        ? `+1 form for ${days} days` : undefined;
      const brabo = [...w.past, ...w.matches].filter((m) => m.opp === stay.clubId && m.date >= stay.from && m.date <= date);
      const spoils = apps ? (brabo.findLast((m) => !m.watched) ?? brabo.at(-1))?.id : undefined;
      pushStory(w, story(date, { kind: 'loan-out', habitId: stay.habitId, clubId: stay.clubId, apps, goals, ...(brought ? { brought } : {}) }, {
        weight: 70, subjects: { clubs: ['brabo', stay.clubId], people: person ? [person.id] : [], habits: [stay.habitId] }, spoils,
      }));
      return false;
    });
    if (keep.length !== stays.length) w.save.globe = { ...globe, loanOuts: keep };
    return;
  }

  if (!o.manager) return;
  const busy = new Set(stays.map((stay) => unitOf(stay.habitId)));
  const ownTier = w.season.tierOf[OWN];
  const lower = Object.entries(w.season.tierOf).filter(([id, tier]) =>
    id !== OWN && id !== 'brabo' && ownTier < tier && !w.clubs.get(id)?.folded);
  if (!lower.length) return;

  const byClub = new Map<string, Person[]>();
  for (const p of w.people.values()) {
    if (!p.clubId || !availablePlayer(p)) continue;
    const squad = byClub.get(p.clubId) ?? [];
    squad.push(p);
    byClub.set(p.clubId, squad);
  }
  const candidates = [
    ...[...w.roster.values()].filter((p) => p.status === 'reserve' && !p.noLoan),
    ...w.squad.filter((y) => y.status === 'growing' && !y.noLoan).map((y) => ({
      ...y, unit: y.axis, overall: Math.min(100, Math.round(PROMOTED_START[y.potential] + (y.growth ?? 0))),
      best: PROMOTED_START[y.potential],
    })),
  ].sort((a, b) => b.overall - a.overall || a.id.localeCompare(b.id));

  const next = [...stays];
  for (const p of candidates) {
    if (busy.has(p.unit) || (p.loanFormUntil && p.loanFormUntil >= date)) continue;
    const real = p.realId ? w.people.get(p.realId) : undefined;
    if (real && (real.retired !== null || real.clubId !== 'brabo')) continue;
    const position = real?.position ?? POSITION[p.unit];
    const fit = lower.flatMap(([id, tier]) => {
      const ratings = (byClub.get(id) ?? []).filter((x) => x.position === position).map((x) => x.rating).sort((a, b) => b - a);
      const floor = ratings[REQUIRED[position] - 1] ?? 0;
      return floor < p.overall ? [{ id, tier, floor }] : [];
    }).sort((a, b) => a.floor - b.floor || a.tier - b.tier || a.id.localeCompare(b.id))[0];
    if (!fit) continue;

    const id = real?.id ?? `habit:${p.id}`;
    const previous = real ?? w.people.get(id);
    const person = previous
      ? { ...previous, clubs: previous.clubs.map((c) => ({ ...c })), habitId: p.id, former: undefined, rating: real?.rating ?? p.overall }
      : habitPerson(p, fit.id, date, globe.nations[p.id]);
    if (previous) changeClub(person, fit.id, date);
    w.people.set(id, person);
    byClub.set(fit.id, [...(byClub.get(fit.id) ?? []), person]);
    next.push({ habitId: p.id, personId: id, clubId: fit.id, from: date, until: addDays(date, 6),
      appsAtStart: person.total.apps, goalsAtStart: person.total.goals });
    busy.add(p.unit);
  }
  if (next.length !== stays.length) w.save.globe = { ...globe, loanOuts: next };
}
