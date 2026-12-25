import type { DayKey } from './dates';
import type { PlanDef } from './plan';

export type Meal = 'breakfast' | 'lunch' | 'snacks' | 'dinner';
export const MEALS: Meal[] = ['breakfast', 'lunch', 'snacks', 'dinner'];
/** Minutes after midnight for each meal. */
export type MealTimes = Record<Meal, number>;

export type PlaceKind = 'home' | 'office' | 'trip' | 'friends';

/** Where a day happens. Each place brings its own meal times, step easing and the foods shown first. */
export interface Place {
  id: string;
  name: string;
  kind: PlaceKind;
  meals: MealTimes;
  /** The step goal is eased on days spent here (office, trip). */
  eased: boolean;
  foodsFirst: 'home' | 'outside' | 'normal';
}

/** A status relaxes targets to maintenance and pauses streaks while it lasts. */
export type Status = 'sick' | 'injured' | 'travelling' | 'break' | 'occasion';

export const MUSCLES = ['chest', 'upper-back', 'lats', 'front-delts', 'side-delts', 'rear-delts', 'biceps', 'triceps', 'forearms', 'abs', 'glutes', 'quads', 'hamstrings', 'calves'] as const;
export type MuscleId = (typeof MUSCLES)[number];

export const DEFAULT_MEAL_TIMES: { home: MealTimes; office: MealTimes } = {
  home: { breakfast: 540, lunch: 810, snacks: 1050, dinner: 1260 },
  office: { breakfast: 480, lunch: 780, snacks: 1020, dinner: 1230 },
};

export const MEAL_NAMES: Record<Meal, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  snacks: 'Snacks',
  dinner: 'Dinner',
};

export interface Targets {
  kcalMin: number;
  kcalMax: number;
  proteinG: number;
  steps: number;
  waterMl: number;
  sleepMin: number;
  sessionsPerWeek: number;
}

/** Targets change over time; each record applies from its date onward. */
export interface TargetsRecord {
  from: DayKey;
  targets: Targets;
  /** The phase's own name from the plan, e.g. "Maintenance" (optional; Food's phase line says "These aims" without it). */
  name?: string;
}

export interface ChecklistItem {
  id: string;
  name: string;
  /** One tick per slot per day, e.g. ['Morning', '9 pm']. */
  slots: string[];
  active: boolean;
  /** v2: medicine details, when the item is a medicine or supplement. */
  med?: MedInfo;
}

export interface MedInfo {
  kind: 'medicine' | 'supplement';
  /** The day it was added: no dose is expected before it. Medicines from before this was kept have none. */
  since?: DayKey;
  form?: 'drops' | 'tablet' | 'capsule' | 'powder' | 'liquid' | 'other';
  /** "1 drop, both eyes", "5 g". */
  dose?: string;
  /** Courses that end or change: from each date on, these slots (none ends it). */
  courses?: { from: DayKey; slots: string[] }[];
  /** Pills or doses left, and how many one dose uses. */
  stock?: { left: number; perDose: number };
}

export interface Appointment {
  id: string;
  date: DayKey;
  /** Minutes after midnight. */
  time?: number;
  title: string;
  notes: string[];
}

/** A personal experiment: change one thing from a date and watch one measure. */
export interface Experiment {
  id: string;
  question: string;
  metric: 'steps' | 'sleep' | 'protein' | 'kcal' | 'energy' | 'readiness';
  from: DayKey;
  /** The last day of it; open while running. */
  to?: DayKey;
}

/** What an on-time dose can earn; each switchable. */
export interface MedRewards {
  keptWeek: boolean;
  perfectDay: boolean;
  keptCount: boolean;
}

export interface Home {
  id: string;
  name: string;
}

export interface Plate {
  kg: number;
  count: number;
  owned: boolean;
  /** Width of one plate on the bar, mm. Cast iron is thinner than PVC for the same weight. */
  thicknessMm?: number;
}

export interface Equipment {
  /** Loose plates that go on the adjustable handles in matching pairs. */
  plates: Plate[];
  /** Fixed dumbbells owned as pairs, in kg each. */
  fixed: number[];
  /** Usable sleeve on each side of a dumbbell handle, mm: how much plate fits before the collar. */
  sleeveMm?: number;
  band: boolean;
  bench: string;
  /** A reward: training at a gym, with a full rack of dumbbells. */
  gym?: boolean;
}

