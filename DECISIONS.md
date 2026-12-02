# Health Bridge decisions

## Owner decisions

- Use the existing Health page layouts. Put Bridge controls under Settings → Backups and data.
- Connect the iPad and Health through Drive. Apply steps, meals and sleep. Keep existing manual values and allow the owner to override imported data.
- Attribute steps taken from midnight to 4 am to the previous Health day. The following day starts at 4 am.
- Keep settled Football results and Close snapshots. Keep private backups and day files out of source control.

## Implementation decisions

- The iPad uploads a rolling 14-day feed of steps, meals and sleep. Its direct Google Health sign-in and Drive sign-in have separate scopes and Keychain entries. Health uses the `drive.file` scope, with both OAuth clients registered in the same Google Cloud project.
- Health syncs while the tab is open and its Drive session is valid. The web access token lives in memory. Reopening or reloading starts a new session. Day files can also be imported offline through the same sheet.
- Hourly step buckets are deduplicated before summing. A step count is labelled Apple Health because a source name on an hourly bucket does not establish Fitbit exclusivity. A manual count can replace an imported count at any value.
- Sleep goes on the wake date. The existing Health log uses the measured start and wake times. Stage-derived sleep minutes are shown separately in the Bridge sheet. The user's rested answer stays part of the morning log.
- Bevel entries use upstream IDs. Imported rows have a labelled log time and an optional, separately entered eaten time. A similar manual entry within 90 minutes holds the Bevel entry for review. User edits and deletions are preserved on repeat imports.
- A local repair of a previously skipped window can update history. Import leaves completion flags, Close snapshots and stored matches alone.

# Hevy, custom workouts and treadmill decisions (2 Dec 2026)

Spec: `docs/superpowers/specs/2026-12-02-hevy-custom-workouts-treadmill.md`.

## Owner decisions

- Hevy for gym logging, Health for home logging.
- Hevy screenshots are read in the app, on the phone, with no API (1A).
- Treadmill and walk entries count toward the day's steps (2B).
- Custom workouts stay on the plan: new workouts, exercises added mid-session, past workouts (3A).
- Hevy weights are kg; the 120 kg machine pulldown is the real number.
- Late workouts count everywhere, Football included: the three missed ones lost matches and streaks undeservedly.
- Build on the painted-cards branch and ship it with the finished work.
- Protein 150 g, height 179 cm, chicken saved raw, salad per serving.

## Claude's calls

- The three missed workouts: 24 Nov (the "Day 1 log" routine, date from the coach's note, 17:30 for 75 min) and 1 Dec as
  G1, 2 Dec as G2. Same-kit exercises keep the plan's ids; others got new ids, kept apart until the owner merges them.
- Protein 150 g starts 3 Dec, so past days and today's rings don't change; calories unchanged.
- Food changes apply to new entries only; entries already logged keep their numbers.
- OCR model files ship with the app instead of loading from a CDN, so reading works offline and sends nothing out.
- Late credit keeps the better of the old and replayed result.

## Later the same day (2 Dec)

- Owner: no Football replay or make-up for the late workouts. Played matches stay as played; late sessions only fix
  Health's own counts (streaks, weekly counts, achievements, which read sessions live). Section D of the spec is dropped;
  `onLateSession` stays as an unused hook.
- Owner: a 22 Nov gym session also happened; Hevy didn't record its exercises. Added to the owner's backup as a done gym
  session with no sets (Claude's call: 17:00 for 75 min, workout "G").

## 3 Dec: food data fixes (owner's backup only, no code)

- Owner: fix the old chicken and salad entries and the likely duplicates; the 23 Nov 1,119 kcal Bevel entry was a
  double entry; the 26 Nov night out really was three heavy plates; calorie band 2,000–2,150 from 3 Dec.
- Owner: the 24 Nov "Day 1 log" Hevy routine holds the actual sets (logged into a routine before learning how Hevy
  workouts work), so its numbers are real.
- Claude's calls: this one reverses the 2 Dec call "food changes apply to new entries only". Past chicken entries now
  use the raw values (×120/165 kcal, ×22.5/31 protein), and a past salad of "100 g" counts as one 300 g serving. Three
  more Bevel copies with the same kcal as a Health entry that day were removed (22 Nov 567, 23 Nov 81 and 141). Each
  removed Bevel meal is marked `keep-manual` so the bridge never re-adds it. Every change is in the app's edit history.
  Result: `health-backup-2026-12-03-food-fixed.json`.

# Reminders wired back in (3 Dec 2026)

Spec: `docs/superpowers/specs/2026-12-03-reminders-rewire.md`. Found by an audit after the owner got no waist reminder on
30 Nov: the due card was dropped from Today on 19 Nov (2985b5e), and the only waist rule was a Sunday one.

## Owner decisions

- Waist on Monday, the coach's day, fasted and next to the weigh-in; the reading counts toward the week that just
  ended (2A).
- The waist lives in the morning log on its day, with no card on Home (3B).
- Check-in every 4 weeks from the last one (4A).
- The check-in adds left and right arms and the strength retest (dead hang, chin-ups), prompted on Today's Next card on
  its day and on You until done (5B).
- Bevel meals awaiting review get a line on You (6A).

## Claude's calls

- The waist stays due Tuesday to Sunday if Monday is missed. If the morning log is already done, a "Waist to come" row
  (like "Weigh-in to come") appears, not a card.
- A Monday reading closes the previous week's story and also counts for the new week. Readings keep their real date.
- 4 weeks means 28 days. `settings.checkInDay` is ignored but kept for old backups.
- The check-in ranks below an open morning log and above the protein moment on Next.
- `DueCard` is removed instead of kept unmounted. Still no OS notifications.
