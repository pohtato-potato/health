import { addDays, atOn, dayKey, dayOfLogging, type DayKey, logHour, logMinutes } from '../domain/dates';
import { eatenAtFor, mealTimesFor, portionFor, valuesFor } from '../domain/foods';
import { offeredPlace, placeFor } from '../domain/places';
import { setExerciseLibrary, type Swap } from '../domain/plan';
import { SEED_LIBRARY } from '../domain/exerciseLibrary';
import type {
  BodyEntry,
  Day,
  DaySeal,
  Food,
  FoodEntry,
  Measurement,
  SetEntry,
  Settings,
  Sleep,
  Status,
  TargetsRecord,
  Targets,
  TrainingSession,
} from '../domain/types';
import { db, uid } from './db';
import { applyCardioSteps } from './cardio';
import { setStride } from '../domain/walk';
import { returnDate } from '../domain/treatment';
import { mergeWaist } from '../domain/waistDue';
import { recordEdit } from './edits';
import { logUsage } from './usage';
import { DEFAULT_EQUIPMENT, DEFAULT_PLAN } from '../domain/defaultPlan';

export function defaultSettings(): Settings {
  return {
    id: 'app',
    setupDone: false,
    name: '',
    voice: 'gremlin',
    targets: [],
    checklist: [],
    homes: [
      { id: 'home-1', name: 'Home' },
      { id: 'home-2', name: 'Other home' },
    ],
    equipment: DEFAULT_EQUIPMENT,
    prefs: { ding: true, wakeLock: true, nightMode: true, buzz: true, confirmSteps: true },
    backup: { nudgeDays: 2 },
    plan: DEFAULT_PLAN,
    planState: { variants: {}, band: {} },
    exerciseLibrary: SEED_LIBRARY,
    hevyNames: {},
    createdAt: Date.now(),
  };
}

export async function getSettings(): Promise<Settings> {
  const s0 = (await db.settings.get('app')) ?? defaultSettings();
  const s = s0.exerciseLibrary ? s0 : { ...s0, exerciseLibrary: SEED_LIBRARY };
  setStride(s.strideM);
  setExerciseLibrary(s.exerciseLibrary);
  return s;
}

export async function patchSettings(patch: Partial<Settings> | ((s: Settings) => Partial<Settings>)) {
  await db.transaction('rw', db.settings, async () => {
    const cur = await getSettings();
    const next = typeof patch === 'function' ? patch(cur) : patch;
    await db.settings.put({ ...cur, ...next, id: 'app' });
  });
}

/** Records new targets from today onward, keeping the history intact. */
export async function setTargets(targets: Targets, from: DayKey = dayKey()) {
  await patchSettings((s) => {
    const kept = s.targets.filter((r) => r.from < from);
    const rec: TargetsRecord = { from, targets };
    return { targets: [...kept, rec].sort((a, b) => a.from.localeCompare(b.from)) };
  });
}

function patchedDay(cur: Day, patch: Partial<Day> | ((d: Day) => Partial<Day>)): Day {
  const next = typeof patch === 'function' ? patch(cur) : patch;
  return {
    ...cur, ...next, date: cur.date,
    ...('steps' in next && (cur.bridgeSteps || next.steps === undefined) ? { bridgeSteps: false as const } : {}),
    ...('sleep' in next && (cur.bridgeSleep || next.sleep === undefined) ? { bridgeSleep: false as const } : {}),
  };
}

export async function patchDay(date: DayKey, patch: Partial<Day> | ((d: Day) => Partial<Day>)) {
  await db.transaction('rw', db.days, async () => {
    await db.days.put(patchedDay((await db.days.get(date)) ?? { date }, patch));
  });
}

/** A day edit the owner makes by hand: kept in the edit history so it can be undone. */
export async function editDay(date: DayKey, patch: Partial<Day> | ((d: Day) => Partial<Day>)) {
  return db.transaction('rw', db.days, db.edits, async () => {
    const before = await db.days.get(date);
    const after = patchedDay(before ?? { date }, patch);
    await db.days.put(after);
    return recordEdit('days', date, before, after);
  });
}

