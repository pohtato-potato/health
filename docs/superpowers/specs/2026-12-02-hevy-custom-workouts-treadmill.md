# Hevy screenshots, custom workouts, treadmill and late training credit

*2 Dec 2026. Owner's answers in DECISIONS.md ("Hevy, custom workouts and treadmill"). Built on `feat/painted-cards`.*

The owner logs gym days in Hevy and home days in Health. Three gym workouts (24 Nov, 1 Dec, 2 Dec) never reached
Health, so Train, streaks and Football treated them as missed. They were put back by hand into a backup on 2 Dec. This
spec makes that possible in the app, with no API and no network.

## A. Read a Hevy screenshot (owner: 1A)

- **Where:** Train → "Add from Hevy", and the same item in Train's session-settings sheet. Pick one or more screenshots
  (`<input type="file" accept="image/*" multiple>`).
- **Reading:** `tesseract.js` runs on the phone. The English model and worker are served from the app itself
  (`public/ocr/`), lazy-loaded only when the reader opens, and cached by the service worker. No CDN or network call.
- **Parsing:** a pure function from OCR lines to a workout, unit-tested on text fixtures taken from the three 2 Dec
  screenshots (kept as text, never the images, in `tests/fixtures/hevy/`). Hevy's layout:
  - Workout page: `Workout Detail`, a date line like `Tuesday, Dec 1, 2026, 17:35`, then `Time 1h 33min`,
    `Volume 4,595 kg`, `Sets 11`. Routine page: `Routine`, a title, `Created by …`; no date or time.
  - Skip the Muscle Split block, the like/comment row, `Edit Workout`, and the bottom bar (`Home Workout Profile`).
  - Each exercise is a name line followed by a column header. Rows by header:
    `SET WEIGHT & REPS` → `1 100 kg x 10`; `SET KG REPS` (routine) → `1 70 20`; `SET DURATION` → `1 30s`;
    `SET TIME` → `1 00:18`; `SET REPS` → `1 12`; `SET DISTANCE & DURATION` → `1 1 km - 0s` or `1 2.5 km - 20min`.
    Weights may be decimals (`7.5 kg`). Accept `x`, `×` and common OCR slips (`X`, `*`, `l`/`1`, `O`/`0` in numbers).
  - Several screenshots of one long workout join into one: an exercise whose name repeats at the top of the next
    screenshot continues it, and a set number already read is not read twice.
  - Check the parse against Hevy's own totals where present: the set count and the volume (sum of kg × reps). If they
    disagree, say so on the check screen.
- **Check screen** (nothing is saved before it): date (from the page; required for a routine), start time and length,
  place (gym), which workout it was (best overlap with the plan's sessions in the gym rotation, or "Other gym
  workout"), and each exercise with what it maps to: a plan exercise, one used before, or a new exercise (name, load
  kind, measure). Every set is editable. Rows the parser was unsure of are marked. A workout with the same date and
  start time already saved is flagged as a duplicate.
- **Saving:** the same shape as the 2 Dec hand import: one `TrainingSession` (`place: 'gym'`, `status: 'done'`,
  `notes: 'From Hevy'`, `source: 'hevy'`) and one `SetEntry` per set (`side: 'both'`, machine and cable numbers with
  `loadUnit: 'kg'`, dumbbells as kg per dumbbell, holds in `seconds`). Treadmill and other cardio rows become cardio
  entries (C). Mappings are remembered (`settings.hevyNames`: Hevy name → exercise id), seeded with the 15 mappings used
  on 2 Dec (below).
- After saving, late credit (D) runs for that date.

