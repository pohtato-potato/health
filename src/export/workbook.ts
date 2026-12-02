import { addDays, dayRange, weekStart, type DayKey, dayOfLogging } from '../domain/dates';
import { fmtTime } from '../domain/format';
import { findExercise, isPlaceholder, targetText } from '../domain/plan';
import { ringsFor, sleepMinutes, targetsOn, totalsFor } from '../domain/rings';
import { weightTrend } from '../domain/streaks';
import { stepStreakOf, targetsAt, trainingWeeksOf } from '../domain/occasions';
import type { Day, Food, FoodEntry, Measurement, SetEntry, Settings, TrackValue, TrainingSession, RouteRun } from '../domain/types';
import { kmFromSteps, positionAt } from '../domain/walk';
import { routeById } from '../walk/catalogue';
import { finishedOn, routeKm, runState, stepsByDay } from '../walk/runs';
import type { Cell, Sheet } from './xlsx';
import { slotStatus } from '../domain/checklist';
import { entryTime } from '../domain/foods';
import { dayFoodLabel, foodDaysFor, type FoodBasis } from '../domain/logged';
import { placeFor } from '../domain/places';
import { checklistSlots } from '../state/derived';
import { whtrWaists } from '../domain/benchmark';
import { loggedLater } from '../domain/trainingChecks';
import { coachTags, countsAsKg, skipLabel } from '../domain/gym';
import { cutShort, HALF_TEXT } from '../domain/deload';
import type { BodyEntry } from '../domain/types';
import { CARDIO_NAMES, type CardioEntry } from '../domain/cardio';

export interface ExportData {
  settings: Settings;
  days: Day[];
  foods: Food[];
  entries: FoodEntry[];
  sessions: TrainingSession[];
  sets: SetEntry[];
  measurements: Measurement[];
  trackValues?: TrackValue[];
  /** Challenges and expeditions joined. */
  routes?: RouteRun[];
  /** Football matches, one row each, opponent names already resolved. */
  matches?: MatchRow[];
  /** The body log: pain, strain, soreness and tightness. */
  body?: BodyEntry[];
  /** Treadmill, walks and other cardio, one row each. */
  cardio?: CardioEntry[];
}
export interface MatchRow { date: DayKey; season: number; round: string; competition: string; opponent: string; homeAway: 'Home' | 'Away' | 'Neutral'; score: string; result: string; values: Record<'Pace' | 'Power' | 'Fuel' | 'Rest' | 'Routine' | 'Shape', number> }
export const MATCH_HEADERS = ['Date', 'Season', 'Matchday', 'Competition', 'Opponent', 'Home/Away', 'Score', 'Result', 'Pace', 'Power', 'Fuel', 'Rest', 'Routine', 'Shape'];

const measuredSteps = (day: Day | undefined) => (day?.stepsEstimated ? undefined : day?.steps);
const r1 = (n: number | undefined | null) => (n === undefined || n === null ? null : Math.round(n * 10) / 10);
const r2 = (n: number | undefined | null) => (n === undefined || n === null ? null : Math.round(n * 100) / 100);