export type VoiceId = 'zen' | 'coach' | 'comm' | 'gremlin';

export interface Prefs {
  ding: boolean;
  wakeLock: boolean;
  nightMode: boolean;
  buzz: boolean;
  confirmSteps: boolean;
  /** Added after launch, so older saves may not have them: read through prefOn(). Old saves may also carry retired keys (ticker); they are ignored. */
  shake?: boolean;
  gremlin?: boolean;
  seasonal?: boolean;
  tempoCoach?: boolean;
  blurPhotos?: boolean;
  lockPhotos?: boolean;
  suggestTargets?: boolean;
  freeMealSaveUp?: boolean;
  /** A reward: closed rings turn gold. */
  goldRings?: boolean;
  /** A reward: the walked route on the map is drawn in gold. */
  goldRoute?: boolean;
  /** Water tracking; the owner's starter turns it off. */
  water?: boolean;
  /** Check-in photos shot in a mirror: flip them back so left stays left. */
  mirrorCheckIn?: boolean;
  /** Full-screen celebrations: records, firsts, perfect days. */
  moments?: boolean;
  /** No confetti or buzz from 10 pm to 7 am, or while the app is in the background. */
  quietPublic?: boolean;
  /** Stadium sound on logging moments (G g-sound): one switch, off by default. */
  stadium?: boolean;
}

const PREF_DEFAULTS: Required<Prefs> = {
  ding: true,
  wakeLock: true,
  nightMode: true,
  buzz: true,
  confirmSteps: true,
  shake: true,
  gremlin: true,
  seasonal: true,
  tempoCoach: true,
  blurPhotos: true,
  lockPhotos: false,
  suggestTargets: true,
  freeMealSaveUp: false,
  goldRings: false,
  goldRoute: true,
  water: false,
  mirrorCheckIn: false,
  moments: true,
  quietPublic: true,
  stadium: false,
};

export function prefOn(prefs: Prefs, key: keyof Prefs): boolean {
  return prefs[key] ?? PREF_DEFAULTS[key];
}

export interface SavedMeal {
  id: string;
  name: string;
  items: { foodId: string; amount: number }[];
  createdAt: number;
}

export interface CustomTrack {
  id: string;
  name: string;
  /** count: a number a day; scale: 1 to 5; yesno: did it happen. */
  kind: 'count' | 'scale' | 'yesno';
  unit?: string;
  target?: number;
  /** Lower is better, e.g. caffeine. */
  lowerIsBetter?: boolean;
  active: boolean;
  createdAt: number;
}

/** An era you started yourself, on top of the ones a change of targets makes. */
export interface OwnEra { id: string; name: string; from: DayKey; to?: DayKey }

