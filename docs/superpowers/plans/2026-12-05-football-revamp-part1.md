# Football revamp part 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every Brabo match waits until watched, replays go, results never leak, Power counts records and volume without punishing data gaps, league draws exist, and the known Football bugs are fixed.

**Architecture:** `save.paused` (one match) becomes `save.waiting` (an ordered list of `PausedMatch`). The 4 am loop sets up every Brabo match into the list and finishes one only when a later setup needs its result. Stored matches open their full-time page; the old broadcast replay and the catch-up reel are deleted. Press and news templates declare which results they fit. Power gets a second rule, used from season 2.

**Tech Stack:** TypeScript, React 19, Dexie 4 (IndexedDB), Vitest with `fake-indexeddb` and server rendering for screen tests. Vite.

**Spec:** `docs/superpowers/specs/2026-12-05-football-revamp-part1-design.md` (overview beside it). Decisions: `../Football shared/decisions/DECISIONS.md` (outside the repo).

## Global Constraints

- Work on branch `claude/football-revamp-part1` from `main` (7634fcd). One commit per task. Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Honest dice: Tonight's percentage and the result come from the same engine input; seeds never change for an input that didn't change.
- Stored matches are never rewritten except by the migration in Task 5 (adding `ended`).
- Old backups (20 Oct, 2 Dec, 5 Dec) restore and play on. Bump the Dexie schema only if an index changes (adding fields to `fbSave` needs no bump).
- No OS notifications. No reduced-motion variants.
- Tests use made-up dates (2030-…) and round numbers. Never commit a backup (`health-backup-*.json` is ignored; keep it that way).
- `npm test`, `npm run typecheck`, `npm run build` pass at the end of every task.
- Copy follows the app's voice: plain, short, sentence case.
- Match screen accessibility: no new motion; the existing live-screen crash test (negative elapsed time) keeps passing.

## Review Focus

1. **The app closed for 7 days with a cup tie in the middle.** Expect 7+ waiting matches in date order, with only the match the cup draw needs finished by the assistant, and the owner told on Tonight. Test in Task 7.
2. **An old backup restored with `paused` set mid-match (picks and half-time made).** Expect it to become the first waiting match with its picks, `half2` and `halfSeen` intact. Test in Task 6.
3. **Leaving the live screen mid-match and coming back the next day after a new match was added.** Expect the same match to resume (the head of the list), not the newest. Test in Task 6.
4. **Two tabs: one finishes a waiting match while the other has it open.** Expect the second tab's finish to be a no-op returning the stored match (the existing `saveWorld` guard, now keyed by match id). Test in Task 6.
5. **"Close the day" before 4 am with matches already waiting.** Expect Tonight's percentage to be for the head of the list, and the closed day's own match to join the end of the list at the next fold. Test in Task 7.

---

### Task 1: Press and news lines fit the result

**Files:**
- Modify: `src/football/data/press.ts` (the `PressItem` type, the `P(...)` helper, the `rival` and other result-assuming entries), `src/football/data/backpage.ts`, `src/football/data/studio.ts` (same `fits` tagging where a line assumes a result), `src/football/news.ts` (`Entry`, `pickLine`)
- Test: `tests/football/news-result-fit.test.ts`

**Interfaces:**
- Produces: `type Fit = 'win' | 'draw' | 'loss' | 'pens-won' | 'pens-lost'`; `PressItem.fits?: Fit[]` (absent = fits any result); `Facts.fit?: Fit`; `pickLine` never returns an entry whose `fits` excludes `facts.fit`.

