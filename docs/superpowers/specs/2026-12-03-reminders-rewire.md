# Reminders wired back in: Monday waist, 4-weekly check-in, Bevel review

*3 Dec 2026. Owner's answers in DECISIONS.md ("Reminders wired back in"). Branch `feat/reminders-rewire` from `main` at 362449f.*

## Why

The owner got no reminder to measure their waist on Monday 30 Nov. A read-only audit on 3 Dec found:

- The only waist rule is a **Sunday** rule (`src/screens/today/DueCard.tsx:20`, `weekday(today) === 6`). The coach's tracking guide says Monday.
- `DueCard` (Sunday waist and the monthly "Medical day") was removed from `Today.tsx` in 2985b5e (19 Nov, "fewer extras"). It is now only imported by tests. The check-in banner and the You due line were already removed or filtered in 9f3c74b (9 Nov), so the check-in has no live prompt either.
- The weekly story's waist card (`src/screens/reports/WeeklyStory.tsx:109-119`) uses `weekStart(today)` and saves with `date: today`. On a Monday it files the reading into the new week, not the story week.
- There are three check-in cadences: calendar month on `checkInDay` (`src/domain/checkinSchedule.ts`), last + 30 days (`src/screens/Photos.tsx:23-26`), and "four weeks" copy.
- Bevel meals that may duplicate a Health entry wait in a review that only Settings → Health Bridge shows (`src/sheets/BridgeSyncSheet.tsx`). 10 such meals were waiting on 3 Dec.
- There is no strength-benchmark retest prompt and no arms field, though the coach asks for both every 4 weeks.

The app never sends OS notifications ("Never notifications", `Banners.tsx:34`). That stays: everything below is in-app.

## A. Monday waist (owner: 2A, 3B)

1. **Due rule.** The waist is due on **Monday**. It stays due Tuesday to Sunday of that week until a reading (`waistStanding` or `waistRelaxed`) is saved with a date in that Monday–Sunday week. One pure function in `src/domain/` (for example `waistDue(today, measurements)`), unit-tested.
2. **In the morning log.** On a day the waist is due, `src/sheets/MorningLog.tsx` shows a waist block next to the weight. It has two optional inch fields, **tucked** (`waistStanding`) and **relaxed** (`waistRelaxed`), with step 0.1 and the last reading as a hint. One line of guidance goes with it: "At the navel, after the loo, before food." Saving it writes a `Measurement` dated today, merging into an existing same-day measurement if there is one. The morning log still saves without it.
3. **When the morning log is already done.** If the waist is still due, Today shows a **"Waist to come · Add it"** row in the same place and style as the existing "Weigh-in to come" row (`src/screens/Today.tsx:296-301`). It is a row, not a card: Home stays as the 19 Nov redesign left it. "Add it" opens a small sheet with the same two fields, or the morning log scrolled to them.
4. **The weekly story.** The story for week W (Mon–Sun) counts a waist reading dated inside W **or on the Monday after W**: a Monday reading closes the week that just ended. The story's waist card uses that window for "this week" and "last time". It keeps saving with today's real date (never back-dated). A single Monday reading therefore satisfies both rule 1 for the new week and the story of the week that ended.
5. Copy says "Monday waist" wherever "Sunday waist" appeared.
6. `DueCard.tsx` is superseded because Home shows no due card. Remove it and its isolated UI test. Move its logic tests to the new functions.

## B. Check-in every 4 weeks (owner: 4A, 5B)

1. **One rule.** A check-in is due **28 days after the last check-in's date**, and stays due until a new one is saved. With no check-in yet, it is due 3 days after `settings.createdAt` (as now). It replaces `checkInDue`'s calendar-month rule, `nextCheckInDate` (+30) in `Photos.tsx` and the "four weeks" copy. Everything (You, More sheet, Photos, Shape, Today) reads one function. `settings.checkInDay` stays in the type for old backups but is ignored.
2. **Prompt on Today.** On and after the due day, until it is done, the **Next** card (`todayMoment` / `MomentCard`) offers it, for example: "Check-in day: photos, T-shirt, tape, arms, and the hang and chin-up test", with "Open" going to `/checkin`. It ranks below an open morning log and above the protein moment.
3. **Prompt on You.** Stop filtering the `checkin` due item (`src/screens/You.tsx:74`), so "Your check-in is due" shows until it is done.
4. **What the check-in records.** As now (photos, T-shirt rating, waist tucked and relaxed, shoulders), plus four new optional `Measurement` fields:
   - `armL`, `armR`: inches, flexed, at the widest point;
   - `hangSeconds`: dead hang, seconds;
   - `chinUps`: count.

   These fields are entered in the check-in flow (`src/screens/CheckIn.tsx` and `src/screens/checkin/`). Shape shows each one's latest value and its change since the previous reading. They travel in backups (the `measurements` table already does) and in the export workbook if it has a measurements sheet.

## C. Bevel review on You (owner: 6A)

When `reviewBridgeMeals()` returns any meals, You shows a due line: "N Bevel meals to check". It opens the existing review in `BridgeSyncSheet`. Add a `'bridge'` id to `DueItem`. Leave the Settings entry as it is.

## Tests and checks

- Write the tests first for each rule: the waist due window, the story window, check-in at 28 days, the Next-moment order, and the You lines.
- Add render tests proving the prompts actually appear:
  - on a Monday, Today or the morning log shows the waist;
  - on a due day, Today's Next shows the check-in;
  - You shows the check-in and Bevel lines.

  No test may assert that a prompt is absent unless the spec says it should be.
- Update existing tests that encode the old Sunday or calendar rules (`tests/release1-ui.test.tsx`, `tests/due-lines.test.ts`, `tests/today-banners.test.ts`, `tests/redesign/home-fixes.test.tsx`), and keep `home-fixes`' "no due card on Home" intent.
- `npx vitest run`, the typecheck and `npm run build` must all pass. Never put the owner's data in tests.

## Out of scope

OS or push notifications; reminders for checklist items; the dead `steps`/`stepsMissing` moments and the unused `occasion` banner priority.