export interface Settings {
  id: 'app';
  setupDone: boolean;
  name: string;
  heightCm?: number;
  goalDate?: DayKey;
  voice: VoiceId;
  targets: TargetsRecord[];
  myEras?: OwnEra[];
  /** Your line about a week ('2026-12-14') or a month ('2026-12'). */
  lines?: Record<string, string>;
  checklist: ChecklistItem[];
  /** v2: doctor appointments, with notes to take along. */
  appointments?: Appointment[];
  /** v2: the switchable rewards for on-time doses. */
  medRewards?: MedRewards;
  /** v2: personal experiments. */
  experiments?: Experiment[];
  /** v2: a status switched on in one tap, carried day to day until switched off. */
  activeStatus?: { status: Status; from: DayKey; through: DayKey };
  homes: Home[];
  equipment: Equipment;
  loopSteps?: number;
  /** Metres per step for the walk; 0.74 when not set. */
  strideM?: number;
  prefs: Prefs;
  backup: { lastQuick?: number; lastFull?: number; lastFullBytes?: number; nudgeDays: number };
  bridgeDriveSync?: { lastSync: string; importedAt: number; failed: number };
  plan?: PlanDef;
  /** Plans the owner chose to keep from the plan page, newest first. Older backups have none. */
  planVersions?: { at: number; plan: PlanDef }[];
  /** Up to three question ids kept on the You page. */
  youQuestions?: string[];
  /** Questions kept on Insights. They answer afresh each time. */
  keptAsks?: { id: string; q: string; at: number }[];
  /** Check-up findings you said are right. */
  checkupOk?: string[];
  /** Food fixes from a file, answered once each (used or skipped): their ids. */
  foodFixesSeen?: string[];
  /** Up to six trophy ids chosen for the case; with none, the case chooses. */
  trophyPicks?: string[];
  /** Titles already offered, so a new one offers "Wear it" once. */
  titlesSeen?: string[];
  /** Choices made while following the plan: harder variants and band levels. */
  planState: { variants: Record<string, number>; band: Record<string, number> };
  /** Exercises outside the plan's sessions (gym ones, or added on the day): name, load kind, measure, muscle tags. */
  exerciseLibrary?: import('./plan').ExerciseDef[];
  /** The session picked to start the loop at import; holds until a rotation session is done after `at`. */
  rotationStart?: { session: string; at: number };
  /** Old sets looked at and kept as real, by id, so the "unfinished sets" check leaves them be. */
  keptSets?: string[];
  /** "Keep it" on an always-skipped exercise, by exercise id: when it was answered. */
  neglectDismissed?: Record<string, number>;
  /** What a plan import replaced, so it can be undone for 7 days. */
  planUndo?: { at: number; name: string; plan?: PlanDef; planState: Settings['planState']; rotationStart?: Settings['rotationStart'] };
  /** Fastest morning log, in seconds. */
  morningBest?: number;
  /** A worn title, by achievement id. */
  title?: string;
  theme?: string;
  /** The worn creature ring style, by creature id; absent means the plain rings. */
  ringStyle?: string;
  confetti?: string;
  /** 'MM-DD', for the birthday theme. */
  birthday?: string;
  /** v2: the day of the month the check-in falls on (1–28). */
  checkInDay?: number;
  /** v2: the maintenance figure the owner last answered the weekly check-in for. */
  maintenanceSeen?: number;
  /** v2: for the fat-mass estimate behind maintenance. Kept private (starter file). */
  birthYear?: number;
  customTracks?: CustomTrack[];
  /** WebAuthn credential that unlocks photos with the fingerprint. */
  photoKey?: string;
  /** Saved combinations of foods, logged in one tap. */
  meals?: SavedMeal[];
  lastReview?: number;
  /** Festivals, weddings, travel: calories at maintenance, streaks paused. */
  occasions?: Occasion[];
  /** v2: where days happen. Replaces homes; old home ids become place ids. */
  places?: Place[];
  /** The owner's own food categories, shown as tabs in Add food. */
  foodCategories?: { id: string; name: string; foodIds: string[] }[];
  lastfm?: { key: string; users: string[] };
  /** 0 = Sunday … 6 = Saturday. */
  reviewDay?: number;
  /** Records count clean reps only (default on). */
  formRecordsClean?: boolean;
  /** v3: personal setups per exercise, dated, so a change starts a new version. */
  setups?: Record<string, { from: DayKey; text: string }[]>;
  /** Steps per room turn, for farmer carries. */
  turnSteps?: number;
  /** The learned maintenance estimate, refreshed as data comes in. */
  maintenance?: { kcal: number; at: number; weeks: number };
  /** v2: readiness weights refitted to how sessions went, and when. */
  /** v2: a lighter week the owner accepted, and when the offer was last waved off. */
  lighterWeek?: { from: DayKey; to: DayKey };
  lighterDismissed?: DayKey;
  /** Each machine's stack unit, by machine name or exercise id: set once, then remembered. Default kg. */
  machineUnits?: Record<string, 'kg' | 'lb' | 'stack'>;
  /** Home or gym: the last one picked on Train, so the card opens on it. */
  lastPlace?: 'home' | 'gym';
  /** Weights changed on Train or with "From now on" during a set: used next time, until a set of that exercise is logged after it. */
  loadNext?: Record<string, { kg: number; at: number }>;
  readinessWeights?: { at: number; weights: import('./readiness').Weights; sessions: number };
  /** Hevy exercise name -> exercise id, remembered from the Hevy reader's check screen (seeded in domain/hevy/match.ts). */
  hevyNames?: Record<string, string>;
  createdAt: number;
}

export interface Sleep {
  /** Minutes after midnight. Asleep may be the evening before. */
  asleep: number;
  woke: number;
  rested?: number;
  /** Copied with "Same as yesterday", not typed. */
  carried?: boolean;
}

