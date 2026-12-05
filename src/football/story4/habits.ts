import { addDays, type DayKey } from '../../domain/dates';
import { dayRecords } from '../../domain/dayRecords';
import { BIG_DAY, LONG_WALK_KM } from '../players/catalogue';
import type { FbPlayer, PlayerKind } from '../players/types';
import type { Health } from '../store/gather';

function add(index: Map<string, Set<DayKey>>, key: string, date: DayKey) {
  let dates = index.get(key);
  if (!dates) index.set(key, dates = new Set());
  dates.add(date);
}

type HabitSource = Pick<FbPlayer, 'id' | 'kind' | 'ref' | 'refs' | 'on'>;

const refsOf = (p: HabitSource) => p.refs ?? (p.ref ? [p.ref] : []);

/** Iteration covers the observed history. Membership also covers the unbounded tail of an active route. */
class RouteDates extends Set<DayKey> {
  constructor(dates: Iterable<DayKey>, private from: DayKey, private sick: ReadonlySet<DayKey>) {
    super(dates);
  }

  override has(date: DayKey): boolean {
    return super.has(date) || (date >= this.from && !this.sick.has(date));
  }
}

export function habitIndex(h: Health, players: Iterable<HabitSource>): Map<string, Set<DayKey>> {
  const exercises = new Map<string, Set<DayKey>>();
  const habits = new Map<string, Set<DayKey>>();
  const meals = new Map<string, Set<DayKey>>();
  const kinds = new Map<PlayerKind, Set<DayKey>>();
  const sick = new Set<DayKey>();
  let latest: DayKey = '';
  const observe = (date: DayKey) => { if (date > latest) latest = date; };
  const notSick = (date: DayKey) => h.days.get(date)?.status !== 'sick';

  for (const { date, exerciseId } of h.sets) {
    observe(date);
    if (notSick(date)) add(exercises, exerciseId, date);
  }

  const checklistIds = new Set<string>();
  const slots = new Map<string, string>();
  for (const item of h.settings.checklist ?? []) {
    if (checklistIds.has(item.id)) continue;
    checklistIds.add(item.id);
    item.slots.forEach((_, n) => slots.set(`${item.id}:${n}`, item.id));
  }
  for (const [date, day] of h.days) {
    observe(date);
    if (day.status === 'sick') {
      sick.add(date);
      continue;
    }
    if (day.steps != null && !day.stepsEstimated) {
      add(kinds, 'steps', date);
      if (day.steps >= BIG_DAY) add(kinds, 'big-days', date);
    }
    if (day.weightKg != null) add(kinds, 'weigh-in', date);
    if (day.sleep) add(kinds, 'hours', date);
    if (day.sleep?.rested != null) add(kinds, 'rested', date);
    for (const [slot, tick] of Object.entries(day.ticks ?? {})) {
      const ref = slots.get(slot);
      if (ref !== undefined && tick != null) add(habits, ref, date);
    }
  }
  for (const { date, km } of h.walks) {
    observe(date);
    if (km >= LONG_WALK_KM && notSick(date)) add(kinds, 'long-walk', date);
  }
  for (const { date, waist } of h.measures) {
    observe(date);
    if (waist != null && notSick(date)) add(kinds, 'waist', date);
  }
  for (const [date, totals] of h.kcal) {
    observe(date);
    if (totals.n > 0 && notSick(date)) add(kinds, 'calories', date);
  }
  for (const [date, totals] of h.meals) {
    observe(date);
    if (!notSick(date)) continue;
    for (const [meal, total] of Object.entries(totals)) if (total) add(meals, meal, date);
  }

  const roster = [...players];
  for (const p of roster) observe(p.on);
  const routeDays = new Set<DayKey>();
  let activeFrom: DayKey | undefined;
  if (roster.some((p) => p.kind === 'route-walker')) {
    for (const route of h.routes) {
      for (const { from, to } of route.spans) {
        observe(to || from);
        if (!to) {
          if (activeFrom === undefined || from < activeFrom) activeFrom = from;
          continue;
        }
        for (let date = from; date <= to; date = addDays(date, 1)) {
          if (!sick.has(date)) routeDays.add(date);
        }
      }
    }
    if (activeFrom !== undefined) {
      for (let date = activeFrom; date <= latest; date = addDays(date, 1)) {
        if (!sick.has(date)) routeDays.add(date);
      }
    }
  }

  const byPlayer = new Map<string, Set<DayKey>>();
  for (const p of roster) {
    let dates: Iterable<DayKey> | undefined;
    switch (p.kind) {
      case 'exercise':
        dates = refsOf(p).flatMap((ref) => [...(exercises.get(ref) ?? [])]);
        break;
      case 'habit': dates = p.ref === undefined ? undefined : habits.get(p.ref); break;
      case 'meal': dates = p.ref ? meals.get(p.ref) : undefined; break;
      case 'commuter': dates = kinds.get('steps'); break;
      case 'trend': dates = kinds.get('weigh-in'); break;
      case 'protein': dates = kinds.get('calories'); break;
      case 'bedtime': dates = kinds.get('hours'); break;
      case 'route-walker':
        byPlayer.set(p.id, activeFrom === undefined ? new Set(routeDays) : new RouteDates(routeDays, activeFrom, sick));
        continue;
      default: dates = kinds.get(p.kind);
    }
    byPlayer.set(p.id, new Set(dates));
  }
  return byPlayer;
}

const stepKinds = new Set<PlayerKind>(['steps', 'big-days']);
const sleepKinds = new Set<PlayerKind>(['hours', 'bedtime', 'rested']);

function proteinBest(h: Health, date: DayKey): boolean {
  const today = h.kcal.get(date);
  if (!today || today.n <= 0) return false;
  let earlier = -Infinity;
  for (const [d, total] of h.kcal) {
    if (d < date && total.n > 0) earlier = Math.max(earlier, Math.round(total.protein));
  }
  return earlier !== -Infinity && Math.round(today.protein) > earlier;
}

export function bestsOn(h: Health, players: Iterable<FbPlayer>, date: DayKey): Set<string> {
  const roster = [...players];
  const today = h.days.get(date);
  const checkSteps = today?.steps !== undefined && roster.some((p) => stepKinds.has(p.kind));
  const checkSleep = today?.sleep && roster.some((p) => sleepKinds.has(p.kind));
  const records = checkSteps || checkSleep ? dayRecords(date, [...h.days.values()], [], []) : [];
  const steps = checkSteps && records.some((r) => r.kind === 'steps');
  const sleep = checkSleep && records.some((r) => r.kind === 'sleep');
  const protein = roster.some((p) => p.kind === 'protein') && proteinBest(h, date);
  const exercises = new Set<string>();
  if (roster.some((p) => p.kind === 'exercise')) {
    for (const s of h.sets) {
      if (s.date === date && s.mark === '!!' && !s.skipped) exercises.add(s.exerciseId);
    }
  }
  return new Set(roster.filter((p) =>
    (p.kind === 'exercise' && refsOf(p).some((ref) => exercises.has(ref)))
    || (steps && stepKinds.has(p.kind))
    || (sleep && sleepKinds.has(p.kind))
    || (protein && p.kind === 'protein'),
  ).map((p) => p.id));
}