export async function addWater(date: DayKey, ml: number) {
  const h = logHour(Date.now());
  const part = h < 12 ? 1 : h < 17 ? 2 : 4;
  let total = 0;
  await patchDay(date, (d) => {
    total = Math.max(0, (d.waterMl ?? 0) + ml);
    return { waterMl: total, waterParts: ml > 0 && date === dayKey() ? (d.waterParts ?? 0) | part : d.waterParts };
  });
  if (ml > 0 && date === dayKey() && h < 10 && total >= 1000) await bump('water-1l-by-10', { day: date });
}

/** Counts an in-app action for achievements, remembering distinct days and values. */
export async function bump(id: string, opts: { day?: DayKey; value?: string; by?: number } = {}) {
  await db.transaction('rw', db.counters, async () => {
    const cur = (await db.counters.get(id)) ?? { id, n: 0 };
    const days = opts.day && !cur.days?.includes(opts.day) ? [...(cur.days ?? []), opts.day] : cur.days;
    const values = opts.value && !cur.values?.includes(opts.value) ? [...(cur.values ?? []), opts.value] : cur.values;
    await db.counters.put({ ...cur, n: cur.n + (opts.by ?? 1), days, values, at: Date.now() });
  });
}

/**
 * Steps are a running total (G g-steps): type the phone's counter and the app keeps the highest number for the day.
 * `correct` lets a mistyped count come down.
 */
export async function setSteps(date: DayKey, steps: number, final = false, estimated = false, correct = false): Promise<number> {
  void logUsage('log', 'steps');
  const id = await editDay(date, (day) => {
    const next = keptSteps(day.steps, steps, correct || !!day.bridgeSteps);
    return { steps: next, stepsAt: Date.now(), stepsEstimated: (next === day.steps ? undefined : estimated) || undefined, ...(final ? { stepsFinal: true } : {}) };
  });
  if (date === dayKey() && logMinutes(Date.now()) < 720 && steps > 9000) await bump('steps-9000-by-noon', { day: date });
  return id;
}

/** The count to keep: the higher of the two unless correcting. */
export function keptSteps(had: number | undefined, typed: number, correct = false): number {
  const t = Math.max(0, Math.round(typed));
  return correct || had === undefined ? t : Math.max(had, t);
}

export interface MorningInput {
  weightKg?: number;
  sleep?: Sleep;
  sleepTimesEdited?: boolean;
  yesterdaySteps?: number;
  /** Where the day starts. Also written to the v1 `home` so older readers follow. */
  place?: string;
  answers?: Record<string, boolean>;
  /** Readiness: energy 1–5, stomach settled, soreness by muscle. */
  energy?: number;
  stomach?: boolean;
  soreness?: Day['soreness'];
  /** Given only when changed: false, or an empty object, takes it off the day. */
  restDay?: boolean;
  watch?: Day['watch'];
}

/** Saves the morning log. Only what was given is written; nothing is carried over silently. */
export async function saveMorningLog(date: DayKey, input: MorningInput, yesterday: DayKey): Promise<number> {
  void logUsage('log', 'morning');
  const before = await db.days.get(date);
  await db.transaction('rw', db.days, async () => {
    const now = Date.now();
    const cur = (await db.days.get(date)) ?? { date };
    const next: Day = {
      ...cur,
      date,
      ...(input.weightKg !== undefined ? { weightKg: input.weightKg, weighedAt: now } : {}),
      ...(input.sleep ? {
        sleep: cur.sleep && input.sleepTimesEdited === false ? { ...cur.sleep, rested: input.sleep.rested } : input.sleep,
        ...(cur.bridgeSleep && (input.sleepTimesEdited === true || (input.sleepTimesEdited === undefined &&
          (input.sleep.asleep !== cur.sleep?.asleep || input.sleep.woke !== cur.sleep?.woke || input.sleep.carried)))
          ? { bridgeSleep: false as const } : {}),
      } : {}),
      ...(input.place ? { place: input.place, home: input.place } : {}),
      ...(input.energy !== undefined ? { energy: input.energy } : {}),
      ...(input.stomach !== undefined ? { stomach: input.stomach } : {}),
      ...(input.soreness ? { soreness: input.soreness } : {}),
      answers: { ...cur.answers, ...input.answers },
      morning: { at: cur.morning?.at ?? now },
    };
    if (input.restDay !== undefined) {
      if (input.restDay) next.restDay = true;
      else delete next.restDay;
    }
    if (input.watch) {
      if (input.watch.sleep !== undefined || input.watch.readiness !== undefined) next.watch = input.watch;
      else delete next.watch;
    }
    await db.days.put(next);
    if (input.yesterdaySteps !== undefined) {
      const y = (await db.days.get(yesterday)) ?? { date: yesterday };
      await db.days.put({ ...y, date: yesterday, steps: keptSteps(y.steps, input.yesterdaySteps, !!y.bridgeSteps), ...(y.bridgeSteps ? { bridgeSteps: false as const } : {}), stepsFinal: true, stepsAt: now });
    }
  });
  return recordEdit('days', date, before, await db.days.get(date));
}