export interface Day {
  date: DayKey;
  weightKg?: number;
  weighedAt?: number;
  steps?: number;
  /** The part of `steps` that came from the treadmill and walks logged as cardio (counted in `steps` already). */
  cardioSteps?: number;
  stepsAt?: number;
  /** Apple Health observation. False means the owner took control of the field. */
  bridgeSteps?: { through: string; importedAt: number } | false;
  /** Set when the next morning's log confirms the final count. */
  stepsFinal?: boolean;
  /** Steps typed as a guess, not read off the phone. Streaks still count them; averages leave them out. */
  stepsEstimated?: boolean;
  waterMl?: number;
  sleep?: Sleep;
  /** Measured sleep window and stage-derived minutes, independent of the rested answer. */
  bridgeSleep?: { asleepAt: string; wokeAt: string; asleepMinutes: number; source: string; importedAt: number } | false;
  home?: string;
  morning?: { at: number; seconds?: number };
  /** Morning follow-up answers, keyed by flag id. */
  answers?: Record<string, boolean>;
  /** Checklist ticks, keyed `${itemId}:${slotIndex}`, valued by time. */
  ticks?: Record<string, number>;
  /** Ticks recorded well after the planned time, keyed like ticks, valued by when they were recorded. */
  ticksLate?: Record<string, number>;
  /** Parts of the day water was logged in: 1 morning, 2 afternoon, 4 evening. */
  waterParts?: number;
  /** Walking tagged as outdoors. */
  outdoors?: boolean;
  /** A night out was logged: a free meal and drinks, or either. */
  nightOut?: boolean;
  /** The day after a night out: a gentler step goal, and no shield spent if it's missed. */
  eased?: boolean;
  /** A planned rest day, set in the morning log. Only Today reads it; training and match numbers don't. */
  restDay?: boolean;
  /** Scores copied from a watch, 0 to 100. Kept as typed; nothing is worked out from them. */
  watch?: { sleep?: number; readiness?: number };
  /** Answered "No drinks" for this day. Blank stays not logged. */
  noDrinks?: boolean;
  /** Custom track values live in trackValues; notes for the day live here. */
  note?: string;
  /** v2: the place the day starts at (replaces home). */
  place?: string;
  /** Mid-day moves: from this time on the day follows the new place. */
  placeChanges?: { at: number; place: string }[];
  status?: Status;
  /** Checklist slots marked missed, keyed like ticks. */
  missed?: Record<string, true>;
  /** Food marked complete for the day. */
  foodDone?: boolean;
  /** Closed with food not all in (G g-unfinished): scored as logged, marked partial. */
  partial?: boolean;
  /** Close the day's seal: tonight's shape as it stood at the whistle (R5 c-lock). */
  seal?: DaySeal;
  /** Readiness answers. */
  energy?: number;
  stomach?: boolean;
  soreness?: Partial<Record<MuscleId, 1 | 2 | 3>>;
  /** The morning reveal played for this day. */
  revealedAt?: number;
  /** A creature's earned theme worn on this day, by creature id. */
  theme?: string;
  /** Matchday §5: tonight's lights-out pledge (minutes after midnight), or null for "Not tonight". */
  pledge?: { at: number | null };
  /** Matchday §5: the morning's "Caught the window?" answer. Shown in Reports; never feeds the match. */
  caughtWindow?: boolean;
  /** Matchday §5: marked as an office day (true) or not (false); unset follows the day's place. */
  office?: boolean;
  /** Matchday §5: the physio's question on a sick day. */
  physio?: 'better' | 'same' | 'worse';
}

/** Tonight's shape locked at Close the day; the morning match plays it. */
export interface DaySeal {
  at: number;
  values: Partial<Record<'Pace' | 'Power' | 'Fuel' | 'Rest' | 'Routine' | 'Shape', number>>;
  flags: Partial<Record<'Pace' | 'Power' | 'Fuel' | 'Rest' | 'Routine' | 'Shape', 'no-data' | 'not-logged'>>;
}

export type FoodUnit = 'g' | 'ml' | 'piece' | 'serving';

