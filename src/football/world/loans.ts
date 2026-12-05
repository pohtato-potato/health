import { addDays, daysBetween, type DayKey } from '../../domain/dates';
import { peopleSnapshot } from '../data/people';
import { LOAN_MENTOR } from '../globe/loans';
import type { LoanStay } from '../globe/types';
import { feeFactor } from '../market/market';
import { cardAfter, firstCard } from '../players/cards';
import { placesOf, PLACES } from '../players/places';
import type { FbPlayer, Unit } from '../players/types';
import { hashSeed } from '../rng';
import type { Roster } from '../store/players';
import type { World } from '../store/play';
import { scoutedIds } from '../store/scouts';
import { OWN } from '../store/season';
import { AXES, clamp } from '../types';
import { loanOutIds } from './former';
import { changeClub } from './people';
import { pushStory, story } from './stories';
import { ageAt } from './time';
import type { Person, Position } from './types';

const UNITS: Record<Position, [Unit, Unit]> = {
  FW: ['Pace', 'Power'], MF: ['Fuel', 'Routine'], DF: ['Rest', 'Shape'], GK: ['Rest', 'Shape'],
};

export function unitFor(position: Position, need: (u: Unit) => number): Unit {
  const [a, b] = UNITS[position];
  return need(b) > need(a) ? b : a;
}

export function unitNeed(roster: Roster): (u: Unit) => number {
  const squad = [...roster.values()].filter((p) => p.status === 'squad').sort((a, b) => b.overall - a.overall);
  return (u) => 100 - (squad.filter((p) => p.unit === u)[PLACES - 1]?.overall ?? 0);
}

export function canLoan(p: Person): p is Person & { clubId: string; position: Position } {
  return Boolean(p.clubId && p.clubId !== OWN && p.clubId !== 'brabo'
    && (p.kind === 'player' || p.kind === 'youth') && !p.habitId && p.position && p.retired === null && !p.onLoanAt);
}

export const UNATTACHED = 'unattached';
export function loanSource(p: Person): string | undefined {
  if (canLoan(p)) return p.clubId;
  if (p.clubId === null && p.known && (p.kind === 'youth' || p.kind === 'free')
    && p.position && !p.habitId && p.retired === null && !p.onLoanAt) return UNATTACHED;
}

export function weeklyLoanList(people: Iterable<Person>, roster: Roster, o: { date: DayKey; seed: number; scouted: string[] }): string[] {
  const need = unitNeed(roster);
  const weakest = AXES.reduce((a, b) => need(b) > need(a) ? b : a);
  const fits = [...people].filter((p) => p.position && loanSource(p) && UNITS[p.position].includes(weakest));
  const byId = new Map(fits.map((p) => [p.id, p]));
  const scouted = [...new Set(o.scouted)].filter((id) => byId.has(id));
  const ranked = fits.filter((p) => !scouted.includes(p.id)).map((p) => ({
    id: p.id, draw: hashSeed(String(o.seed), o.date, p.id),
  })).sort((a, b) => a.draw - b.draw || a.id.localeCompare(b.id));
  const ids = [...scouted, ...ranked.map((p) => p.id)];
  const list = ids.slice(0, 3);
  const upgrade = (id: string) => byId.get(id)!.rating > 100 - need(weakest);
  if (!list.some(upgrade)) {
    const better = ids.find(upgrade);
    if (better) list[list.length - 1] = better;
  }
  return list;
}

export function menteeOf(roster: Roster, unit: Unit): string {
  const squad = [...roster.values()].filter((p) => p.status === 'squad' && p.unit === unit && !p.realId);
  squad.sort((a, b) => a.overall - b.overall || a.id.localeCompare(b.id));
  return squad[0]?.id ?? '';
}