/**
 * Ticks or unticks a checklist slot. A tick clears "missed"; `at` records when it was really taken.
 * `recordedLate` (when the tick was made) marks a dose ticked well after its time.
 */
export async function setTick(date: DayKey, key: string, on: boolean, at = Date.now(), recordedLate?: number) {
  void logUsage('tick', key);
  const had = (await db.days.get(date))?.ticks?.[key] !== undefined;
  if (had !== on) {
    const itemId = key.split(':')[0];
    await patchSettings((s) => ({
      checklist: s.checklist.map((i) => (i.id === itemId && i.med?.stock ? { ...i, med: { ...i.med, stock: { ...i.med.stock, left: Math.max(0, i.med.stock.left + (on ? -1 : 1) * i.med.stock.perDose) } } } : i)),
    }));
  }
  await patchDay(date, (d) => {
    const ticks = { ...d.ticks };
    const missed = { ...d.missed };
    const ticksLate = { ...d.ticksLate };
    if (on) {
      ticks[key] = at;
      delete missed[key];
    } else delete ticks[key];
    if (on && recordedLate !== undefined) ticksLate[key] = recordedLate;
    else delete ticksLate[key];
    return { ticks, missed, ticksLate };
  });
}

/** Marks a slot as missed, which also clears its tick. */
export async function setMissed(date: DayKey, key: string, on: boolean) {
  await patchDay(date, (d) => {
    const ticks = { ...d.ticks };
    const missed: Record<string, true> = { ...d.missed };
    if (on) {
      missed[key] = true;
      delete ticks[key];
    } else delete missed[key];
    return { ticks, missed };
  });
}

/** When an entry was eaten, from the day's place at the time it was logged. */
async function plannedEatenAt(date: DayKey, meal: FoodEntry['meal'], at: number, live: boolean): Promise<number> {
  const [day, settings] = await Promise.all([db.days.get(date), getSettings()]);
  const place = placeFor(day, settings, at);
  return live ? eatenAtFor(date, meal, place, settings, at) : atOn(date, mealTimesFor(settings, place)[meal]);
}

/** Adds an entry. Without an eatenAt, it is worked out from the day's place and the meal. */
export async function addEntry(e: Omit<FoodEntry, 'id'> & { id?: string }): Promise<FoodEntry> {
  const eatenAt = e.bridgeMealId ? e.eatenAt : e.eatenAt ?? (await plannedEatenAt(e.date, e.meal, e.at, true));
  const entry: FoodEntry = { ...e, id: e.id ?? uid(), eatenAt };
  await db.entries.put(entry);
  void logUsage('log', 'food');
  return entry;
}

/** Adds a plate of entries at once. Entries for the same day and meal share one eaten-at time. */
export async function addEntries(batch: (Omit<FoodEntry, 'id'> & { id?: string })[]): Promise<FoodEntry[]> {
  const times = new Map<string, number>();
  const out: FoodEntry[] = [];
  for (const e of batch) {
    const k = `${e.date}|${e.meal}`;
    if (!times.has(k)) times.set(k, e.eatenAt ?? (await plannedEatenAt(e.date, e.meal, e.at, true)));
    out.push({ ...e, id: e.id ?? uid(), eatenAt: times.get(k)! });
  }
  await db.entries.bulkPut(out);
  void logUsage('log', 'food');
  return out;
}