export interface Food {
  id: string;
  name: string;
  /** Shown after the amount, e.g. "cooked". */
  note?: string;
  unit: FoodUnit;
  /** For pieces: "piece", "egg", "bottle". */
  unitName?: string;
  unitPlural?: string;
  /** For servings: what one serving is, e.g. "2 roti, 1 katori dal". */
  servingDesc?: string;
  /** The amount the kcal and protein values are for: 100 for grams, 1 for pieces. */
  per: number;
  kcal: number;
  protein: number;
  defaultAmount: number;
  presets?: number[];
  step?: number;
  /** A home id, when the food is mostly eaten there. */
  home?: string;
  /** Outside dishes: small, regular and large as multiples of the usual amount. */
  sizes?: { s: number; m: number; l: number };
  archived?: boolean;
  /** For meat weighed in grams: whether the kcal and protein are for raw or cooked weight. */
  weighed?: 'raw' | 'cooked';
  createdAt: number;
}

export type EntryKind = 'food' | 'quick' | 'free' | 'drink' | 'bevel';

export interface FoodEntry {
  id: string;
  date: DayKey;
  meal: Meal;
  at: number;
  kind: EntryKind;
  bridgeMealId?: string;
  foodId?: string;
  name: string;
  amount?: number;
  portion: string;
  kcal: number;
  protein: number;
  drink?: { type: string; count: number };
  /** When it was eaten (at = when it was logged). */
  eatenAt?: number;
  proteinUnknown?: boolean;
  /** The kcal and protein were typed for this entry alone: they no longer follow the food and amount. */
  own?: boolean;
  /** Eaten out, logged light/medium/heavy (l-away, 11 Nov): the honest range; kcal and protein hold its middle. */
  range?: { size: 'light' | 'medium' | 'heavy'; kcal: [number, number]; protein: [number, number] };
  /** Logged from a pack's label (l-label, 11 Nov): what the label said, so the sum can be checked later. */
  label?: { basis: 'per100' | 'serving'; kcal: number; protein: number; servingG?: number; packG?: number; eatenG: number };
}

export type Side = 'L' | 'R' | 'both';

export interface TrainingSession {
  id: string;
  date: DayKey;
  session: string;
  planName: string;
  /** v3: the plan version the session was done under. */
  planVersion?: string;
  startedAt: number;
  endedAt?: number;
  /** When an imported session (Hevy, a past workout) was saved here, epoch ms. Absent on sessions logged live. */
  importedAt?: number;
  status: 'active' | 'done';
  /** Where it came from: this app (default), or a Hevy screenshot. */
  source?: 'app' | 'hevy';
  short: boolean;
  exercises: string[];
  swapped?: { from: string; to: string | null; reason: string }[];
  flags?: string[];
  notes?: string;
  tempo?: Record<string, boolean>;
  /** Readiness when the session started, to learn what the score predicts. */
  readiness?: number;
  /** v2: the readiness inputs at the start, -1…+1, for refitting the weights. */
  readinessX?: Partial<Record<string, number>>;
  context?: string[];
  quality?: number;
  /** Lifting and rest spans, in ms since epoch. */
  restLog?: { from: number; to: number; kind: 'lift' | 'rest' }[];
  /** v2: the rest running now, kept on the session so leaving the screen doesn't drop it. */
  activeRest?: { from: number; endsAt: number; total: number } | null;
  /** O42: the last set's time when "carry on" was answered after four quiet hours (so it is asked once). */
  quietAsked?: number;
  battery?: boolean;
  /** v2: the answer to each "Ready for heavier?" offer this session. */
  heavier?: Record<string, 'yes' | 'no'>;
  /** v2: the side picked first on per-side exercises without a lead side. */
  firstSide?: Record<string, 'L' | 'R'>;
  /** v2: big dials and chips instead of the keyboard. */
  tiredHands?: boolean;
  /** v2: part of a lighter week, one set fewer per exercise. */
  lighter?: boolean;
  /** v3: the live screens, or the set list. Live unless switched. */
  view?: 'live' | 'list';
  /** v3: the set being counted right now. */
  liveSet?: LiveCounter | null;
  /** v3: "Legs sore, 1–5?" before a session with leg work. At 4–5 leg work drops to one set. */
  legSoreness?: 1 | 2 | 3 | 4 | 5;
  /** v3: the Before screen was passed. */
  beforeDone?: boolean;
  /** v3: exercises whose guide was shown tonight. */
  guided?: string[];
  /** v3: when "Collars tight" was ticked, before the first over-the-face exercise. */
  collarCheckedAt?: number;
  /** v3: a note per exercise, for next time and the coach. */
  exNotes?: Record<string, string>;
  /** v3: exercises whose plate change or collar check was passed tonight. */
  platesSeen?: string[];
  /** v3: why the rest running now is the length it is. */
  restWhy?: string;
  /** Home or gym: which rotation this session belongs to. Absent on plans with one rotation. */
  place?: 'home' | 'gym';
  /** Half the sets, stopping 3 reps short, no record chasing: why (a lighter week, the first session back, a sick day). */
  half?: HalfWhy;
  /** "Start with the heavy block?" was taken: its exercises come first. */
  heavyFirst?: boolean;
  /** The "shoulders first" ask was shown, so it is asked once only. */
  protectAsked?: boolean;
  /** Tonight's load per exercise, picked on the set screen (gym kit has no plate table to suggest one). */
  loadSet?: Record<string, number>;
  /** A weight changed for one set only ("This set only"): the row it is for and the load. */
  loadOnce?: { key: string; kg: number };
  /** The first gym week's easy start: fewer sets, stopping a few reps short, while loads are found. */
  easy?: { sets: number; rir: number };
}

