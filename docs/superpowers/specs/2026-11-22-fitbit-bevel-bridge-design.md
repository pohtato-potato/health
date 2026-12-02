# Fitbit and Bevel in Health: the iPad bridge

Date: 2026-11-22. Status: draft for the owner's approval.

## Why

The owner got a Fitbit on 22 Nov 2026. Their data now flows Fitbit → Google Health → Apple Health on the iPad, and Bevel reads it there. Bevel makes food logging easy: a recipe that is voice-typed comes back with calories, macros and micronutrients within about ±5 kcal of the owner's own sums. Google and Bevel also offer much deeper analysis than Health does. The owner wants the best of this inside Health without giving up Health's own rules, so that steps, sleep and food stop being typed by hand and the app can learn from far more data.

## Goals

- Steps, sleep and the body numbers Fitbit records reach Health without typing.
- Bevel's meals reach Health with their kcal, macros and micronutrients, one entry per real meal.
- Tracks and Insights get the new signals (resting heart rate, HRV, sleep stages, micronutrients) and the cross-checks between them, each showing its working.
- Health stays a web app on the S23.

## Non-goals

- Energy balance (calories in against calories out). It stays in Bevel (owner, round 2).
- A readiness score or readiness page (D2 A).
- Any change to Football (D4 A).
- An Android shell or Health Connect reading. Food that comes through Health Connect is unusable: Bevel's meals arrive as many unnamed "default" logs, many of them zero kcal, with no micronutrients (owner check, 22 Nov).
- The read-only iPad view and its game. That is a separate brainstorm.

## Anti-goals (a failure even if it works)

- A number changes silently, or an imported value overwrites one the owner typed.
- "Not synced" shows as zero.
- Anything rewards eating less or nags about a bad day.
- The owner has to fix the iPad sync more than about once a month.

## Approaches considered

- **A. iPad bridge + Google Drive (picked by the owner).** A small native iPad app reads HealthKit and writes daily files to a Drive folder, and Health on the S23 reads them. One bridge covers both Fitbit and Bevel, and Health stays a web app. Cost: data is only as fresh as the iPad's last sync.
- **B. Bridge + an Android shell reading Health Connect.** Adds live steps and sleep on the phone. Rejected for now: about 1.5× the work and two native apps, for daytime freshness the evening-logging habit doesn't need. Can be added later without redoing A.
- **C. The whole of Health running natively on the iPad too.** Rejected: it needs a two-way sync of every record with conflict rules (about 3–4× the work, real risk to logged data) for logging the owner doesn't do on the iPad.

## Settled with the owner

- Approach A (round 3). The owner has a developer licence and can sign and install IPAs.
- Food comes from Bevel through Apple Health (D3 A). The iPad check showed all macros, all micronutrients and exactly 3 meals, without names. Names are given in Health.
- Fitbit data fills what is typed today (steps, sleep) and feeds Tracks and Insights (D2 A).
- Steps follow Health's existing rule: steps before 04:00 count for the previous day (`DAY_STARTS_AT_MIN` in `src/domain/dates.ts`).
- Drive is the transport, the way Logbook and Media already use it.

## Design

### Data flow

```
Fitbit ─► Google Health ─► Apple Health (iPad) ◄─ Bevel
                                 │ HealthKit (read only)
                           Health Bridge (iPad app)
                                 │ one JSON file per day
                        Google Drive "Health bridge" folder
                                 │ drive.file
                         Health web app (S23)
```

### The bridge (iPad)

- Native SwiftUI app, its own project at `~/Downloads/claude code/health-bridge/`. One screen: Sync now, last sync time, and per day what was sent (steps, sleep, meals count), plus the Google account it writes to.
- Reads only, never writes to HealthKit. Types:
  - step count (hourly totals);
  - sleep analysis with stages;
  - resting heart rate and HRV (SDNN);
  - heart rate: hourly min, mean and max outside workouts, and every sample during a workout or during a Health training session's time window;
  - workouts: type, start, end, energy, and intensity or heart-zone minutes where present;
  - body mass;
  - every dietary type Bevel writes (energy, protein, carbs, fat, fibre, sugar, sodium, vitamins and minerals).
- **Meals:** one meal = one HealthKit food correlation when Bevel writes them. Otherwise, the dietary samples from Bevel that share a start time form one meal. The meal keeps the HealthKit UUID(s), so it has a stable id across syncs.
- Sends raw, time-stamped data with the iPad's timezone offset. All day-boundary rules live in Health, not in the bridge.
- **Each sync rewrites the last 14 days.** This catches late Fitbit data and edits or deletions in Bevel. Files: `day-YYYY-MM-DD.json` and a small `index.json` (last sync, days written, bridge version).
- **When it runs:** on opening the app and on Sync now. It also runs in the background where iOS allows (HealthKit background delivery for steps, sleep and food; a background refresh task). Background runs are best-effort, and the screen says when the last one ran.
- **Google sign-in:** Sign in with PKCE through the system browser sheet, `drive.file` scope only, with a refresh token kept in the Keychain.

### Health (S23)