/** Every log as its own sheet, one row per day, entry or set, for Claude or a spreadsheet. */
export function workbookSheets(d: ExportData, now = new Date()): Sheet[] {
  const today = dayOfLogging(now.getTime());
  const s = d.settings;
  const done = d.sessions.filter((x) => x.status === 'done').sort((a, b) => a.startedAt - b.startedAt);
  const byDay = new Map(d.days.map((x) => [x.date, x]));
  const entriesByDay = new Map<DayKey, FoodEntry[]>();
  for (const e of d.entries) entriesByDay.set(e.date, [...(entriesByDay.get(e.date) ?? []), e]);
  const weighIns = d.days.filter((x) => x.weightKg !== undefined).map((x) => ({ date: x.date, kg: x.weightKg! }));
  const trend = new Map(weightTrend(weighIns).map((p) => [p.date, p.trend]));
  const allDates = [...new Set([...d.days.map((x) => x.date), ...d.entries.map((e) => e.date), ...done.map((x) => x.date)])].sort();
  const first = allDates[0];
  const dates = first ? dayRange(first, today > allDates[allDates.length - 1] ? today : allDates[allDates.length - 1]) : [];
  // Columns for every slot an item has ever had; each day counts only the slots scheduled on it, so a finished course drops out.
  const slots = [...new Set(s.checklist.filter((i) => i.active).flatMap((i) => [i.slots, ...(i.med?.courses ?? []).map((c) => c.slots)].flatMap((sl) => (sl.length ? sl : ['Daily']).map((_, n) => `${i.id}:${n}`))))];
  const slotsOn = (date: DayKey) => checklistSlots(s, date).map((x) => x.key);
  const plan = s.plan;

  // Daily
  const daily: Cell[][] = [
    [
      'date',
      'weight_kg',
      'trend_kg',
      'steps',
      'steps_final',
      'water_ml',
      'asleep',
      'woke',
      'sleep_hours',
      'rested_1_5',
      'kcal',
      'protein_g',
      'kcal_min',
      'kcal_max',
      'protein_target_g',
      'steps_target',
      'rings_closed',
      'perfect_day',
      'free_meal',
      'drinks',
      'trained',
      'checklist_done',
      'checklist_total',
      'home',
      'morning_log_seconds',
      'food_status',
      'place',
      'status',
      'energy_1_5',
      'stomach_ok',
      'sore_areas',
      'steps_estimated',
    ],
  ];
  for (const date of dates) {
    const day = byDay.get(date);
    const es = entriesByDay.get(date) ?? [];
    const t = targetsAt(s, date);
    const totals = totalsFor(day, es);
    const rings = t ? ringsFor(totals, t) : undefined;
    const sleepMin = day?.sleep ? sleepMinutes(day.sleep.asleep, day.sleep.woke) : undefined;
    const due = slotsOn(date);
    const ticks = due.filter((k) => day?.ticks?.[k]).length;
    daily.push([
      date,
      r1(day?.weightKg),
      r2(trend.get(date)),
      day?.steps ?? null,
      day?.steps !== undefined ? !!day.stepsFinal : null,
      day?.waterMl ?? null,
      day?.sleep ? clock(day.sleep.asleep) : null,
      day?.sleep ? clock(day.sleep.woke) : null,
      sleepMin !== undefined ? r2(sleepMin / 60) : null,
      day?.sleep?.rested ?? null,
      es.length ? Math.round(totals.kcal) : null,
      es.length ? r1(totals.protein) : null,
      t?.kcalMin ?? null,
      t?.kcalMax ?? null,
      t?.proteinG ?? null,
      t?.steps ?? null,
      rings?.closed ?? null,
      rings?.perfect ?? null,
      totals.freeMeal || null,
      es.filter((e) => e.kind === 'drink').reduce((n, e) => n + (e.drink?.count ?? 1), 0) || null,
      done.some((x) => x.date === date) || null,
      due.length ? ticks : null,
      due.length || null,
      s.homes.find((h) => h.id === day?.home)?.name ?? null,
      day?.morning?.seconds ?? null,
      dayFoodLabel(day, es.length).replace('-', ' '),
      day ? placeFor(day, s).name : null,
      day?.status ?? null,
      day?.energy ?? null,
      day?.stomach ?? null,
      day?.soreness ? Object.keys(day.soreness).join('; ') || null : null,
      day?.steps !== undefined ? !!day.stepsEstimated : null,
    ]);
  }

  // Food log
  const food: Cell[][] = [['date', 'time', 'meal', 'kind', 'food', 'portion', 'kcal', 'protein_g']];
  for (const e of [...d.entries].sort((a, b) => a.date.localeCompare(b.date) || entryTime(a) - entryTime(b))) {
    food.push([e.date, fmtTime(entryTime(e)), e.meal, e.kind, e.name, e.portion, Math.round(e.kcal), r1(e.protein)]);
  }

  // My foods
  const foods: Cell[][] = [['food', 'measured_in', 'values_per', 'kcal', 'protein_g', 'usual_amount', 'serving_or_piece', 'note', 'home', 'archived']];
  for (const f of [...d.foods].sort((a, b) => a.name.localeCompare(b.name))) {
    foods.push([
      f.name,
      f.unit,
      f.per,
      f.kcal,
      f.protein,
      f.defaultAmount,
      f.servingDesc ?? f.unitName ?? null,
      f.note ?? null,
      s.homes.find((h) => h.id === f.home)?.name ?? null,
      !!f.archived,
    ]);
  }

  // Sets: the plan's own schema, plus a few extras at the end.
  const setsSheet: Cell[][] = [['date', 'session', 'exercise', 'set', 'side', 'load_kg', 'reps', 'seconds', 'notes', 'tempo_3s', 'drop_set', 'mark', 'exercise_id', 'steps', 'form_1_5', 'clean_reps', 'rir', 'challenges', 'faults', 'discomfort', 'skipped', 'load_unit', 'skip_reason']];
  const doneIds = new Set(done.map((x) => x.id));
  for (const x of [...d.sets].filter((x) => doneIds.has(x.sessionId)).sort((a, b) => a.at - b.at)) {
    setsSheet.push([x.date, x.session, x.exercise, x.setNo, x.side, x.loadKg, x.reps ?? null, x.seconds ?? null, x.band ?? null, !!x.tempo, !!x.drop, x.mark ?? null, x.exerciseId, x.steps ?? null, x.form ?? null, x.cleanReps ?? null, x.rir ?? null, x.challenges?.join('; ') || null, x.faults?.join('; ') || null, x.discomfort ?? null, !!x.skipped, x.loadUnit ?? null, skipLabel(x.skipWhy) ?? null]);
  }

  // Sessions
  const sessions: Cell[][] = [['date', 'session', 'start', 'end', 'minutes', 'short', 'sets', 'reps', 'kg_moved', 'records', 'joint_flags', 'swaps', 'notes', 'quality', 'readiness', 'context', 'lighter_week', 'logged_later', 'place', 'half_sets', 'heavy_block_first', 'ended_early']];
  for (const x of done) {
    const mine = d.sets.filter((y) => y.sessionId === x.id);
    const later = loggedLater(mine);
    const kg = mine.reduce((n, y) => n + (countsAsKg(y) ? (y.loadKg ?? 0) * (y.reps ?? 0) * (plan && findExercise(plan, y.exerciseId)?.load === 'pair' ? 2 : 1) : 0), 0);
    sessions.push([
      x.date,
      x.session,
      fmtTime(x.startedAt),
      x.endedAt ? fmtTime(x.endedAt) : null,
      x.endedAt && !later ? Math.round((x.endedAt - x.startedAt) / 60000) : null,
      x.short,
      mine.filter((y) => !y.drop).length,
      mine.reduce((n, y) => n + (y.reps ?? 0), 0),
      Math.round(kg),
      new Set(mine.filter((y) => y.mark === '!!').map((y) => y.exerciseId)).size,
      (x.flags ?? []).map((id) => plan?.flags.find((f) => f.id === id)?.label ?? id).join('; ') || null,
      (x.swapped ?? []).map((w) => `${w.from} → ${w.to ?? 'skipped'} (${w.reason})`).join('; ') || null,
      x.notes ?? null,
      x.quality ?? null,
      x.readiness ?? null,
      x.context?.join('; ') || null,
      !!x.lighter,
      later,
      x.place ?? null,
      x.half ? HALF_TEXT[x.half] : null,
      !!x.heavyFirst,
      cutShort(x, mine),
    ]);
  }

  // Weekly
  // Food averages count the same days as the app's week: complete days when any, else days with entries.
  const foodAvg = (ds: DayKey[]) => {
    const food = foodDaysFor(ds, byDay, ds.flatMap((x) => entriesByDay.get(x) ?? []));
    const sum = (x: DayKey, k: 'kcal' | 'protein') => (entriesByDay.get(x) ?? []).reduce((n, e) => n + e[k], 0);
    const mean = (k: 'kcal' | 'protein') => (food.counted.length ? food.counted.reduce((n, x) => n + sum(x, k), 0) / food.counted.length : null);
    return { kcal: mean('kcal'), protein: mean('protein'), n: food.counted.length, basis: food.basis };
  };
  const basisText = (n: number, basis: FoodBasis) => (basis === 'none' ? null : `${basis}, ${n} day${n === 1 ? '' : 's'}`);
  const weekly: Cell[][] = [['week_start', 'avg_weight_kg', 'trend_kg_end', 'avg_steps', 'avg_kcal', 'avg_protein_g', 'avg_sleep_hours', 'sessions', 'perfect_days', 'days_logged', 'food_basis']];
  if (dates.length) {
    for (let w = weekStart(dates[0]); w <= today; w = addDays(w, 7)) {
      const ds = dayRange(w, addDays(w, 6)).filter((x) => x <= today);
      const avg = (xs: (number | undefined | null)[]) => {
        const v = xs.filter((x): x is number => x !== undefined && x !== null);
        return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
      };
      const rows = daily.slice(1).filter((row) => ds.includes(row[0] as string));
      const food = foodAvg(ds);
      const lastTrend = [...ds].reverse().map((x) => trend.get(x)).find((v) => v !== undefined);
      weekly.push([
        w,
        r2(avg(ds.map((x) => byDay.get(x)?.weightKg))),
        r2(lastTrend),
        avg(ds.map((x) => measuredSteps(byDay.get(x)))) !== null ? Math.round(avg(ds.map((x) => measuredSteps(byDay.get(x))))!) : null,
        food.kcal !== null ? Math.round(food.kcal) : null,
        r1(food.protein),
        r2(avg(rows.map((row) => row[8] as number | null))),
        done.filter((x) => x.date >= w && x.date <= addDays(w, 6)).length,
        rows.filter((row) => row[17] === true).length,
        rows.filter((row) => row.slice(1, 12).some((v) => v !== null)).length,
        basisText(food.n, food.basis),
      ]);
    }
  }

  // Measurements
  const heightIn = s.heightCm ? s.heightCm / 2.54 : undefined;
  const measures: Cell[][] = [['date', 'waist_standing_in', 'waist_slouched_in', 'shoulders_in', 'shoulder_to_waist', 'waist_to_height', 'note', 'waist_relaxed_in', 'waist_to_height_basis', 'arm_left_in', 'arm_right_in', 'dead_hang_s', 'chin_ups']];
  const whtrRows = new Map(whtrWaists(d.measurements).map((w) => [`${w.date}|${w.at}`, w]));
  let lastShoulders: number | undefined;
  for (const m of [...d.measurements].sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at)) {
    if (m.shoulders !== undefined) lastShoulders = m.shoulders;
    measures.push([
      m.date,
      m.waistStanding ?? null,
      m.waistSlouched ?? null,
      m.shoulders ?? null,
      lastShoulders && m.waistStanding ? r2(lastShoulders / m.waistStanding) : null,
      heightIn && whtrRows.get(`${m.date}|${m.at}`) ? Math.round((whtrRows.get(`${m.date}|${m.at}`)!.waist / heightIn) * 1000) / 1000 : null,
      m.note ?? null,
      m.waistRelaxed ?? null,
      whtrRows.get(`${m.date}|${m.at}`) ? (whtrRows.get(`${m.date}|${m.at}`)!.relaxed ? 'relaxed' : 'tucked') : null,
      m.armL ?? null,
      m.armR ?? null,
      m.hangSeconds ?? null,
      m.chinUps ?? null,
    ]);
  }

  // Records: one row per exercise id, so a renamed exercise stays together. The best set is the highest
  // estimated one-rep max (Epley) for loaded reps, else the most reps, seconds or steps. Skipped and
  // placeholder sets ("1 rep, no weight") never count.
  const records: Cell[][] = [['exercise', 'best_load_kg', 'best_reps_or_seconds', 'side', 'date', 'sessions_done', 'first_date', 'exercise_id', 'est_1rm_kg', 'best_per_load', 'other_names']];
  const byEx = new Map<string, SetEntry[]>();
  for (const x of d.sets) if (doneIds.has(x.sessionId) && !x.drop && !x.skipped && !isPlaceholder(x)) byEx.set(x.exerciseId, [...(byEx.get(x.exerciseId) ?? []), x]);
  const amount = (x: SetEntry) => x.reps ?? x.seconds ?? x.steps ?? 0;
  const e1rm = (x: SetEntry) => (x.loadKg && x.reps ? x.loadKg * (1 + x.reps / 30) : null);
  const score = (x: SetEntry) => e1rm(x) ?? (x.loadKg ?? 0) * 1000 + amount(x);
  const recRows = [...byEx.entries()].map(([id, xs]) => {
    const latest = xs.reduce((a, b) => (b.at > a.at ? b : a));
    const name = (plan && findExercise(plan, id)?.name) ?? latest.exercise;
    const best = xs.reduce((a, b) => (score(b) > score(a) ? b : a));
    const perLoad = new Map<number, SetEntry>();
    for (const x of xs) if (x.loadKg) perLoad.set(x.loadKg, !perLoad.has(x.loadKg) || amount(x) > amount(perLoad.get(x.loadKg)!) ? x : perLoad.get(x.loadKg)!);
    const loads = [...perLoad.entries()].sort((a, b) => b[0] - a[0]);
    const others = [...new Set(xs.map((x) => x.exercise))].filter((n) => n !== name);
    const dates2 = xs.map((x) => x.date).sort();
    return [name, best.loadKg, amount(best) || null, best.side, best.date, new Set(xs.map((x) => x.sessionId)).size, dates2[0], id, r1(e1rm(best)), loads.length > 1 ? loads.map(([kg, x]) => `${kg} kg × ${amount(x)}`).join('; ') : null, others.join('; ') || null] as Cell[];
  });
  for (const row of recRows.sort((a, b) => String(a[0]).localeCompare(String(b[0])))) records.push(row);

  // Targets history
  const targets: Cell[][] = [['from', 'kcal_min', 'kcal_max', 'protein_g', 'steps', 'water_ml', 'sleep_hours', 'sessions_per_week']];
  for (const t of s.targets) targets.push([t.from, t.targets.kcalMin, t.targets.kcalMax, t.targets.proteinG, t.targets.steps, t.targets.waterMl, r2(t.targets.sleepMin / 60), t.targets.sessionsPerWeek]);

  // Plan
  const planRows: Cell[][] = [['session', 'order', 'exercise', 'target', 'load', 'start_kg', 'rest_seconds', 'notes', 'exercise_id', 'family', 'kit', 'replaces', 'progression_of', 'machine', 'rotation']];
  const LOAD_WORDS: Record<string, string> = { single: 'one dumbbell', pair: 'pair, per dumbbell', barbell: 'barbell, total kg', stack: 'machine stack', plates: 'plates added', assist: 'assist (less is progress)' };
  if (plan) {
    for (const sess of plan.sessions) {
      for (const ex of sess.exercises) {
        const tags = coachTags(ex);
        const rot = plan.rotations ? (plan.rotations.gym.includes(sess.id) ? 'gym' : plan.rotations.home.includes(sess.id) ? 'home' : 'extra') : null;
        planRows.push([sess.name, ex.order, ex.name, targetText(ex), LOAD_WORDS[ex.load] ?? ex.load, ex.startKg ?? null, ex.restSec ?? null, ex.note ?? null, ex.id, tags.family ?? null, tags.kit ?? null, tags.replaces ?? null, tags.progressionOf ?? null, ex.machine ?? null, rot]);
      }
    }
  }

  // Summary
  const stepsMap = new Map(d.days.filter((x) => x.steps !== undefined).map((x) => [x.date, x.steps!]));
  const t = targetsOn(s.targets, today);
  const streak = t ? stepStreakOf(s, d.days, today, t.steps) : undefined;
  const weeks = t ? trainingWeeksOf(s, done.map((x) => x.date), t.sessionsPerWeek, today) : undefined;
  const last7 = daily.slice(1).filter((row) => (row[0] as string) > addDays(today, -7));
  const avg7 = (i: number) => {
    // Steps typed as estimates stay out of the step average.
    const v = last7.filter((row) => i !== 3 || row[row.length - 1] !== true).map((row) => row[i]).filter((x): x is number => typeof x === 'number');
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const km = kmFromSteps([...stepsMap.values()].reduce((a, b) => a + b, 0));
  const pos = positionAt(km);
  const latestTrend = weightTrend(weighIns).pop();
  const lastWaist = [...d.measurements].sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at).find((m) => m.waistStanding !== undefined);
  const lastRelaxed = [...d.measurements].sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at).find((m) => m.waistRelaxed !== undefined);
  const food7 = foodAvg(dates.filter((x) => x > addDays(today, -7)));
  const summary: Cell[][] = [
    ['measure', 'value', 'note'],
    ['exported', `${today} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`, 'Phone time'],
    ['first day logged', first ?? null, null],
    ['weight trend, kg', r2(latestTrend?.trend), latestTrend ? `Smoothed; last weigh-in ${latestTrend.kg} kg on ${latestTrend.date}` : null],
    ['waist standing, in', lastWaist?.waistStanding ?? null, lastWaist?.date ?? null],
    ['waist relaxed, in', lastRelaxed?.waistRelaxed ?? null, lastRelaxed?.date ?? null],
    ['steps, 7-day average', avg7(3) !== null ? Math.round(avg7(3)!) : null, t ? `Target ${t.steps}` : null],
    ['kcal, 7-day average', food7.kcal !== null ? Math.round(food7.kcal) : null, [t ? `Target ${t.kcalMin}–${t.kcalMax}` : null, basisText(food7.n, food7.basis)].filter(Boolean).join('; ') || null],
    ['protein g, 7-day average', r1(food7.protein), [t ? `Target ${t.proteinG}` : null, basisText(food7.n, food7.basis)].filter(Boolean).join('; ') || null],
    ['sleep hours, 7-day average', r2(avg7(8)), null],
    ['step streak, days', streak?.current ?? null, streak ? `${streak.shields} shields; best ${streak.best}` : null],
    ['training weeks in a row', weeks?.streak ?? null, weeks ? `${weeks.thisWeek} this week` : null],
    ['sessions logged', done.length, null],
    ['walk across India, km', Math.round(km), pos.to ? `Between ${pos.from.name} and ${pos.to.name}` : `At ${pos.from.name}`],
    ['plan', plan?.name ?? null, plan ? (plan.rotations ? `From ${plan.from}; home ${plan.rotations.home.join('/')}, gym ${plan.rotations.gym.join('/')}` : `From ${plan.from}; next alternates ${plan.rotation.join('/')}`) : null],
  ];

  const readme: Cell[][] = [
    ['Health export'],
    ['Everything logged in the Health app, one sheet per log. Dates are YYYY-MM-DD in phone time. Weights in kg, waist and shoulders in inches.'],
    [''],
    ['Summary: the headline numbers at export time.'],
    ['Daily: one row per day. steps_estimated marks steps typed as a guess; step averages leave them out. Rings close when kcal lands between kcal_min and kcal_max, protein reaches its target, and steps reach theirs. trend_kg smooths daily weigh-ins.'],
    ['Food log: every entry. kind is food, quick (a typed estimate), free (the weekly free meal) or drink.'],
    ['My foods: saved foods. kcal and protein are for values_per of the measured_in unit.'],
    ['Sets: one row per set, in the training plan’s own schema (date, session, exercise, set, side, load_kg, reps, seconds, notes). load_kg is per dumbbell. mark: !! record, ! beat last time, = matched. Gym loads: load_unit says what load_kg holds (kg for a barbell total or a kg stack; lb or stack for a stack’s own numbers; plates added; assist-… for an assist, where less is progress). Gym numbers are never converted or compared across machines. skip_reason: why a skipped set was skipped.'],
    ['Sessions: one row per session, with joint flags and any swaps. logged_later marks sessions typed in afterwards (sets under 30 s apart on average); their minutes are left blank. place: home or gym. half_sets: why the night was at half sets (stop 3 reps short, no record chasing). ended_early: an exercise in the session had no set at all.'],
    ['Body log: every pain, strain, soreness or tightness entry, with date, time, body part, side, kind and note. Entries made during a set name the exercise, set and side.'],
    ['Weekly: Monday-to-Sunday averages. Food averages count complete days when any are marked, else days with entries; food_basis says which and how many.'],
    ['Measurements: waist standing (stomach tucked), relaxed and slouched, shoulders, and the shoulder-to-waist ratio (it should rise). Waist-to-height uses the relaxed waist once there is one; waist_to_height_basis says which. From the check-in: both arms flexed (inches), the dead hang (seconds) and chin-ups.'],
    ['Records: the best set per exercise id (the highest estimated one-rep max for loaded reps), the best at each load, and any older names. Skipped and placeholder sets are left out.'],
    ['Targets history: the targets in force from each date.'],
    ['Plan: the training plan as it stands.'],
    ['Routes: each challenge and expedition joined, with the km walked on it, whether it is walking, set down or finished, the day it was joined and the day it was finished.'],
  ];

  // Body log
  const bodyRows: Cell[][] = [['date', 'time', 'body_part', 'side', 'kind', 'note', 'exercise', 'set', 'set_side', 'exercise_id']];
  for (const b of [...(d.body ?? [])].sort((x, y) => x.at - y.at)) {
    bodyRows.push([b.date, fmtTime(b.at), b.part, b.side ?? null, b.kind, b.note ?? null, b.exercise ?? null, b.setNo ?? null, b.setSide ?? null, b.exerciseId ?? null]);
  }

  // Routes
  const routeSteps = stepsByDay(d.days);
  const routeRows: Cell[][] = [['route', 'name', 'km_walked', 'of_km', 'state', 'joined', 'finished']];
  for (const run of d.routes ?? []) {
    const def = routeById(run.id);
    if (!def) continue;
    const km = routeKm(run, def, routeSteps);
    routeRows.push([run.id, def.name, r1(km), def.km, runState(run, def, km), run.spans[0]?.from ?? null, run.doneOn ?? finishedOn(run, def, routeSteps) ?? null]);
  }

  return [
    { name: 'README', rows: readme, header: false, widths: [120] },
    { name: 'Summary', rows: summary },
    { name: 'Daily', rows: daily },
    { name: 'Food log', rows: food },
    { name: 'My foods', rows: foods },
    { name: 'Sets', rows: setsSheet },
    { name: 'Sessions', rows: sessions },
    { name: 'Weekly', rows: weekly },
    { name: 'Measurements', rows: measures },
    { name: 'Records', rows: records },
    { name: 'Targets history', rows: targets },
    { name: 'Plan', rows: planRows },
    { name: 'Body log', rows: bodyRows },
    ...(d.cardio?.length ? [{ name: 'Cardio', rows: [['Date', 'Kind', 'Minutes', 'km', 'Speed km/h', 'Incline %', 'Steps added', 'Source', 'Session'] as Cell[], ...[...d.cardio].sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at).map((c) => [c.date, CARDIO_NAMES[c.kind] ?? c.kind, c.minutes ?? null, c.km ?? null, c.speedKmh ?? null, c.inclinePct ?? null, c.steps ?? null, c.source, c.sessionId ? 'Yes' : 'No'] as Cell[])] }] : []),
    ...(routeRows.length > 1 ? [{ name: 'Routes', rows: routeRows }] : []),
    ...(d.matches?.length ? [{ name: 'Matches', rows: [MATCH_HEADERS, ...d.matches.map((m) => [m.date, m.season, m.round, m.competition, m.opponent, m.homeAway, m.score, m.result, m.values.Pace, m.values.Power, m.values.Fuel, m.values.Rest, m.values.Routine, m.values.Shape] as Cell[])] }] : []),
    ...(slots.length
      ? [
          {
            name: 'Checklist',
            rows: [
              [
                'date',
                ...slots.map((k) => {
                  const [id, n] = k.split(':');
                  const item = s.checklist.find((i) => i.id === id)!;
                  const label = [item.slots, ...[...(item.med?.courses ?? [])].reverse().map((c) => c.slots)].map((sl) => sl[Number(n)]).find(Boolean) ?? 'Daily';
                  return `${item.name} (${label})`;
                }),
              ],
              ...dates.map((date) => [
                date,
                ...slots.map((k) => {
                  if (!slotsOn(date).includes(k)) return null;
                  const st = slotStatus(byDay.get(date), k);
                  if (st.kind === 'missed') return 'missed';
                  if (st.kind === 'not-logged') return 'not logged';
                  const t = new Date(st.at);
                  return `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}${st.late ? ' (recorded late)' : ''}`;
                }),
              ]),
            ] as Cell[][],
          },
        ]
      : []),
    ...(s.customTracks?.length && d.trackValues?.length
      ? [
          {
            name: 'Own tracks',
            rows: [
              ['date', 'track', 'value', 'unit', 'kind'],
              ...[...d.trackValues]
                .sort((a, b) => a.date.localeCompare(b.date))
                .map((v) => {
                  const t = s.customTracks!.find((x) => x.id === v.trackId);
                  return [v.date, t?.name ?? v.trackId, v.value, t?.unit ?? null, t?.kind ?? null] as Cell[];
                }),
            ] as Cell[][],
          },
        ]
      : []),
  ];
}

function clock(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  return `${String(h).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

