import { db } from '../../db/db';
import { addDays, type DayKey } from '../../domain/dates';
import { STAFF, staffById } from '../content/staff';
import { clubById } from '../data/load';
import { playersOn } from '../players/catalogue';
import { PLACES } from '../players/places';
import { hashSeed } from '../rng';
import { chatDay } from '../story4/chat';
import { bestsOn, habitIndex } from '../story4/habits';
import { pickLeaders } from '../story4/leaders';
import { storylinesDay } from '../story4/storylines';
import { emptyPart4, type ChatLine, type Speaker } from '../story4/types';
import { staffLineFor, type StaffEvent } from '../tree/staffLines';
import { AXES, type AxisValues } from '../types';
import { pushStory, story } from '../world/stories';
import type { World } from './play';
import { OWN } from './season';
import { staffAtWork } from './tree';
import { waitingOf } from './waiting';

function indexForFold(w: World, date: DayKey) {
  const through = w.foldUntil ?? date;
  // Include habits whose first log falls later in the fold, before their roster row exists.
  const projected = playersOn(w.h, through).map((p) => ({ ...p, on: through }));
  return habitIndex(w.h, [...w.roster.values(), ...projected]);
}

export function reviewLeaders(w: World, date: DayKey, quiet = false): void {
  const part4 = { ...(w.save.part4 ?? emptyPart4()) };
  const logged = w.habitIndex ??= indexForFold(w, date);
  const { captain, leaders } = pickLeaders(w.roster.values(), logged, w.season.start, date);
  const old = part4.captain;
  const next = captain === undefined ? undefined : w.roster.get(captain);
  const leadersChanged = AXES.some((unit) => leaders[unit] !== part4.leaders?.[unit]);
  if (leadersChanged) part4.leaders = leaders;

  if (next?.id !== old?.id) {
    if (next) part4.captain = { id: next.id, unit: next.unit, since: date, season: w.season.id };
    else delete part4.captain;
  }
  w.save.part4 = part4;

  if (quiet) return;
  if (next && next.id !== old?.id) {
    const from = old && (w.roster.get(old.id)?.name ?? old.id);
    const weight = 70;
    pushStory(w, story(date, { kind: 'captain', habitId: next.id, unit: next.unit, ...(old && { from: old.id }) }, {
      weight, subjects: { clubs: [], people: [], habits: old ? [next.id, old.id] : [next.id] },
    }));
    w.news.push({
      id: `${date}:captain`, date, kind: 'club',
      text: from ? `${next.name} takes the armband from ${from}.` : `${next.name} takes the armband.`,
    });
    (w.chatEvents ??= []).push({ kind: 'captain', new: next.name, old: from, oldId: old?.id, weight, spoils: null });
  } else if (leadersChanged) {
    const names = Object.values(leaders).map((id) => w.roster.get(id)!.name);
    w.news.push({
      id: `${date}:leaders`, date, kind: 'club',
      text: names.length ? `The unit leaders are ${names.join(', ')}.` : 'There are no unit leaders this season.',
    });
  }
}