- **New source:** `src/sources/bridge.ts`. It follows Logbook's `src/sources/google.ts` and `drive.ts` pattern: token sign-in with `drive.file`, a visible folder. Health keeps its own copy of that code, since the repos are separate. Health reads `index.json` when opened, and from a Sync row in Settings, then reads the changed day files.
- **Google client IDs:** come from the private starter file, never the repo, the same as other keys. Hourly step buckets line up with the 04:00 boundary. On trips, each sample's own timezone offset decides its day.
- **Storage:** a new Dexie table for imported samples, keyed by HealthKit UUID, so re-imports replace instead of adding again. A provenance flag on each field it fills (`source: 'fitbit' | 'bevel'`). Migration is additive.
- **Steps:**
  - Hourly totals are summed into Health days using `DAY_STARTS_AT_MIN`.
  - An empty day is filled.
  - A day the owner typed is never overwritten: the morning log shows "Fitbit says 9,842 · use it?".
  - `stepsFinal` is set once a later sync no longer changes that day.
  - Steps from the bridge are not `stepsEstimated`.
  - The Samsung Health copy hints change to the bridge.
- **Sleep:**
  - The main sleep session fills `asleep` and `woke` when they are empty, following the same never-overwrite rule as steps.
  - Rested and soreness are still asked in the morning log.
  - Stages are stored for Tracks and Insights.
- **Food:**
  - Each Bevel meal becomes one entry of a new kind, `'bevel'`, with kcal, protein and a `nutrients` map (carbs, fat, fibre, micronutrients).
  - The meal bucket comes from the eaten time against the owner's meal times.
  - An unnamed meal shows as "Meal at 8:42 pm" in a quieter style until named.
  - The owner can give it a name and move it to another bucket. Both are kept locally by meal id and survive re-imports.
  - kcal and nutrients are read-only in Health, and changes are made in Bevel.
  - A meal deleted in Bevel disappears on the next sync, within the 14-day window.
  - Health's own food search and Quick kcal stay as they are.
- **Honest data:**
  - A day with no bridge file shows as "not synced", never 0.
  - The import never changes a typed value.
  - Each import writes an `EditRecord`-style line, so the audit pack shows what came from where.
- **Session heart view (owner, 3A):** after a training session, Health lines up Fitbit's heart rate with the session's `restLog` lift and rest spans. It shows:
  - peak heart rate per set;
  - how far and how fast heart rate fell in each rest;
  - time in each heart zone;
  - a session load figure.

  It appears on the past-session page once the bridge has synced that window, and says "heart data not synced yet" until then. It is never live: live heart rate during sets would need the Android shell (approach B), which is out of scope.
- **Fitbit activities (owner, 3C):** workouts Fitbit detects (walks, cardio, sports) become their own read-only entries, with type, length and intensity. A detected workout that overlaps a Health training session is attached to that session instead. Activities feed Tracks and Insights, for example a long walk against the next day's set quality.
- **Later, not now:** learned rest lengths from heart-rate recovery (3B) once the session heart view has a few weeks of data. Live heart rate (3D) only if the heart view shows it would change what happens mid-set.
- **Tracks:** new tracks for resting heart rate, HRV, sleep stages and macros/micronutrients per day. They use the existing track page pattern.
- **Insights:**
  - New cross-checks in `src/domain/insights.ts`: sleep against the next session's set quality, protein against next-day soreness and HRV, office days against resting heart rate and steps, meal timing against sleep onset.
  - Each is a pure function with a minimum-data threshold. Each states its method, and says "not enough data yet" until it is met.
  - Plain voice: no Gremlin lines on body data.
- **PRODUCT.md:** add Google Drive (owner's own folder, `drive.file` only) to the approved exceptions, and note that health data now passes through the owner's Drive.

## To verify before planning

1. That a `drive.file` file written by the iPad client can be read by the web client in the same Google Cloud project. If not, the web app picks the folder once through the Drive picker.
2. That the Google project can sit in "production" status with only `drive.file`, so the iPad's refresh token does not expire every 7 days.
3. Whether Bevel writes food correlations or loose samples (decides meal grouping), and whether any name is in the metadata.
4. Which Fitbit types Google Health actually writes to Apple Health (HRV and resting heart rate in particular). Tracks only appear for types that arrive.
6. Which of Google Health's own workout figures cross to Apple Health. The owner's 22 Nov screen shows overall effort (1–10 with a label), cardio load, zone minutes against a goal, personalised zones (light, moderate, vigorous, peak), average heart rate, energy, duration and a written summary. Expect only duration, energy and the heart-rate samples to cross. Health then works out its own zones and load from the samples, states its method, and labels them as Health's figures, never Google's.
5. How fine-grained the workout heart rate is once it reaches Apple Health (every second, every few seconds, or thinned out), and whether Fitbit's exercise type and intensity survive the trip. The per-set view needs samples at least every ~10 s. If they arrive coarser, the view falls back to per-session zones only.

## Left to the builder

- Exact JSON field names, the Dexie version number, the background task identifiers.
- The visual design of new tracks, insights and the Sync row, which follows the existing pages and DESIGN.md. Any genuinely new screen goes through the owner's board process first.
- Test fixtures: a recorded day file from the real iPad once the bridge exists.