export function startWorldLoan(w: World, stay: LoanStay, date: DayKey): boolean {
  const p = w.people.get(stay.loan);
  const source = p && loanSource(p);
  if (!stay.world || stay.world.started || date < stay.from || date > stay.until || !p?.position || !source) return false;
  const unit = unitFor(p.position, unitNeed(w.roster));
  const mentee = menteeOf(w.roster, unit);
  stay.unit = unit;
  stay.club = source;
  stay.world = { ...stay.world, name: p.name, rating: p.rating, mentee, menteeName: w.roster.get(mentee)?.name, started: true };
  w.people.set(p.id, { ...p, onLoanAt: 'brabo' });
  pushStory(w, story(date, {
    kind: 'loan-in', personId: p.id, from: source, unit, menteeHabit: mentee, days: daysBetween(stay.from, stay.until) + 1,
  }, {
    weight: 50, subjects: { clubs: p.clubId ? ['brabo', p.clubId] : ['brabo'], people: [p.id], habits: mentee ? [mentee] : [] },
  }));
  w.news.push({ id: `${date}:loan-in:${stay.key}`, date, kind: 'club', parcel: 'squad', clubId: p.clubId ?? undefined,
    text: `${p.name} joins on loan for ${daysBetween(stay.from, stay.until) + 1} days.` });
  return true;
}

export function mentorDay(w: World, stay: LoanStay, date: DayKey, done: (mentee: FbPlayer) => boolean): number {
  const loan = stay.world;
  const mentee = loan && w.roster.get(loan.mentee);
  if (!loan || !mentee || mentee.status === 'left' || date < stay.from || date > stay.until || !done(mentee)) return 1;
  if (!loan.done.includes(date)) {
    loan.done = [...loan.done, date];
    pushStory(w, story(date, {
      kind: 'mentor', mentorId: stay.loan, habitId: mentee.id, day: daysBetween(stay.from, date) + 1, done: true,
    }, {
      weight: 30, subjects: { clubs: ['brabo'], people: [stay.loan], habits: [mentee.id] },
    }));
  }
  return LOAN_MENTOR;
}

export function endLoan(w: World, stay: LoanStay, date: DayKey): void {
  const loan = stay.world;
  const p = w.people.get(stay.loan);
  if (!loan?.started || loan.ended || !p || p.onLoanAt !== 'brabo' || date <= stay.until) return;
  stay.world = { ...loan, ended: true };
  const back = { ...p };
  delete back.onLoanAt;
  w.people.set(p.id, back);
  const mentee = w.roster.get(loan.mentee);
  if (loan.done.length < 5 || !mentee) return;
  w.roster = new Map(w.roster);
  w.roster.set(mentee.id, { ...mentee, mentorGain: (mentee.mentorGain ?? 0) + 1, overall: Math.min(100, mentee.overall + 1) });
  pushStory(w, story(date, { kind: 'breakthrough', habitId: mentee.id, mentorId: p.id, gain: '+1' }, {
    weight: 60, subjects: { clubs: ['brabo'], people: [p.id], habits: [mentee.id] },
  }));
}

/** Fold arrivals and returns before the new logging day is shown. */
export function rollWorldLoans(w: World, date: DayKey): void {
  const globe = w.save.globe;
  if (!globe) return;
  const loans = globe.loans.flatMap((stay) => {
    const loan = stay.world;
    if (!loan || date < stay.from || loan.ended) return [stay];
    if (w.people.get(stay.loan)?.retired != null) return [];
    if (loan.started && date <= stay.until) return [stay];
    const next = { ...stay, world: { ...loan } };
    if (loan.started) {
      endLoan(w, next, addDays(stay.until, 1));
      return [next];
    }
    return startWorldLoan(w, next, date) ? [next] : [];
  });
  w.save.globe = { ...globe, loans };
}

export function refreshWeeklyLoans(w: Pick<World, 'save' | 'people' | 'roster'>, date: DayKey): void {
  const on = w.save.switch3a?.on;
  if (!on || date < on) return;
  const week = addDays(on, Math.floor(daysBetween(on, date) / 7) * 7);
  if (w.save.weeklyLoans?.date === week) return;
  w.save.weeklyLoans = {
    date: week,
    ids: weeklyLoanList(w.people.values(), w.roster, { date: week, seed: hashSeed('weekly-loans', w.save.founded), scouted: scoutedIds(w.save, date) }),
  };
}

export function signingFee(p: Person, opinion: number, age = ageAt(p, 0, p.clubs[0]?.from ?? peopleSnapshot.taken)): number {
  const fee = (p.rating * 0.03 + Math.max(0, 40 - age) * 0.06) * feeFactor(opinion);
  return Math.round(fee * 1000) / 1000;
}