/** Why a session is at half sets. */
export type HalfWhy = 'lighter-week' | 'back' | 'sick';

/** The coach's five skip reasons (reply 8 Nov §2). */
export type SkipReason = 'pain' | 'worried' | 'no-kit' | 'time' | 'tired';

/** What a gym load's number means: the stack in its machine's unit, plates added, an assist, or kg. */
export type LoadUnit = 'kg' | 'lb' | 'stack' | 'plates' | 'assist-kg' | 'assist-lb' | 'assist-stack';

/** A body log entry: where it hurts or feels off, and when. During a set it carries the exercise, side and set. */
export interface BodyEntry {
  id: string;
  date: DayKey;
  at: number;
  part: string;
  side?: 'L' | 'R' | 'both';
  kind: BodyKind;
  note?: string;
  exerciseId?: string;
  exercise?: string;
  setNo?: number;
  setSide?: 'L' | 'R' | 'both';
  sessionId?: string;
}

/** 'felt': a whole-body entry (headache, constipation, stomach, a poor night; y-body, 11 Nov). */
export type BodyKind = 'pain' | 'strain' | 'sore' | 'tight' | 'felt';

export interface SetEntry {
  id: string;
  sessionId: string;
  date: DayKey;
  session: string;
  exerciseId: string;
  /** The name at the time, which records the variant too. */
  exercise: string;
  setNo: number;
  side: Side;
  /** Per dumbbell. Null for bodyweight and band work. */
  loadKg: number | null;
  band?: string;
  reps?: number;
  seconds?: number;
  tempo?: boolean;
  drop?: boolean;
  at: number;
  mark?: Mark;
  /** Skipped: counts as done for the flow, left out of every stat. */
  skipped?: boolean;
  /** 1 sloppy … 5 textbook. */
  form?: 1 | 2 | 3 | 4 | 5;
  cleanReps?: number;
  /** Reps in reserve: 0, 1, 2, 3 (3 = 3+). */
  rir?: number;
  faults?: string[];
  challenges?: string[];
  discomfort?: 'knee' | 'wrist' | 'shoulder' | 'back';
  /** Why the set was skipped, picked when skipping (the coach reads it in the export). */
  skipWhy?: SkipReason;
  /** Gym loads: what the number in loadKg means. Absent: kg per dumbbell (or total kg for a barbell). */
  loadUnit?: LoadUnit;
  /** Carries measured in steps. */
  steps?: number;
  firstSide?: 'L' | 'R';
  /** v3: the set timer, from the first tap to Set done (ms since epoch). */
  startedAt?: number;
  endedAt?: number;
  /** v3: the reps counted when the burn was marked; reps after it are past the burn. */
  burnAt?: number;
  /** v3: each form check from the plan: went well or slipped. Replaces the 1–5 form score. */
  checks?: Record<string, CheckMark>;
}

export type CheckMark = 'ok' | 'slip';

/** A set being counted on the live screen, kept on the session so leaving doesn't lose it. */
export interface LiveCounter {
  /** The row it counts. */
  key: string;
  taps: number[];
  burnAt?: number;
  /** When the set began: the Start set tap, else the first rep. */
  startedAt?: number;
  /** Started with Start set, not by a rep. */
  started?: boolean;
}

