import { db } from '../../db/db';
import { addDays, dayRange, weekStart, type DayKey } from '../../domain/dates';
import { fmtDayMonthFrom } from '../../domain/format';
import { STAFF, staffById } from '../content/staff';
import { clubById } from '../data/load';
import { playersOn } from '../players/catalogue';
import { PLACES } from '../players/places';
import { monthName, type MonthData } from '../pyramid/oldSelves';
import { hashSeed } from '../rng';
import { chatDay } from '../story4/chat';
import { habitEras, type HabitWeek } from '../story4/eras';
import { foundingOn } from '../story4/founding';
import { bestsOn, habitIndex } from '../story4/habits';
import { pickLeaders } from '../story4/leaders';
import { legendMark, legendStart, sessionsFor } from '../story4/legends';
import { braboScore, callbackLine, isMemoryRival, meetingOrder, rivalMemory } from '../story4/memory';
import { storylinesDay } from '../story4/storylines';
import { emptyPart4, type ChatLine, type Part4State, type Speaker } from '../story4/types';
import { staffLineFor, type StaffEvent } from '../tree/staffLines';
import { AXES, type AxisValues } from '../types';
import { pushStory, story } from '../world/stories';
import type { World } from './play';
import { OWN } from './season';
import { awardCard, staffAtWork } from './tree';
import { waitingOf } from './waiting';

function indexForFold(w: World, date: DayKey) {
  if (w.habitIndex) return w.habitIndex;
  const through = w.foldUntil ?? date;
  // Include habits whose first log falls later in the fold, before their roster row exists.
  const projected = playersOn(w.h, through).map((p) => ({ ...p, on: through }));
  return w.habitIndex = habitIndex(w.h, [...w.roster.values(), ...projected]);
}

const ERA_HISTORY_WEEKS = 104;

function reviewHabitEras(w: World, date: DayKey, part4: Part4State): void {
  const squad = [...w.roster.values()].filter((p) => p.status === 'squad');
  const means: Partial<AxisValues> = {};
  for (const unit of AXES) {
    const players = squad.filter((p) => p.unit === unit);
    if (players.length) means[unit] = players.reduce((sum, p) => sum + p.overall, 0) / players.length;
  }
  const snapshots = new Map(part4.unitWeeks.map((snapshot) => [snapshot.week, snapshot.means]));
  snapshots.set(date, means);
  part4.unitWeeks = [...snapshots].slice(-ERA_HISTORY_WEEKS).map(([week, means]) => ({ week, means }));

  const logged = indexForFold(w, date);
  const roster = [...w.roster.keys()];
  const weeks: HabitWeek[] = [];
  // Monday starts a new week. Its partial activity cannot confirm a habit change.
  for (let i = ERA_HISTORY_WEEKS; i > 0; i--) {
    const week = addDays(date, -i * 7);
    const days = dayRange(week, addDays(week, 6));
    const active = new Set<string>();
    for (const id of roster) {
      const dates = logged.get(id);
      if (dates && days.filter((day) => dates.has(day)).length >= 2) active.add(id);
    }
    weeks.push({ week, active, means: snapshots.get(week) });
  }

  const recorded = new Set(part4.eras.map(({ id }) => id));
  for (const era of habitEras(weeks, (id) => w.roster.get(id)?.name ?? id)) {
    const { id, name, from, to, best } = era;
    if (recorded.has(id)) continue;
    part4.eras.push(era);
    // An era that ended before part 4 switched on goes into the book quietly: no flood of old news on the first Monday.
    if (w.save.switch4 && to < w.save.switch4.on) continue;
    pushStory(w, story(date, { kind: 'era', era: 'habit', name, from, to }, {
      weight: 65, subjects: { clubs: [], people: [], habits: best },
    }));
    w.news.push({
      id: `${date}:habit-era:${id}`, date, kind: 'club',
      text: `${name} (${fmtDayMonthFrom(from, date)} to ${fmtDayMonthFrom(to, date)}) is in the history book.`,
    });
    (w.chatEvents ??= []).push({ kind: 'era', name, weight: 55, spoils: null });
  }
}