Seed mappings: Chest Press (Machine) → `chest-press`; Lat Pulldown (Cable) → `lat-pulldown`; Triceps Rope Pushdown →
`rope-pushdown`; Seated Row (Machine) → `machine-row`; Hammer Curl (Dumbbell) → `hammer-curl`; Butterfly (Pec Deck) →
`pec-deck-fly`; Lat Pulldown (Machine) → `machine-pulldown`; Reverse Grip Lat Pulldown (Cable) →
`reverse-grip-pulldown`; Seated Palms Up Wrist Curl → `gym-wrist-curl`; Shoulder Press (Machine Plates) →
`machine-shoulder-press`; Preacher Curl (Dumbbell) → `db-preacher-curl`; Triceps Pushdown → `triceps-pushdown`; Leg Raise
Parallel Bars → `leg-raise`; Dead Hang → `dead-hang`; Chin Up → `chin-up`; Treadmill → cardio.

## B. Custom workouts and exercises (owner: 3A)

- **Exercise library** (`settings.exerciseLibrary: ExerciseDef[]`): exercises that exist outside the plan's sessions,
  so ids like `pec-deck-fly` have a name, load kind, measure and muscle `family`/`kit` tags (sets per muscle, cards and
  records then count them). Seed it with the 2 Dec Hevy exercises: pec-deck-fly (machine, push-horizontal),
  machine-pulldown (machine, pull-vertical), reverse-grip-pulldown (cable, pull-vertical), gym-wrist-curl (dumbbell,
  grip), machine-shoulder-press (machine, shoulders), db-preacher-curl (dumbbell, biceps), triceps-pushdown (cable,
  triceps), leg-raise (bodyweight, core), dead-hang (bodyweight, grip, seconds), chin-up (bodyweight, pull-vertical).
  `findExercise` looks in the plan, then the library.
- **New workout:** the plan editor gets "+ New workout": name, home or gym, focus. It joins that place's rotation and
  shows on Train like G1/H1. A workout can be removed (confirm; its history stays).
- **Add an exercise mid-session:** "+ Add an exercise" in a running session: pick from the plan, the library, or make a
  new one (name, load kind, measure, sets, range). "Keep it in this workout" also saves it into the plan session.
- **Log a past workout:** Train → "Log a past workout": a date up to 14 days back, which workout, then the set list (no
  timers; times optional). Saves on that date, then late credit (D) runs.
- `validatePlan` accepts all of the above. No plan exercises or numbers are written into code or tests beyond seeds.

## C. Treadmill and cardio (owner: 2B, counts toward steps)

- **Cardio entries:** a new table `cardio` (`id, date, sessionId?, kind, minutes?, km?, speedKmh?, inclinePct?, steps?,
  at, source: 'app' | 'hevy'`), in backups (`TABLES`), the export workbook (a Cardio sheet) and restore. Dexie version
  bump with no change to existing tables.
- **Logging:** "+ Cardio" in a session (gym or home) and in the past-workout log: treadmill, walk, cycle, cross-trainer;
  time, distance, speed and incline, any two of time/distance/speed fill the third.
- **Steps (2B):** treadmill and walk entries add steps to that day: from km with the app's own stride (the one
  kilometre figure in `src/domain/walk.ts`; never a second steps↔km formula), else from minutes × speed. Shown as
  "+N from the treadmill" wherever the day's steps are broken down, and counted in rings, Pace and the Walk. A Hevy
  treadmill row with 0 s and a distance still counts its distance.

## D. Late training credit (owner: "should have counted; lost matches and streaks undeservedly")

- A done session on a day whose Brabo match was already played with a lower Power than the day now earns
  (`powerFromTraining`) means that match was played on wrong data. Replay it with its own seed and everything else as
  it was, with the corrected Power (and Pace, if cardio steps raise it). Keep the better result of the two: late data
  only adds. If the result changes, the score, result and table follow, points and prize money are settled through the
  existing paths, and a news line says why ("Result put right: the 1 Dec session was logged late").
- Runs once after a restore or import, after a Hevy save, and after a past workout is saved. Idempotent: a match is
  put right at most once per late session.
- If a faithful replay of a past match is not possible from what is stored, stop and report; never invent a result.
- Training streaks, weekly counts and achievements read sessions, so they should recover by themselves; confirm with
  tests on the 2 Dec backup shape (made-up data in tests, never the owner's backup).

## Out of scope now

Reading Hevy through a share sheet straight into Health (PWA share target); a Hevy CSV import.