export type Mark = '!!' | '!' | '=';

export interface Measurement {
  id: string;
  date: DayKey;
  at: number;
  /** Inches, standing with the stomach tucked in. The long-running trend series. */
  waistStanding?: number;
  /** Inches, standing relaxed, breathing out: the reading waist-to-height uses. */
  waistRelaxed?: number;
  waistSlouched?: number;
  shoulders?: number;
  /** Inches, flexed, at the widest point. Entered at the four-weekly check-in. */
  armL?: number;
  armR?: number;
  /** The dead hang, in seconds: the strength retest. */
  hangSeconds?: number;
  /** Chin-ups in one go: the strength retest. */
  chinUps?: number;
  note?: string;
}

/** A celebration or notice already shown, so it never repeats. */
export interface Seen {
  id: string;
  at: number;
}

export interface Unlock {
  /** Achievement id. */
  id: string;
  at: number;
  date: DayKey;
  /** Unlocked in the first sweep over existing data, without a celebration. */
  quiet?: boolean;
}

export interface Win {
  id: string;
  date: DayKey;
  at: number;
  text: string;
}

export type Pose = 'front' | 'side' | 'back' | 'tshirt';

export interface CheckIn {
  id: string;
  date: DayKey;
  at: number;
  /** The t-shirt test, each 1 to 5. */
  tshirt?: { shoulders: number; arms: number; stomach: number };
  line?: string;
  measurementId?: string;
  photos: Partial<Record<Pose, string>>;
}

export interface Photo {
  id: string;
  checkinId: string;
  date: DayKey;
  pose: Pose;
  blob: Blob;
  width: number;
  height: number;
}

export interface Clip {
  id: string;
  sessionId: string;
  exerciseId: string;
  exercise: string;
  date: DayKey;
  at: number;
  blob: Blob;
  type: string;
  seconds?: number;
}

export type OccasionKind = 'festival' | 'wedding' | 'travel' | 'sick' | 'injured' | 'break' | 'other';

export interface Occasion {
  id: string;
  kind: OccasionKind;
  name: string;
  from: DayKey;
  to: DayKey;
}

/** One row per week, keyed by its Monday. */
export interface WeekNote {
  id: DayKey;
  oneThing?: string;
  /** Did last week's one thing happen? */
  done?: boolean;
  recapSeenAt?: number;
}

export interface TrackValue {
  id: string;
  trackId: string;
  date: DayKey;
  value: number;
  at: number;
}

/** Counts things you do in the app that leave no other trace, like a shake for a stat. */
export interface Counter {
  id: string;
  n: number;
  /** Distinct days it happened on. */
  days?: DayKey[];
  /** Distinct values seen, like the voices you've tried. */
  values?: string[];
  at?: number;
}

/** v2 tables. */
export interface UsageEvent {
  id?: number;
  at: number;
  kind: string;
  detail?: string;
}

export interface EditRecord {
  id?: number;
  at: number;
  table: string;
  rowId: string;
  before: unknown;
  after: unknown;
}

export interface AuditNote {
  id?: number;
  at: number;
  screen: string;
  text: string;
}

export interface ForecastRecord {
  id: string;
  kind: string;
  madeAt: number;
  targetDate: string;
  low: number;
  high: number;
  outcome?: number;
}

export interface ChartMarker {
  id: string;
  date: string;
  text: string;
  auto?: boolean;
}

/**
 * A route you've joined: the days it was walked, and how. One row per route, kept when it's set down or finished.
 * A span's `from` day counts; its `to` day (the day it was set down) doesn't.
 */
export interface RouteRun {
  id: string;
  spans: { from: DayKey; to?: DayKey }[];
  /** Book and film routes: walk with the story or with places only. */
  story?: 'story' | 'places';
  /** Set by "Pause the story here". */
  storyPauseKm?: number;
  /** An optional date you're aiming for. */
  target?: DayKey;
  /** Set when the finish moment is shown; once set, the route stays finished. */
  doneOn?: DayKey;
}

export interface WalkRecord {
  id: string;
  kind: 'journal' | 'camp' | 'structure' | 'souvenir' | 'quest';
  date: string;
  km?: number;
  text?: string;
  data?: Record<string, unknown>;
}

export interface SongRecord {
  id: string;
  at: number;
  artist: string;
  track: string;
}