/** Updates an entry. Moving it to another meal moves its eaten-at time to that meal's time. Gives the edit's id, for Undo. */
export async function updateEntry(id: string, patch: Partial<FoodEntry>) {
  const before = await db.entries.get(id);
  const full = { ...patch };
  if (before && !before.bridgeMealId && patch.meal && patch.meal !== before.meal && patch.eatenAt === undefined) {
    full.eatenAt = await plannedEatenAt(patch.date ?? before.date, patch.meal, before.at, false);
  }
  if (before?.bridgeMealId && (('kcal' in full && full.kcal !== before.kcal) || ('protein' in full && full.protein !== before.protein) || ('proteinUnknown' in full && !!full.proteinUnknown !== !!before.proteinUnknown))) full.own = true;
  await db.entries.update(id, full);
  if (before) return recordEdit('entries', id, before, { ...before, ...full });
}

export async function deleteEntry(id: string): Promise<FoodEntry | undefined> {
  const e = await db.transaction('rw', db.entries, db.bridgeMeals, async () => {
    const entry = await db.entries.get(id);
    if (entry?.bridgeMealId) {
      const source = await db.bridgeMeals.get(entry.bridgeMealId);
      if (source) await db.bridgeMeals.update(source.id, { details: { ...source.details, decision: 'keep-manual' } });
    }
    await db.entries.delete(id);
    return entry;
  });
  if (e) await recordEdit('entries', id, e, undefined);
  return e;
}

export async function saveFood(f: Omit<Food, 'id' | 'createdAt'> & { id?: string; createdAt?: number }): Promise<Food> {
  const food: Food = { ...f, id: f.id ?? uid(), createdAt: f.createdAt ?? Date.now() };
  await db.foods.put(food);
  return food;
}

/** Past entries put at a fixed food's numbers: each change goes into Edit history, so each can be undone. */
export async function refixEntries(food: Food, ids: string[]): Promise<number> {
  let n = 0;
  for (const id of ids) {
    const e = await db.entries.get(id);
    if (!e || e.foodId !== food.id || e.amount === undefined || e.own) continue;
    await updateEntry(id, { ...valuesFor(food, e.amount), portion: portionFor(food, e.amount) });
    n++;
  }
  return n;
}

export async function archiveFood(id: string, archived = true) {
  await db.foods.update(id, { archived });
}

/**
 * Folds one saved food into another: past entries point at the kept food (their numbers stay as
 * logged), saved meals and categories use it, and the merged food is archived.
 */
export async function mergeFoods(fromId: string, intoId: string): Promise<number> {
  if (fromId === intoId) return 0;
  const moved = await db.entries.where('foodId').equals(fromId).modify({ foodId: intoId });
  await patchSettings((s) => ({
    meals: s.meals?.map((m) => ({ ...m, items: m.items.map((it) => (it.foodId === fromId ? { ...it, foodId: intoId } : it)) })),
    foodCategories: s.foodCategories?.map((c) => ({ ...c, foodIds: [...new Set(c.foodIds.map((id) => (id === fromId ? intoId : id)))] })),
  }));
  await archiveFood(fromId);
  return moved;
}

export async function saveMeasurement(m: Omit<Measurement, 'id' | 'at'> & { id?: string }) {
  const rec: Measurement = { ...m, id: m.id ?? uid(), at: Date.now() };
  await db.measurements.put(rec);
  return rec;
}

/** The waist from the morning log: merged into that day's measurement, or a new one dated that day. Nothing entered saves nothing. */
export async function saveWaistReading(date: DayKey, patch: { waistStanding?: number; waistRelaxed?: number }) {
  if (patch.waistStanding === undefined && patch.waistRelaxed === undefined) return undefined;
  return db.transaction('rw', db.measurements, async () => {
    const rec = mergeWaist(await db.measurements.where('date').equals(date).toArray(), date, patch, Date.now(), uid());
    await db.measurements.put(rec);
    return rec;
  });
}

export async function deleteMeasurement(id: string) {
  await db.measurements.delete(id);
}

export async function activeSession(): Promise<TrainingSession | undefined> {
  return db.sessions.where('status').equals('active').first();
}