- [ ] **Step 1: Write the failing test.** For every template in `allTemplates('press' | 'back' | 'studio')` and every `Fit`, call `pickLine` with a facts object whose `situation` is the template's group and `fit` is that result; assert the picked entry's `fits` is absent or includes the fit. Add the regression: `situation: 'rival', result: 'loss', fit: 'loss'` must never return the text `Beating {opp} again. What does it mean?`.
- [ ] **Step 2: Run** `npx vitest run tests/football/news-result-fit.test.ts`. Expected: FAIL (rival win lines picked for a loss).
- [ ] **Step 3: Implement.** Add `fits` to `PressItem` and the bank `Entry`; tag every line that names or implies a result (the whole `rival` group: "Beating {opp} again", "Their manager said you were lucky … Also we won" → `['win','pens-won']`; write 3 loss lines and 2 draw lines for `rival` in the existing joking voice, plus 2 straight ones, per the owner's "not all press has to be jokes"). In `pickLine`, add `(!e.fits || !facts.fit || e.fits.includes(facts.fit))` to `fits(e)`. Set `facts.fit` where the night's facts are built (search `situation:` in `src/football/store/play.ts` and `papers.ts`) from the stored result and `pens`.
- [ ] **Step 4: Run** the test, then `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `fix(football): press and news lines fit the result`.

### Task 2: Settings → Football, and one route list

**Files:**
- Modify: `src/screens/Settings.tsx:223` (go to `/football/story` with `{ view: 'settings' }`), `src/App.tsx:151` (drop `/football/settings`)
- Test: `tests/football/routes.test.ts` (extend)

**Interfaces:**
- Produces: none new.

- [ ] **Step 1: Write the failing test** `every Football path in App's route table is handled by Football.tsx`: collect App's `/football…` keys; for each, render the `Football` router (server rendering, as `routes.test.ts` does) at that hash and assert it does not fall through to Tonight unless the path is `/football`. Plus: Settings' Football row navigates to `#/football/story?view=settings`.
- [ ] **Step 2: Run** `npx vitest run tests/football/routes.test.ts`. Expected: FAIL on `/football/settings`.
- [ ] **Step 3: Implement** the two edits.
- [ ] **Step 4: Run** the test and `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `fix(football): settings row opens Football settings`.

### Task 3: Loan market count and the lost deal

**Files:**
- Modify: `src/screens/football/club/Deals.tsx:32` (count with `loanLeads(s?.desk, s?.redrawn?.on)` and the `l.day < today` rule, through one shared helper), `src/football/store/market.ts` (export the helper), `src/football/desk/jobs/leads.ts:8` (`leadTaken`), `src/football/desk/fold.ts:41` (record the fall-through)
- Test: `tests/football/deals.test.tsx` (extend), `tests/football/desk-db.test.ts` (extend)

**Interfaces:**
- Produces: `marketLeads(save: FbSave, date: DayKey): Lead[]` in `store/market.ts`, used by `marketViewOf`, the Deals door and `MarketDoor`; `Effect` kind `{ kind: 'deal-fell'; talk: string; n: number }` written by `foldDeal` when the budget is short.

- [ ] **Step 1: Write the failing tests.** (a) A save whose only lead is dated before `redrawn.on`: the Deals door shows "scouts find players", not "1 scouted". (b) A deal folded with `budget < fee`: afterwards `leadTaken(view, key)` is false and the target is listed by `talkList` after the 7-day wait.
- [ ] **Step 2: Run** both files. Expected: FAIL.
- [ ] **Step 3: Implement.** `leadTaken` counts a `deal` only if no later `deal-fell` with the same `talk` and `n` exists. Delete the unused `MarketDoor` export or switch it to `marketLeads`.
- [ ] **Step 4: Run** the tests and `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `fix(football): market count matches the market; a fallen deal frees the target`.

### Task 4: League draws

**Files:**
- Modify: `src/football/store/play.ts:812-813` (penalties only for cup, play-off, continental knockout and world-cup knockout comps; never `league`), and whatever the diagnosis finds in the assistant's calls (`pausedInput` path, `src/football/rotation/night.ts` `assistantTactic`, the call picker)
- Test: `tests/football/draws.test.ts`, `tests/football/league-sim.test.ts` (rerun bands)

**Interfaces:**
- Produces: `penaltyComps: ReadonlySet<Comp>` exported from `store/play.ts`.

- [ ] **Step 1: Write the failing tests.** (a) `a level league match is stored as a draw`: play a league night whose engine input is seeded to end level (find a seed in the test with `playMatch`); assert `result === 'D'`, no `pens`, 1 point each in the table. (b) `draw share over a season`: simulate 22 Brabo league matches through the store path (`playDueDone` with `finishPaused` as the next 4 am would, then again with the assistant finishing); assert the draw share is within 5 points of the mean draw share `chanceOf` gives for those same inputs.
- [ ] **Step 2: Run** `npx vitest run tests/football/draws.test.ts`. Expected: (a) FAIL; (b) FAIL.
- [ ] **Step 3: Diagnose (b)** before changing anything else: log, for the simulated level-at-80′ matches, which calls the assistant made. If its calls chase a winner when level, make the assistant take the best odds of *not losing* when level after 75′ (the shown odds stay the odds used). Write the cause in the commit message.
- [ ] **Step 4: Implement** `penaltyComps` and the fix from Step 3.
- [ ] **Step 5: Run** the tests, `tests/football/chance.test.ts`, `tests/football/odds.test.ts`, then `npm test`. Expected: PASS.
- [ ] **Step 6: Rerun the placing simulation** (`tests/football/rating-sim.test.ts`, `league-sim.test.ts`). If bands move, put new band values behind `seasonNo >= 2` in `src/football/pyramid/shape.ts` so season 1's table is not reshuffled.
- [ ] **Step 7: Commit** `fix(football): league matches can end level`.

### Task 5: How a match ended

**Files:**
- Modify: `src/football/store/tables.ts` (`StoredMatch`), `src/football/store/play.ts` (`braboTail`, `finishPausedIn`), `src/football/store/save.ts` (`markWatched`, `markNightWatched`), `src/football/store/play.ts` `migrateSave`
- Test: `tests/football/match-ended.test.ts`

**Interfaces:**
- Produces: `StoredMatch.ended: 'watched' | 'skipped' | 'assistant'`; `endedOf(m: StoredMatch): 'watched' | 'skipped' | 'assistant'` (reads `ended`, else `!m.auto && m.watched ? 'watched' : 'assistant'`). `watched` stays for old readers and means "seen in any way".

- [ ] **Step 1: Write the failing test.** A match finished from the live screen has `ended: 'watched'`; via Skip, `'skipped'`; by the night loop, `'assistant'`. The 5 Dec-shaped fixture rows (auto: true, watched: true, no `ended`) read as `'assistant'`; (auto: false, watched: true) as `'watched'`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** `finishPaused(o: { how: 'watched' | 'skipped' | 'assistant' })` replaces `{ watched: boolean }`; `finishWithAssistant` becomes `finishPaused({ how: 'skipped' })`. The migration writes `ended` on existing rows once (flag `save.endedMigrated = true`).
- [ ] **Step 4: Run** and `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(football): record how each match ended`.

### Task 6: The waiting list in the save

**Files:**
- Modify: `src/football/store/tables.ts` (`FbSave.waiting?: PausedMatch[]`, keep `paused?` only as a read for migration; `PausedMatch.setupAt?: number`, the epoch ms the night set it up, used by Task 11; `FbSave.notices?: { kind: 'assistant-finished'; ids: string[] }[]`, used by Tasks 7 and 8), `src/football/store/play.ts` (`pausedMatch`, `finishPaused`, `recordLive`, `finishPausedIn`, `tonightInput`, `playThrough`), `src/football/store/matchGate.ts`, `src/football/store/around.ts:82-126`, `src/football/store/redraw.ts:114`
- Create: `src/football/store/waiting.ts`
- Test: `tests/football/waiting-list.test.ts`; update `tests/football/helpers/matchday.ts`

**Interfaces:**
- Produces (in `store/waiting.ts`, pure):
  - `waitingOf(save: Pick<FbSave, 'waiting' | 'paused'>): PausedMatch[]` (the list, oldest first; a legacy `paused` becomes the first element)
  - `headOf(save): PausedMatch | undefined`
  - `withAdded(list: PausedMatch[], p: PausedMatch): PausedMatch[]` (sorted by `date`, then kick-off slot)
  - `without(list: PausedMatch[], id: string): PausedMatch[]`
- Produces (in `store/play.ts`): `finishPaused(o: { how: 'watched' | 'skipped' | 'assistant'; id?: string }): Promise<StoredMatch | undefined>` (default id: the head); `recordLive(change, id?: string)` (default: the head); `pausedMatch(): Promise<PausedMatch | undefined>` returns the head.
- `matchGate.waiting(save)` returns the head; `matchGate.count(save): number`.

- [ ] **Step 1: Write the failing tests.** (a) Migration: a save with `paused` (picks: 2, `half2`, `halfSeen: true`) loads as `waiting: [that match]` with all three intact, and `paused` is removed on the next save. (b) Order: adding matches dated 2030-03-03, 2030-03-01, 2030-03-02 gives 01, 02, 03. (c) `recordLive` with no id writes to the head even after a newer match is added. (d) Two finishes of the same id: the second returns the stored match and changes nothing.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** `store/waiting.ts`, then switch every `save.paused` read listed above to `waitingOf`/`headOf`, and the `saveWorld` guard in `finishPaused` to "the id is still in the list". `playThrough` no longer calls `finishPausedIn` at its start (Task 7 adds the dependency rule). Update the test helpers `kickOffDone`/`playDueDone` to finish every waiting match with `how: 'assistant'`.
- [ ] **Step 4: Run** the tests and `npm test`. Expected: PASS (other tests that assumed one paused match are updated in this task).
- [ ] **Step 5: Commit** `feat(football): matches wait in a list`.

### Task 7: Every Brabo match waits; the assistant only for dependent fixtures

**Files:**
- Modify: `src/football/store/play.ts` (`playDay` around line 374: the `wait` condition; `braboMaybe` for cup, continental, play-off and friendly comps; `playDate` and `titleSafeNow` callers; `endLeague`; `cupRounds`; season end)
- Create: `src/football/store/dependents.ts`
- Modify: `src/football/store/play.ts` `finishPausedIn` → rebuild the football-state part of the input at finish (below)
- Test: `tests/football/waiting-flow.test.ts`

**Interfaces:**
- Consumes: Task 6's list API.
- Produces: `needsFinished(w: World, date: DayKey, plan: DayPlan): string[]` in `dependents.ts`: ids of waiting matches whose result tonight's setup needs. Needed = Brabo's next tie in the same cup (bracket advance or second leg), a play-off, `endLeague`, or `endSeason`. The night loop finishes those with `how: 'assistant'` before setting anything up, and pushes a Tonight notice `{ kind: 'assistant-finished'; ids: string[] }` onto `save.notices` (defined in Task 6). The night loop sets `setupAt` on every match it adds to the list.
- Produces: `refreshInput(w: World, p: PausedMatch): PausedMatch['input']`: keeps `values` and `flags` (the habit part, frozen at 4 am) and rebuilds morale, form, chemistry and rival state from the world as it is now. Used by `finishPausedIn` and by `tonightInput` for the head.

- [ ] **Step 1: Write the failing tests.** (a) Three league nights folded at once: all three wait, none stored. (b) A league night with a Big Cup tie the same night: both wait, league first by kick-off. (c) Review Focus 1: 7 nights folded with a cup round on night 3 whose next round is drawn on night 6: only the night-3 cup match is finished, with `ended: 'assistant'`, and a notice lists it. (d) The table shows Brabo's waiting matches as pending, and `titleSafeNow` ignores them. (e) Review Focus 5: close the day before 4 am with two waiting: `tonightInput` returns the head's input; the next fold appends the closed day's match. (f) Watching match 1 (a win) before match 2: match 2's input is refreshed (morale up) while its `values` equal the 4 am values; the shown chance for match 2 equals `chanceOf(refreshInput(...))`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** In `playDay`, `wait = true` for every Brabo match (drop the `last`, `second` and `day < seasonLength` conditions); move the double-header's "needs its result now" cases into `needsFinished`. Remove the "a match still waiting at the next 4 am is finished by the assistant" step.
- [ ] **Step 4: Run** the tests, `league-pace.test.ts`, `continental-flow.test.ts`, `season-end.test.ts`, `hold-cont-night.test.ts`, then `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(football): every match waits; the assistant only when the night needs it`.

### Task 8: Screens for waiting matches

**Files:**
- Modify: `src/screens/football/Tonight.tsx` (lines 169, 214–216, 258), `src/screens/football/match/Waiting.tsx`, `src/screens/football/match/Live.tsx:67-69`, `src/screens/football/Parcel.tsx:127-190`, `src/screens/today/MatchToday.tsx`, `src/screens/today/FootballCard.tsx`, `src/screens/football/league/League2.tsx:40,72`, `src/screens/football/league/LeagueHome.tsx:73`
- Test: `tests/football/waiting-screens.test.tsx`

**Interfaces:**
- Consumes: `matchGate.waiting`, `matchGate.count`, `finishPaused`, `save.notices`.
- Produces: `skipToLatest(): Promise<void>` in `store/matchGate.ts` (finishes every waiting match but the newest, `how: 'skipped'`, in order).

- [ ] **Step 1: Write the failing tests** (server rendering, as `matchday-screens.test.tsx`). With 3 waiting: Tonight leads with the oldest, shows "3 matches waiting" and a "Skip to the latest" button; after `skipToLatest`, one waits and the two others open their full-time pages. With an `assistant-finished` notice: Tonight shows "The assistant played <opponent> so the cup draw could go ahead." once, then clears it. Today's card and the parcel's Last night show "waiting to be watched" with crests and no score.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Copy above is exact. The live screen always plays the head.
- [ ] **Step 4: Run** and `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(football): Tonight, Today and the parcel show waiting matches`.

### Task 9: Replays and the catch-up reel go

**Files:**
- Delete: `src/screens/football/CatchUp.tsx` (move `keyChances` to `src/screens/football/match/MatchBits.tsx` if still used), the replay branch of `MatchRoute` in `src/screens/football/Match.tsx` and `ReelRoute` in `src/screens/football/Football.tsx:97,157`; `src/screens/football/match/Replay.ts` if nothing else imports it (keep `buzz` and `viewAt` only if `Live.tsx` still needs them)
- Modify: `src/football/store/matchGate.ts` (remove `storedGate`), `Parcel.tsx`, `MatchToday.tsx`, `Tonight.tsx`, and every other `/football/match?id=` caller (`grep -rn "football/match" src/screens`: Chance, howDaily, ClubPage, MatchBits, Waiting, Moments, Fog, FootballCard)
- Test: `tests/football/replay.test.ts` (rewrite), `tests/football/fulltime.test.tsx` (extend)

**Interfaces:**
- Produces: `/football/match?id=<id>` always renders `FullTimeView` for a stored match; an unknown id renders "That match isn't in your history."

- [ ] **Step 1: Write the failing tests.** `/football/match?id=<stored>` renders the full-time page (scoreline, scorers) and no replay pitch; `?reel=1` renders Tonight; an unknown id renders the message. A source scan: no file under `src/` imports `CatchUp` or `timeline` from `Replay`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** the deletions and caller updates.
- [ ] **Step 4: Run** `npm test`, `npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(football): past matches open their full-time page; replays removed`.

### Task 10: No result before it's seen

**Files:**
- Create: `src/football/store/known.ts`
- Modify: any surface the test finds leaking
- Test: `tests/football/no-spoilers.test.tsx`

**Interfaces:**
- Produces: `resultKnown(m: Pick<StoredMatch, 'id'>, save: Pick<FbSave, 'waiting'>): boolean` (false while the id is in the waiting list; stored matches are known); `isPending(save, date: DayKey): boolean`.

- [ ] **Step 1: Write the failing test.** Fixture: a save with one waiting league match against club `new` on 2030-03-04 and the night's news folded. Render each of: Today, Tonight, the parcel, League home, the full table, `new`'s club page, Story (moments, rivals, seasons), the back page, press, You's football line, the player pages of the XI. For each, assert the HTML has no score for that fixture, no line naming the fixture's result, and no news row dated 2030-03-04 about Brabo's match. Then finish it with `how: 'watched'` and assert the score appears on the full-time page and the table.
- [ ] **Step 2: Run.** Expected: FAIL wherever a surface derives from the night before the match is finished (record which).
- [ ] **Step 3: Implement** each fix through `resultKnown`/`isPending`.
- [ ] **Step 4: Run** and `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `fix(football): nothing shows a result before you've seen it`.

### Task 11: Power, second rule

**Files:**
- Modify: `src/football/axes.ts` (`AxisInput`, `powerFromTraining`, `axisValues`), `src/football/store/gather.ts:116` (fill the new inputs), `src/football/store/play.ts` (pass the rule by season)
- Create: `src/football/powerWarning.ts`
- Modify: `src/screens/today/` the Today match card or Next card, `src/screens/football/Tonight.tsx` (the 10 pm line)
- Test: `tests/football/axes.test.ts` (extend), `tests/football/power-warning.test.ts`

**Interfaces:**
- Produces: `AxisInput` gains `powerRule: 1 | 2`, `recordsSinceLastMatch: number`, `weekSetsSoFar: number`, `weekSetsAvg?: number` (undefined with under 2 weeks of history; else the mean of up to the previous 4 full weeks).
- Produces: `powerFromTraining2(i: { today: TrainingSession[]; weekDoneBefore: number; perWeek: number; records: number; weekSets: number; avgSets?: number }): number`. `powerFromTraining` stays as rule 1.
- Produces: `powerWarning(now: Date, today: TrainingSession[], weekDone: number, perWeek: number): string | undefined` → `"Power has nothing logged today."` after 22:00 local when no session is logged today and `weekDone < perWeek`.

Rule 2 values (spec §4): done sessions 18 / 16 / 11 exactly as rule 1; no session: `13 + min(weekDoneBefore, 2)` while `weekDoneBefore < perWeek`, `16` once met; never 4. Then `+1` if `records > 0`, `+1` if `avgSets !== undefined && weekSets > avgSets`; cap 20. `powerRule` is 2 when the match's season id ≥ 2.

- [ ] **Step 1: Write the failing tests.** Table test for `powerFromTraining2`: (no session, 0 done, perWeek 4) → 13; (1 done) → 14; (2 done) → 15; (3 done) → 15; (4 done) → 16; (no session, 0 done, a record) → 14; (one full session, sets above average) → 17; (two sessions, record, sets above) → 20; (avgSets undefined, sets 99) → no volume lift. Records: a record logged on 2030-03-05 for a session dated 2030-03-03 counts for the first match set up after 2030-03-05, not for 2030-03-04's. `powerWarning` at 21:59 → undefined; 22:00, nothing logged, 2 of 4 done → the line; 22:00, 4 of 4 done → undefined. Season 1 match keeps rule 1 values.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Records: count `dayRecords(...)` entries of kind `'training'` whose session was logged after the previous Brabo match was set up (the session's `endedAt`, or its Hevy import time, against the previous Brabo match's `setupAt` from Task 6; a stored match without one uses its date at 04:00). Working sets: count `SetEntry` rows per Monday-start week across all sessions.
- [ ] **Step 4: Run** and `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(football): Power counts records and volume from season 2; a 10 pm warning`.

### Task 12: Final check

**Files:** none new.

- [ ] **Step 1: Run** `npm test`, `npm run typecheck`, `npm run build`. Expected: all pass. Then run the suite once with `TZ=UTC` (`$env:TZ='UTC'; npm test`) and report "green locally and under UTC".
- [ ] **Step 2: Browser check.** Start the `redesign` dev server; restore `Download dump/health-backup-2026-12-05.json` through `parseBackup`/`restoreData` from a localhost-only server (never commit the file); set the clock 3 days ahead (or fold 3 days with `playThrough`). At 360 px: three matches wait in order; Today, the parcel, League and Newcastle's club page show no score; watch the head live to full time; "Skip to the latest" leaves one; every past match opens its full-time page; Settings → Football opens Football settings. Screenshot each.
- [ ] **Step 3: Write the outcome** into `../Football shared/decisions/DECISIONS.md` under "Part 1 build" (commit, test counts, what was seen in the browser, anything carried to part 2).
- [ ] **Step 4: One whole-branch review** (requesting-code-review) on the most capable model; fix its findings; then hand over for the owner's phone check before any push or pull request.