export function endedLoans(stays: LoanStay[], date: DayKey): LoanStay[] {
  const latest = new Map<string, LoanStay>();
  for (const stay of stays) {
    if (!stay.world?.ended || stay.until >= date || date > addDays(stay.until, 7)
      || (latest.get(stay.loan)?.until ?? '') >= stay.until) continue;
    latest.set(stay.loan, stay);
  }
  return [...latest.values()];
}

type SigningWorld = Pick<World, 'save' | 'people' | 'roster' | 'stories' | 'news' | 'squad'>;

export function signForGood(w: SigningWorld, personId: string, date: DayKey, fee?: number): FbPlayer {
  const person = w.people.get(personId);
  const stay = endedLoans(w.save.globe?.loans ?? [], date).find((s) => s.loan === personId);
  if (!person || !canLoan(person) || !stay?.world) throw new Error('This player is unavailable to sign.');
  const unit = stay.unit;
  const tiedHabit = stay.world.mentee || menteeOf(w.roster, unit);
  const overall = clamp(person.rating, 1, 100);
  const player: FbPlayer = {
    id: `real:${person.id}`, realId: person.id, tiedHabit: tiedHabit || undefined,
    kind: 'real', name: person.name, art: 'crest', unit, overall, on: date, signed: date, status: 'squad',
    ...firstCard(overall, date), apps: 0, goals: 0, saves: 0, seasons: [], limitBreaks: [],
  };
  const signed = { ...person, kind: 'player' as const, clubs: person.clubs.map((entry) => ({ ...entry })) };
  changeClub(signed, 'brabo', date);
  w.people.set(personId, signed);
  const next = new Map(w.roster).set(player.id, player);
  const places = placesOf(next, w.squad, date, loanOutIds(w.save, date));
  w.roster = places.roster;
  pushStory(w, story(date, { kind: 'signed', personId, habitId: tiedHabit, fee: fee ?? signingFee(person, 0) }, {
    weight: 70, subjects: { clubs: ['brabo', person.clubId], people: [personId], habits: tiedHabit ? [tiedHabit] : [] },
  }));
  w.news.push(...places.news, { id: `${date}:signed:${personId}`, date, kind: 'club', parcel: 'squad', clubId: person.clubId,
    text: `${person.name} signs for Brabo United.` });
  return w.roster.get(player.id)!;
}

export function retieRealPlayers(w: Pick<World, 'roster' | 'stories'>, date: DayKey, logged: (p: FbPlayer, day: DayKey) => boolean): void {
  const roster = [...w.roster.values()];
  for (const real of roster) {
    if (!real.realId || real.status === 'left') continue;
    const former = real.tiedHabit && w.roster.get(real.tiedHabit);
    if (former && former.status !== 'left' && !former.realId && former.unit === real.unit) continue;
    const candidates = roster.filter((p) => p.unit === real.unit && !p.realId && (p.status === 'squad' || p.status === 'reserve'));
    const ranked = candidates.map((p) => {
      let days = 0;
      for (let offset = 0; offset < 28; offset++) if (logged(p, addDays(date, -offset))) days++;
      return { id: p.id, days };
    }).sort((a, b) => b.days - a.days || a.id.localeCompare(b.id));
    const tiedHabit = ranked[0]?.id;
    if (tiedHabit === real.tiedHabit) continue;
    w.roster.set(real.id, { ...real, tiedHabit });
    pushStory(w, story(date, { kind: 're-tied', personId: real.realId, habitId: tiedHabit ?? '', from: real.tiedHabit }, {
      weight: 40, subjects: { clubs: ['brabo'], people: [real.realId], habits: tiedHabit ? [tiedHabit] : [] },
    }));
  }
}

/** Season turns update the world person, then the club's copy of his rating and retirement. */
export function refreshRealPlayers(w: Pick<World, 'save' | 'people' | 'roster' | 'squad' | 'news'>, date: DayKey): void {
  for (const p of w.roster.values()) {
    if (!p.realId || p.status === 'left') continue;
    const person = w.people.get(p.realId);
    if (!person) continue;
    const overall = clamp(person.rating, 1, 100);
    w.roster.set(p.id, person.retired === null
      ? { ...p, overall, on: date, ...cardAfter(p, overall, date, true, { signed: p.signed }) }
      : { ...p, status: 'left', leftOn: date, on: date });
  }
  const places = placesOf(w.roster, w.squad, date, loanOutIds(w.save, date));
  w.roster = places.roster;
  w.news.push(...places.news);
}