export async function startSession(opts: {
  session: string;
  planName: string;
  planVersion?: string;
  exercises: string[];
  short: boolean;
  swaps: Swap[];
  tempo: Record<string, boolean>;
  readiness?: number;
  readinessX?: Partial<Record<string, number>>;
  lighter?: boolean;
  place?: TrainingSession['place'];
  half?: TrainingSession['half'];
  heavyFirst?: boolean;
  easy?: TrainingSession['easy'];
  loadSet?: TrainingSession['loadSet'];
}): Promise<TrainingSession> {
  const existing = await activeSession();
  if (existing) return existing;
  const s: TrainingSession = {
    id: uid(),
    date: dayKey(),
    session: opts.session,
    planName: opts.planName,
    ...(opts.planVersion ? { planVersion: opts.planVersion } : {}),
    startedAt: Date.now(),
    status: 'active',
    short: opts.short,
    exercises: opts.exercises,
    swapped: opts.swaps.length ? opts.swaps : undefined,
    tempo: opts.tempo,
    readiness: opts.readiness,
    readinessX: opts.readinessX,
    lighter: opts.lighter || undefined,
    ...(opts.place ? { place: opts.place } : {}),
    ...(opts.half ? { half: opts.half } : {}),
    ...(opts.heavyFirst ? { heavyFirst: true } : {}),
    ...(opts.easy ? { easy: opts.easy } : {}),
    ...(opts.loadSet && Object.keys(opts.loadSet).length ? { loadSet: opts.loadSet } : {}),
  };
  await db.sessions.put(s);
  return s;
}

export async function patchSession(id: string, patch: Partial<TrainingSession>) {
  await db.sessions.update(id, patch);
}

export async function logSet(set: Omit<SetEntry, 'id'> & { id?: string }): Promise<SetEntry> {
  void logUsage('log', 'set');
  const rec: SetEntry = { ...set, id: set.id ?? uid() };
  const before = set.id ? await db.sets.get(set.id) : undefined;
  await db.sets.put(rec);
  if (before) await recordEdit('sets', rec.id, before, rec);
  return rec;
}

/** Marks saved sets as skipped: they keep the session's shape and leave every stat. */
export async function markSetsSkipped(ids: string[]) {
  await db.sets.where('id').anyOf(ids).modify({ skipped: true });
}

export async function deleteSet(id: string) {
  const before = await db.sets.get(id);
  await db.sets.delete(id);
  if (before) await recordEdit('sets', id, before, undefined);
}

export async function finishSession(id: string, flags: string[], notes: string, quality?: number, context?: string[], endedAt = Date.now()) {
  await db.sessions.update(id, { status: 'done', endedAt, flags, notes: notes.trim() || undefined, ...(quality !== undefined ? { quality } : {}), ...(context ? { context } : {}) });
}

/** Throws away a session and its sets. */
export async function discardSession(id: string) {
  const dates = (await db.cardio.where('sessionId').equals(id).toArray()).map((c) => c.date);
  await db.transaction('rw', db.sessions, db.sets, db.cardio, async () => {
    await db.sets.where('sessionId').equals(id).delete();
    await db.cardio.where('sessionId').equals(id).delete();
    await db.sessions.delete(id);
  });
  for (const d of new Set(dates)) await applyCardioSteps(d);
}

/** Moves an entry to another meal; its eaten-at time moves to that meal's time. */
export async function moveEntry(id: string, meal: FoodEntry['meal']) {
  await updateEntry(id, { meal });
}

/**
 * Marks a day's food complete (or not). Works for any date. A day is scored at Close the day or the morning match,
 * whichever is later (spec §16): closing today waits for the morning; closing a day already past kicks it off now.
 */
export async function closeDay(date: DayKey, done: boolean, now = Date.now(), partial = false) {
  // Closing seals tonight's shape (R5 c-lock); opening the day again lifts the seal.
  const seal = done || partial ? await sealFor(date, now) : undefined;
  await patchDay(date, { foodDone: done, partial: (!done && partial) || undefined, seal });
  if ((done || partial) && date < dayOfLogging(now)) await import('../football/store/play').then((m) => m.kickOff(date)).catch((e) => console.error('football kick-off', e));
}

/** Tonight's shape as it stands, read by Football. Undefined when Football can't read it (no save yet is fine). */
async function sealFor(date: DayKey, at: number): Promise<DaySeal | undefined> {
  try {
    const g = await import('../football/store/gather');
    const night = g.liveNightFor(await g.loadHealth(), date);
    return { at, values: { ...night.values }, flags: { ...night.flags } };
  } catch (e) {
    console.error('seal', e);
    return undefined;
  }
}

/** Puts a status on every day from..to, or takes it off when status is undefined. */
export async function setStatusRange(from: DayKey, to: DayKey, status: Status | undefined) {
  await db.transaction('rw', db.days, async () => {
    for (let d = from; d <= to; d = addDays(d, 1)) {
      const cur = (await db.days.get(d)) ?? { date: d };
      const next = { ...cur, date: d };
      if (status) next.status = status;
      else delete next.status;
      await db.days.put(next);
    }
  });
}