export function reviewLeaders(w: World, date: DayKey, quiet = false): void {
  const part4 = structuredClone(w.save.part4 ?? emptyPart4());
  const logged = indexForFold(w, date);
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
    // The armband follows the new captain by default. The owner can still change it: a change made during the fold wins in saveWorld.
    w.save.captain = next.unit;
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

export function markLegends4(w: World, date: DayKey): void {
  const { switch4, founded } = w.save;
  if (!switch4 || date < switch4.on) return;
  const part4 = structuredClone(w.save.part4 ?? emptyPart4());
  const logged = indexForFold(w, date);
  const near = [...part4.near];
  const honours = [...part4.honours];
  const sessions: Record<string, number> = {};

  for (const p of w.roster.values()) {
    let earned = p.clubLegend;
    if (!earned && (p.status === 'squad' || p.status === 'reserve')) {
      const dates = logged.get(p.id);
      const count = !p.realId && dates ? sessionsFor(dates, legendStart(p, founded), date) : 0;
      if (!p.realId) sessions[p.id] = count;
      const mark = legendMark(p, { today: date, founded, sessions: count });
      if (mark.why) {
        earned = { on: date, why: mark.why };
        w.roster.set(p.id, { ...p, clubLegend: earned });
      } else if (mark.progress >= 0.9 && !near.includes(p.id)) {
        near.push(p.id);
        (w.chatEvents ??= []).push({ kind: 'near-legend', name: p.name, what: mark.label, weight: 45, spoils: null });
      }
    }

    if (earned?.on !== date || honours.some(({ id }) => id === p.id)) continue;
    const { why } = earned;
    const real = Boolean(p.realId);
    const weight = 95;
    pushStory(w, story(date, { kind: 'legend', subject: p.id, real, why }, {
      weight, subjects: { clubs: [], people: p.realId ? [p.realId] : [], habits: [p.id] },
    }));
    (w.chatEvents ??= []).push({ kind: 'legend', id: p.id, name: p.name, real, weight, spoils: null });
    awardCard(w, date, 'legend', `A Legend card for ${p.name}`, p.id);
    honours.push({ id: p.id, name: p.name, real, on: date, why });
  }
  w.save.part4 = { ...part4, honours, near, sessions };
}

export function story4Night(w: World, date: DayKey, staff: StaffEvent[], months: MonthData[] = []): void {
  const part4 = structuredClone(w.save.part4 ?? emptyPart4());
  if (date === weekStart(date)) reviewHabitEras(w, date, part4);
  const oldSelf = foundingOn(date, months, part4.founded);
  if (oldSelf?.month) {
    const { month, name, rating } = oldSelf;
    const weight = 60;
    part4.founded.push(month);
    w.news.push({
      id: `${date}:founded:${month}`, date, kind: 'club',
      text: `${name} are founded: a month of your nights, rated ${rating}. They join a division at the season's turn.`,
    });
    pushStory(w, story(date, { kind: 'old-self', month }, { weight, subjects: { clubs: [], people: [], habits: [] } }));
    (w.chatEvents ??= []).push({ kind: 'old-self', month: monthName(month).split(' ')[0], weight, spoils: null });
  }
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
        events.push({ kind: 'former-goal', name: person.name, club: clubById(facts.clubId).name, weight, spoils });
      }
    }
  }

  const { lines, beats } = storylinesDay(part4.lines, {
    date, players, fourth, fourNow, fourBefore: new Set(part4.four),
    logged: indexForFold(w, date),
    bests: bestsOn(w.h, players, date),
  });
  for (const beat of beats) {
    const { habitId, line, beat: step, n, weight } = beat;
    pushStory(w, story(date, { kind: 'storyline', habitId, line, beat: step, n }, {
      weight, subjects: { clubs: [], people: [], habits: [habitId] },
    }));
    const who = w.roster.get(habitId)!;
    events.push({ kind: 'beat', beat, name: who.name, ...(who.realId && { signing: true }), weight, spoils: null });
  }

  const report = staff.length ? staffLineFor(staff, date) : undefined;
  const reporter = report && staffById(report.id.slice(`${date}:staff:`.length));
  if (report && reporter) {
    // The night's Brabo match that is still unseen (the last on a double-header), stored or waiting: the line hides with it.
    const unseen = w.matches.filter((m) => m.date === date && (m.home === OWN || m.away === OWN) && m.watched !== true).at(-1)
      ?? waitingOf(w.save).filter((p) => p.date === date).at(-1);
    events.push({
      kind: 'staff', id: reporter.id, name: reporter.name, role: reporter.name, text: report.text,
      weight: 50, spoils: unseen?.id ?? null,
    });
  }

  const chatted = new Set(part4.chatted);
  // A match watched a few days late is stored later, with its own date: look back a week.
  const since = addDays(date, -7);
  const matches = [...w.past, ...w.matches];
  for (const match of matches) {
    if (match.date < since || match.date > date || chatted.has(match.id)) continue;
    if (match.home !== OWN && match.away !== OWN) continue;
    const callback = isMemoryRival(w.save, match.opp) ? callbackLine(rivalMemory(
      matches.filter((m) => m.id !== match.id && meetingOrder(m, match) < 0), match.opp,
    )) : undefined;
    events.push({
      kind: 'match', matchId: match.id, opp: clubById(match.opp).name,
      score: braboScore(match), result: match.result, comp: match.comp,
      weight: match.derby || match.comp !== 'league' ? 80 : 60, spoils: match.id, callback,
    });
    chatted.add(match.id);
  }
  w.save.part4 = { ...part4, lines, four: [...fourNow], chatted: [...chatted].slice(-60) };
  if (!events.length) return;

  const armband = part4.captain && w.roster.get(part4.captain.id);
  const teammates = squad.map((p): Speaker => ({ role: p.realId ? 'signing' : 'habit', name: p.name, ref: p.id }));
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