export function story4Night(w: World, date: DayKey, staff: StaffEvent[]): void {
  const part4 = w.save.part4 ?? emptyPart4();
  const players = [...w.roster.values()].filter((p) => p.status === 'squad' || p.status === 'reserve');
  const squad = players.filter((p) => p.status === 'squad');
  const fourNow = new Set(squad.map((p) => p.id));
  const fourth = {} as AxisValues;
  for (const unit of AXES) {
    const ratings = squad.filter((p) => p.unit === unit).map((p) => p.overall).sort((a, b) => b - a);
    fourth[unit] = ratings[PLACES - 1] ?? -Infinity;
  }

  const events = w.chatEvents?.splice(0) ?? [];
  for (const { date: storyDate, facts, weight, spoils } of w.stories) {
    if (storyDate !== date) continue;
    if (facts.kind === 'mentor') {
      const mentor = w.people.get(facts.mentorId);
      const player = w.roster.get(facts.habitId);
      if (mentor && player) events.push({ kind: 'mentor', mentor: mentor.name, name: player.name, done: facts.done, weight, spoils });
    }
    if (facts.kind === 'goals') {
      const person = w.people.get(facts.personId);
      if (person?.habitId && person.former) {
        events.push({ kind: 'former-goal', name: person.name, club: clubById(facts.clubId).name, weight, spoils: null });
      }
    }
  }

  const { lines, beats } = storylinesDay(part4.lines, {
    date, players, fourth, fourNow, fourBefore: new Set(part4.four),
    logged: w.habitIndex ??= indexForFold(w, date),
    bests: bestsOn(w.h, players, date),
  });
  for (const beat of beats) {
    const { habitId, line, beat: step, n, weight } = beat;
    pushStory(w, story(date, { kind: 'storyline', habitId, line, beat: step, n }, {
      weight, subjects: { clubs: [], people: [], habits: [habitId] },
    }));
    events.push({ kind: 'beat', beat, name: w.roster.get(habitId)!.name, weight, spoils: null });
  }

  const report = staff.length ? staffLineFor(staff, date) : undefined;
  const reporter = report && staffById(report.id.slice(`${date}:staff:`.length));
  if (report && reporter) {
    // Waiting and stored matches share the same id, including in a double-header.
    const pending = waitingOf(w.save).find((p) => p.date === date);
    events.push({
      kind: 'staff', id: reporter.id, name: reporter.name, role: reporter.name, text: report.text,
      weight: 50, spoils: pending?.id ?? null,
    });
  }

  const chatted = new Set(part4.chatted);
  const yesterday = addDays(date, -1);
  for (const matches of [w.past, w.matches]) {
    for (const match of matches) {
      if (match.date < yesterday || match.date > date || chatted.has(match.id)) continue;
      if (match.home !== OWN && match.away !== OWN) continue;
      events.push({
        kind: 'match', matchId: match.id, opp: clubById(match.opp).name,
        score: match.braboHome ? match.score : [match.score[1], match.score[0]], result: match.result, comp: match.comp,
        weight: match.derby || match.comp !== 'league' ? 80 : 60, spoils: match.id,
      });
      chatted.add(match.id);
    }
  }
  w.save.part4 = { ...part4, lines, four: [...fourNow], chatted: [...chatted].slice(-20) };
  if (!events.length) return;

  const armband = part4.captain && w.roster.get(part4.captain.id);
  const teammates = squad.map((p): Speaker => ({ role: 'habit', name: p.name, ref: p.id }));
  const atWork = STAFF.filter(({ id }) => staffAtWork(w.save, id))
    .map(({ id, name }): Speaker => ({ role: 'staff', name, ref: id }));
  w.chat.push(...chatDay(events, {
    date, season: w.season.id, seed: hashSeed('chat', date),
    used: [...w.chatUsed, ...w.chat.map(({ lineId, date }) => ({ id: lineId, date }))],
    cast: {
      teammates, staff: atWork,
      captain: armband && { role: 'captain', name: armband.name, ref: armband.id },
    },
  }));
}

export function visibleChat(lines: ChatLine[], watched: (id: string) => boolean): ChatLine[] {
  return lines.filter((line) => line.spoils === null || watched(line.spoils));
}

export async function loadChat({ since }: { since?: DayKey } = {}): Promise<ChatLine[]> {
  return db.transaction('r', [db.fbChat, db.fbMatches], async () => {
    const rows = since ? db.fbChat.where('date').aboveOrEqual(since) : db.fbChat.orderBy('date');
    const lines = await rows.reverse().toArray();
    const ids = [...new Set(lines.flatMap(({ spoils }) => spoils === null ? [] : [spoils]))];
    const watched = new Set((await db.fbMatches.bulkGet(ids))
      .flatMap((match) => match?.watched === true ? [match.id] : []));
    return visibleChat(lines, (id) => watched.has(id))
      .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  });
}

export async function pruneChat(season: number): Promise<void> {
  await db.fbChat.where('season').below(season - 1).delete();
}