/** Before noon, or on a day with no place yet, sets where the day is; later it records a mid-day change. */
export async function changePlace(date: DayKey, place: string, at = Date.now()) {
  await patchDay(date, (d) => {
    if (!d.place || logMinutes(at) < 720) return { place, home: place, placeChanges: undefined };
    return { placeChanges: [...(d.placeChanges ?? []), { at, place }] };
  });
}

/** The place of this kind, creating the offered Home or Office the first time it is picked. */
export async function ensurePlace(kind: 'home' | 'office'): Promise<string> {
  const s = await getSettings();
  const found = (s.places ?? []).find((p) => p.kind === kind);
  if (found) return found.id;
  const base = offeredPlace(kind);
  const id = (s.places ?? []).some((p) => p.id === base.id) ? `${base.id}-${uid().slice(0, 4)}` : base.id;
  await patchSettings((st) => ({ places: [...(st.places ?? []), { ...base, id }] }));
  return id;
}

/** Switches a status on from today, open-ended: it carries to each new day until switched off. */
export async function startStatus(today: DayKey, status: Status) {
  await setStatusRange(today, today, status);
  await patchSettings({ activeStatus: { status, from: today, through: today } });
}

/** Fills the running status onto every day since it was last carried, up to today. */
export async function carryStatus(today: DayKey) {
  const s = await getSettings();
  const a = s.activeStatus;
  if (!a || a.through >= today) return;
  await setStatusRange(addDays(a.through, 1), today, a.status);
  await patchSettings({ activeStatus: { ...a, through: today } });
}

/** Switches the running status off from today. */
export async function endStatus(today: DayKey) {
  await setStatusRange(today, today, undefined);
  await patchSettings({ activeStatus: undefined });
}

/** Takes a body log mark back off (the chart's Clear). */
export async function deleteBodyEntry(id: string) {
  await db.body.delete(id);
}

/** A body log entry. During a set it carries the exercise, side and set. */
export async function addBodyEntry(e: Omit<BodyEntry, 'id' | 'at' | 'date'> & { at?: number; date?: DayKey }): Promise<BodyEntry> {
  const at = e.at ?? Date.now();
  const rec: BodyEntry = { ...e, id: uid(), at, date: e.date ?? dayOfLogging(at) };
  await db.body.put(rec);
  return rec;
}

// ---- Matchday §5 (Fork B): around the match ----
/** Tonight's lights-out pledge: a time in minutes after midnight, or null for "Not tonight". */
export async function setPledge(date: DayKey, at: number | null) {
  await patchDay(date, { pledge: { at } });
}
/** The morning's "Caught the window?" answer (Reports only). */
export async function setCaughtWindow(date: DayKey, caught: boolean | undefined) {
  await patchDay(date, (d) => { const next = { ...d }; if (caught === undefined) delete next.caughtWindow; else next.caughtWindow = caught; return next; });
}
/** Marks a day as an office day (true), not one (false), or back to following the place (undefined). */
export async function setOfficeDay(date: DayKey, office: boolean | undefined) {
  await patchDay(date, (d) => { const next = { ...d }; if (office === undefined) delete next.office; else next.office = office; return next; });
}
/**
 * The physio's answer on a sick day. Two "better" days in a row set the return for tomorrow: the sick status ends
 * today (any sick days already set ahead are cleared and the running status stops carrying). Returns that date.
 */
export async function answerPhysio(date: DayKey, a: NonNullable<Day['physio']>): Promise<DayKey | undefined> {
  await patchDay(date, { physio: a });
  const y = await db.days.get(addDays(date, -1));
  const t = await db.days.get(date);
  const back = returnDate(new Map([[date, t ?? { date }], [addDays(date, -1), y ?? { date: addDays(date, -1) }]]), date);
  if (!back) return undefined;
  const ahead = await db.days.where('date').above(date).toArray();
  for (const d of ahead) if (d.status === 'sick') await setStatusRange(d.date, d.date, undefined);
  const s = await getSettings();
  if (s.activeStatus?.status === 'sick') await patchSettings({ activeStatus: undefined });
  return back;
}
