# Football part 2b, club running: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Desk is gone and the club runs itself: buildings cost money and take days, the video room writes the
opponent report, staff report as story, Congress only votes, the album fills from events, the call follows the
tactic, duty is story, and World 1 is deleted.

**Architecture:** A one-time switch (`save.switch2b = { on }`) at the top of the 4 am `clubDay` in
`src/football/store/play.ts`. Every new rule applies only to days on or after `switch2b.on`, so stored matches and
earlier days replay unchanged. Each system is a small pure function the night calls (`buildNight`, `videoNight`,
`staffLineFor`, `cardEventsFor`, `dutyStory`), with its state in the `fbSave` row. No Dexie version.

**Tech Stack:** React 19, TypeScript, Dexie (fake-indexeddb in tests), Vitest, Vite.

**Spec:** `docs/superpowers/specs/2026-12-05-football-part2b-design.md`. Executors read it with this plan.

## Global Constraints

- Honest dice: any chance shown equals the chance used (the call's options included).
- Part 1 holds: matches wait until watched; nothing shows a result before it is seen.
- A stored match never changes. New rules gate on `date >= save.switch2b.on`. Old matches replay byte-equal.
- Old saves keep their Desk fields (`FbSave.desk`, table `deskQuestions`): never deleted, no longer written.
- No new Dexie version. If one ever proves necessary it is 19 (2a adds none).
- 2a owns: `desk/jobs/{scout,academy,negotiate,study}.ts`, `desk/Market.tsx`, `/football/desk/talk`, packs and every
  pack reward, `players/*`, `rotation/*`, `market/*`, `scouts/*`. Do not edit them. Shared files get small, listed
  edits only: `store/play.ts` (`clubDay`), `store/tables.ts`, `parcel.ts`, `Parcel.tsx`, `Tonight.tsx`, `ClubHome.tsx`.
- Owner's phone is 360 px wide. Screens follow the existing Club/Ground style.
- Tests use synthetic saves with round made-up numbers. Real backups stay in ignored folders.
- Every commit message ends `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Commands: `npx vitest run <file>`, the full `npx vitest run`, `TZ=UTC npx vitest run`, `npx tsc --noEmit`,
  `npm run build`.

## Review Focus

1. **A save that has been offline several days across the switch.** `playDue` replays days before and after
   `switch2b.on`. Days before fold as before (the Desk folds); days from the switch use the new rules. Task 1 pins it.
2. **The bank short for the queue head.** The building waits ("Waiting for €Xm") and does not jump to a cheaper one.
   When season income arrives it starts that night. Task 2 pins it.
3. **An old match watched after the update.** A match stored or waiting from before the switch replays with the old
   Take/Shoot/Keep menu and the same result. Task 7 pins it.
4. **A season under way at the update.** Its calendar keeps its breaks. The next season has none and lasts 28 real
   days. Task 8 pins it.
5. **A World 1 backup restored.** It opens as World 2 with its history, budget, squad and tree; nothing replays its
   missed fixtures. Task 9 pins it. Only the production build proves the PWA still installs and opens offline after
   the deletions: Task 11 runs the built artefact.

---

### Task 1: The switch, and the Desk stops

**Files:**
- Create: `src/football/store/switch2b.ts`, `src/football/habitDay.ts`, `tests/football/switch2b.test.ts`,
  `tests/football/habitDay.test.ts`
- Modify: `src/football/store/tables.ts` (`FbSave.switch2b?: { on: DayKey }`), `src/football/store/play.ts`
  (`clubDay`: call `switchTo2b` first; skip `deskDay` from the switch; `congressSits` passes no lobbies from the
  switch), `src/screens/football/desk/Desk.tsx` and the route table in `src/screens/football/Football.tsx`,
  `src/screens/football/Tonight.tsx` (Desk tile out), `src/screens/football/club/ClubHome.tsx` (Desk doors out),
  `src/screens/football/league/ClubPage.tsx` (drop `deskOf`/`clockFilled` use if only for the Desk view)
- Delete: `src/football/desk/jobs/{watch,cast,project,column,course}.ts` and their lines in `desk/jobs/index.ts`;
  `DeskHome`, `SpendPage`, `CoursePage`, `QuestionsPage` and their routes. Keep `/football/desk/talk` → `TalkPage`
  (2a replaces it). Keep `desk/fold.ts`, `desk/dice.ts`, `desk/types.ts`, `desk/rules.ts` (old days still fold;
  2a imports `dieFromScore`) and `desk/course.ts` (cup runs read earned course passes for Eye choices). Delete tests that only test the deleted jobs or screens; keep their fact-reading cases.

**Interfaces:**
- Produces:
  - `SWITCH_ORDER = 2` in `switch2b.ts` (2a's switch runs first; this is the "2a + 1" constant the rebase touches).
  - `switchTo2b(w: World, date: DayKey): void`, run once at the top of `clubDay` when `!w.save.switch2b`: sets
    `save.switch2b = { on: date }`, `save.builds = { queue: [] }`, then puts the open half-built project with the
    most days done first in the queue (Task 2's `daysDone`), with one news line
    `"The Desk is closed. Staff run the club now; pick what to build next on the Ground."`, id `${date}:switch2b`.
  - `on2b(save: Pick<FbSave,'switch2b'>, date: DayKey): boolean` — `Boolean(save.switch2b && date >= save.switch2b.on)`.
  - `habitDay.ts`: `dayScore(h: Health, date: DayKey): number | undefined` = the mean of `nightFor(h, date).values`
    over axes not flagged, undefined if no day logged; `strongDay(h, date): boolean` = `dieFromScore(score) >= 5`;
    `goodWeek(h: Health, date: DayKey, axis?: Axis): boolean` = 5 or more of the 7 days ending `date` with
    `dieFromScore(score) >= 4`, where score is the axis's value when `axis` is given, else `dayScore`.
    `GOOD_WEEK = { days: 7, need: 5, score: 4 }` (same numbers as 2a; unify at rebase if 2a exports its own).
- Night order from the switch: no `deskDay`, so no dice frozen, no spends folded, no unused-dice research.

- [ ] **Step 1: Write failing tests**
  - `switch2b.test.ts`: a founded save played through 3 days: `switch2b.on` is the first night; `save.desk.dice` gains
    no key on or after it; `tree.gains` has no `why:'desk'` entry on or after it; a pre-switch spend still folds on
    its own day (Review Focus 1: a save offline from 2 days before the switch); the news line exists once; running
    `playDue` again changes nothing.
  - `habitDay.test.ts`: a day with all axes 14 → `strongDay` true (die 5); all 10 → false (die 4); no day → false;
    `goodWeek` true with 5 of 7 days at die 4, false with 4.
  - A render test: Tonight and ClubHome render with no "Desk" text; `#/football/desk` falls back to the Club page.
- [ ] **Step 2: Run** `npx vitest run tests/football/switch2b.test.ts tests/football/habitDay.test.ts` — FAIL.
- [ ] **Step 3: Implement** the above. `#/football/desk` (and `/job`, `/course`, `/questions`) redirect to
  `#/football/club`.
- [ ] **Step 4: Run** the two files, then `npx vitest run tests/football` and `npx tsc --noEmit` — PASS.
- [ ] **Step 5: Commit** `feat(2b): the switch at the first 4 am; the Desk stops`.

### Task 2: Buildings cost money and take days

**Files:**
- Create: `src/football/build/build.ts`, `src/football/store/build.ts` (actions),
  `tests/football/build.test.ts`, `tests/football/build-db.test.ts`
- Modify: `src/football/store/tables.ts` (`FbSave.builds?: BuildState`, `FbBundle`/`BundleState` gains
  `work?: number; paid?: DayKey`), `src/football/store/play.ts` (`groundDay`: from the switch, call `buildNight`
  instead of the `BUNDLES` loop), `src/football/store/tree.ts` (step 5: from the switch, only `source === 'journey'`
  projects take `projectDay`), `src/screens/football/club/Ground.tsx` (the build list and queue)

**Interfaces:**
- Consumes: `on2b`, `strongDay` (Task 1); `PROJECTS`, `projectOpen` (`tree/projects.ts`), `isOpen`, `BUNDLES`
  (`ground.ts`).
- Produces:
  - `interface BuildState { queue: string[]; current?: string }` (ids of `PROJECTS` that are not journeys).
  - `buildDays(p: ProjectDef): number` = `max(1, sum of needs' counts)` (Tea hut 8, Video room 25, Corner stands 70,
    Kiosk 1). Journeys are not buildings and keep counting habits as today.
  - `daysDone(p: ProjectDef, s?: BundleState): number` = sum over needs of `min(progress[what], count)` +
    `(s.work ?? 0)`. Half-built progress counts as days done.
  - `buildable(g: Gates, bundles): ProjectDef[]` — open (ground bundles by `isOpen`, stages by `projectOpen`), not done,
    not a journey.
  - `buildNight(s: BuildState, bundles: Map<string, BundleState>, budget: number, date: DayKey, strong: boolean):
    { state: BuildState; bundles: Map<string, BundleState>; budget: number; finished?: string; waiting?: number }`:
    1. No `current`: if the queue head's price ≤ budget, pay it (`paid = date`), make it current, remove it from the
       queue; else return `waiting` = shortfall in €m (no skipping to a cheaper one).
    2. The current build gets `work += strong ? 2 : 1` (a build started tonight works tonight).
    3. `daysDone >= buildDays`: `done = date`, `current` cleared, `finished = id`. A build is never finished unpaid.
  - The night wraps it: on `finished`, the same side effects `groundDay`/step 5 do today (`physioRoom`, `openings`,
    news `${date}:built:${id}` "`<name>` is built. `<effect>`"); on a new `waiting` value, one news line
    `"<name> is waiting for €<x>m."` (id `${date}:wait:${id}`, only when the shortfall first appears).
  - Actions in `store/build.ts`: `queueBuild(id: string): Promise<void>` (refuses beyond 3 queued, duplicates, or
    not buildable), `unqueueBuild(id: string): Promise<void>`, `moveBuildUp(id: string): Promise<void>`. A current
    build cannot be cancelled (it is paid).
  - Ground page: "Building now: <name>, <done> of <days> days"; "Next" (queue, each with ↑ and ✕); "What can be built"
    (each with price, days, effect, a "Build next" button disabled when the queue is full). A waiting head shows
    "Waiting for €Xm". Before the switch the page is as today.

- [ ] **Step 1: Write failing tests** (`build.test.ts`, pure)
  - `buildDays` of `cafe-tea` is 8, `kaai-corners` 70, `shop-1` 1; journeys are not in `buildable`.
  - Half-built `training-video` with `progress.training = 10` has `daysDone` 10 and finishes after 15 more weak days.
  - Strong nights add 2; a 25-day build with all strong nights finishes on night 13.
  - Price paid on the start night, never at finish; budget 0.5 with head at €0.8m → `waiting` 0.3, nothing paid,
    the cheaper second item does not start (Review Focus 2); with budget 1.0 the next night it starts.
- [ ] **Step 2: Write failing DB test** (`build-db.test.ts`): founded save after the switch, `queueBuild('cafe-1')`,
  play 5 nights → built, budget down by its price once, news line once; queue limit 3; replay changes nothing.
- [ ] **Step 3: Run both** — FAIL.
- [ ] **Step 4: Implement** the above.
- [ ] **Step 5: Run** both, plus `tests/football/ground.test.ts tests/football/tree.test.ts` — PASS.
- [ ] **Step 6: Commit** `feat(2b): buildings are bought and built over days; strong habit days add a day`.

### Task 3: The video room writes the report

**Files:**
- Create: `src/football/globe/video.ts`, `tests/football/video.test.ts`
- Modify: `src/football/store/globe.ts` (`scoutFor` → `videoFor`), `src/football/store/globeActions.ts:116`,
  `src/football/fog/fog.ts` (`FogSource.videoLog`, read in `factsOf` as Watch's `full` was),
  `src/football/store/tables.ts` (`FbSave.videoLog?: { day: DayKey; club: string }[]`),
  `src/football/store/play.ts` (`clubDay`: `videoNight` after the build step), `src/football/parcel.ts`
  (`'dice'` → `'video'`, title "The video room"), `src/screens/football/Parcel.tsx` (`DiceTile` → `VideoTile`),
  `src/football/store/around.ts` (no `diceFrozen`; feed the video report), `src/screens/football/Tonight.tsx`
  (the report where the scout line sits)

**Interfaces:**
- Produces:
  - `type VideoDepth = 0 | 1 | 2 | 3 | 4` and `videoDepth(o: { programme: boolean; room: boolean; analyst: boolean;
    centre: boolean; abroad: boolean; continental: boolean }): VideoDepth` — 0 without the Programme; 1 the Programme
    line (strongest unit + key player, as today); 2 + the video room (`training-video` built): their weak side
    (`weakSide(club.id)` as `WIDTH_NAME`); 3 + the analyst at work (hired, not on leave): their weakest unit; 4 + the
    performance centre (`training-3` built): when they score. `abroad` (`c-abroadloans` researched) adds 1 for a
    continental opponent, capped at 4.
  - `interface VideoReport { depth: VideoDepth; lines: string[]; weak?: Width; weakUnit?: Axis; when?: 'early' |
    'late' }` and `videoReport(opp, oppName, date, depth, pastGoals: number[]): VideoReport`, extending
    `scoutLine`. `when` comes from the minutes of the goals that club scored against Brabo in stored matches: ≥2
    goals, `'early'` if most are ≤45', else `'late'`; fewer than 2 goals → the line is omitted.
  - `videoNight(w: World, date: DayKey): void` — from the switch, when depth ≥ 2, appends `{ day: date, club }` for
    the opponent the morning report names (the same fixture `globeActions` passes to `scoutFor`), once per club and
    day. `factsOf` treats it as `style` + `weak` known (scout level `full`), so the plan's read and its bonus work as
    with Watch. Desk Watch facts already in the save keep counting.
  - The analyst's existing `scoutWeak` rule maps to depth 3; `staff.ts`'s analyst text becomes
    "The video report also names the rival's weakest unit." `c-abroadloans` text becomes
    "Loans abroad bring film back: one more line in the video report for continental opponents."; its `iconOdds`
    read in `openPackNow` is left for 2a (packs), only the text and the new depth effect change.

- [ ] **Step 1: Write failing tests**: depth for each combination (0..4, abroad +1 only when continental, cap 4);
  the report's lines grow with depth; `when` with 3 early goals = early, 1 goal = absent; after `videoNight` with the
  room built, `scoutLevel(save, club)` is `full` and `readOf` gives the width bonus; without the room it stays
  `none`; the parcel tile list has `'video'` and no `'dice'`.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** plus `tests/football/world.test.ts`,
  parcel tests — PASS.
- [ ] **Step 5: Commit** `feat(2b): the video room writes tonight's opponent report`.

### Task 4: Staff report as story

**Files:**
- Create: `src/football/tree/staffLines.ts`, `tests/football/staffLines.test.ts`
- Modify: `src/football/store/play.ts` (collect events during `clubDay` and `afterNight`, push one line),
  `src/football/parcel.ts` (`ARRIVAL_NEWS` also matches `:staff:`), `src/football/content/staff.ts` (each staff's
  `lines: string[]`, 2–3 each)

**Interfaces:**
- Produces:
  - `interface StaffEvent { staff: string; weight: number; vars: Record<string, string> }`.
  - `staffLineFor(events: StaffEvent[], date: DayKey): FbNews | undefined` — the highest weight wins (ties: earlier
    in `STAFF` order); text from that staff's `lines[hashSeed(date, staff) % n]` with `{vars}` filled; id
    `${date}:staff:${staff}`, `kind: 'club'`. At most one a day.
  - Weights: 3 if it touched the last match (set-piece coach on a set-piece goal, groundsman's home modifier fired,
    kit man's kit worn); 2 for health (physio/doctor/hydrotherapist knock shortened, nutritionist limit break,
    strength coach condition); 1 otherwise (press officer, tour manager research, curator museum piece).
  - Only staff at work (hired, not on leave) speak. Head scout, youth director, sleep coach, loan manager: no lines
    (2a / part 3).
- [ ] **Step 1: Failing tests**: two events → the heavier wins; one news row a day; a staff member on leave never
  speaks; the parcel's "New at the club" list includes the staff row.
- [ ] **Steps 2–4:** fail, implement (emit events where each effect already fires; no effect changes), pass.
- [ ] **Step 5: Commit** `feat(2b): staff report what they did, one line a day`.

### Task 5: Congress votes only

**Files:**
- Modify: `src/football/congress/congress.ts` (`sitCongress`/`tally`/`clubVote` lose the pledges parameter),
  `src/football/store/play.ts` (`congressSits`), `src/football/store/congress.ts`,
  `src/screens/football/desk/Congress.tsx` (no lobbying UI; the vote, ballot and result stay)
- Delete: `src/football/desk/jobs/lobby.ts` and its index line; lobby-only tests.

- [ ] **Step 1: Failing test** (adapt `tests/congress-world2.test.ts`): the same seeds and opinions give the same
  tally with no pledges argument; the owner's vote counts one; Congress screen renders with no "lobby" text.
- [ ] **Steps 2–4:** fail, implement, pass (`tests/congress-*.test.ts`).
- [ ] **Step 5: Commit** `feat(2b): congress votes only`.

### Task 6: The album fills from what happens

**Files:**
- Create: `src/football/tree/cardEvents.ts`, `tests/football/cardEvents.test.ts`
- Modify: `src/football/tree/packs.ts` (export the single-card draw as `drawCard`), `src/football/store/tree.ts`
  (`grantCard`; `treeLegends` also grants a card from the switch), `src/football/store/play.ts` (call
  `cardEventsFor` after each settled Brabo match, beside `creditMatch`, and at the season's close)

**Interfaces:**
- Produces:
  - `grantCard(eng: TreeEngine, date: DayKey, why: string, seed: string): { card: string; dup: boolean }` — draws
    with `drawCard` and records it in the album exactly as an opened single card is recorded today; a duplicate
    gives research as today. No pack is created (packs are 2a's).
  - `type CardEvent = 'beat-higher' | 'record-win' | 'clean-3' | 'derby-win' | 'apps-50' | 'player-of-season'`.
  - `cardEventsFor(m: StoredMatch, ctx: { vsHigher: boolean; derby: boolean; bestMargin: number; cleanRun: number;
    fifties: { id: string; name: string }[] }): { event: CardEvent; note: string }[]` — `beat-higher`: a win over a
    club in a higher division; `record-win`: a winning margin ≥3 and greater than any before; `clean-3`: the league
    clean-sheet run reaches exactly 3 (again at 6, 9…); `derby-win`: a win where `rivals.ts` says derby;
    `apps-50`: a player's 50th appearance. `player-of-season`: at the season's close, Brabo's top scorer.
  - Each grant: news `${date}:card:${event}` "`<note>`: a card for the album.", only from the switch.
- [ ] **Step 1: Failing tests**: each event fires on its synthetic match and not on a near-miss (margin 2, run of 2,
  draw in a derby, 49 apps); one card per event; testimonial from the switch adds a card; nothing before the switch.
- [ ] **Steps 2–4:** fail, implement, pass (plus `tree.test.ts`).
- [ ] **Step 5: Commit** `feat(2b): the album fills itself from club events`.

### Task 7: The call follows the tactic

**Files:**
- Modify: `src/football/types.ts` (`CallPick` gains `'high' | 'work' | 'break'`; `CallRecord.odds.third?: number`,
  `CallRecord.third?: 'high' | 'work' | 'break'`), `src/football/engine.ts` (`MatchInput.callMenu`, `offerAt`,
  `nextChance`), `src/football/store/paused.ts` (`pausedInput` sets `callMenu` from the switch),
  `src/screens/football/match/Live.tsx` (options from `offer.options`, not three fixed indexes)
- Test: `tests/football/call-menu.test.ts`

**Interfaces:**
- Produces:
  - `MatchInput.callMenu?: { first: Tactic; second: Tactic; edge: boolean; oppPresses: boolean }`. Absent → today's
    Take/Shoot/Keep exactly (every stored and pre-switch match). `edge` = `readFor(p, save).widthRight` (the plan's
    width into a weak side that was seen). `oppPresses` = the opponent's style is `press`.
  - Constants: `HIGH_BONUS = 0.04`, `BREAK_BONUS = 0.03`, `BREAK_VS_PRESS = 0.04`, `WORK_BONUS = 0.08`,
    `PLAN_EDGE = 0.05`.
  - With `callMenu`, options are [third, shoot, keep]. The tactic is `first` before 46', `second` after.
    - `press` → `high` "Win it high": the drawn kind on its axis (as `take`) + `HIGH_BONUS`.
    - `counter` → `break` "Break": `Counter-attack` kind + `BREAK_BONUS` (+ `BREAK_VS_PRESS` if `oppPresses`).
    - `hold` → `work` "Work it": shown pct = `Through ball` sized now + `WORK_BONUS`; the slot passes with no shot
      (like keep, no keep bonus); the next own attack slot is forced to `Through ball` with exactly that stored
      `pctF`, decided by its shared `u` draw. Offered only when an own attack slot remains; otherwise `hold` offers
      today's `take`.
    - `edge` adds `PLAN_EDGE` to the third option. All pcts clamp to ≤ 0.95.
  - The assistant picks the highest goal chance among the non-keep options (ties: the third option). Keep is never
    compared.
- [ ] **Step 1: Failing tests**: without `callMenu` a recorded match from `tests/football/frozen-call.test.tsx`
  replays byte-equal (Review Focus 3); with `callMenu` press shows "high" at take+4; counter vs a pressing side
  +7; edge +5; "work" stores its pct and the next attack uses it (same seed → same outcome, over 1,000 seeds the goal
  rate is within ±3 points of the shown pct); the assistant never picks keep.
- [ ] **Steps 2–4:** fail, implement, pass (plus `matchday-engine`, `matchday-screens`, `play` tests).
- [ ] **Step 5: Commit** `feat(2b): the call's third option follows the tactic and the plan`.

### Task 8: International duty as story; no breaks

**Files:**
- Modify: `src/football/store/tables.ts` (`FbSeason.noBreaks?: true`), `src/football/store/season.ts`
  (`newSeason2` sets `noBreaks` when `switch2b` is set), `src/football/globe/duty.ts` (`breakBefore`/`breakDue`
  return nothing for a `noBreaks` season), `src/football/store/globe.ts` (`dutyStory`), `src/football/store/play.ts`
- Test: `tests/football/duty-story.test.ts`

**Interfaces:**
- Produces:
  - `dutyStory(w: GlobeWorld, date: DayKey): void` — in a `noBreaks` season, on the night `save.day` reaches 10 and
    20: `callUps` as today; each called-up player gets a news line `"<name> played for <nation>."`
    (id `${date}:duty:${player}`); a player whose habit axis had `goodWeek(h, date, axis)` gets `dutyReward`'s draw
    with the same seed as today, with an attribute reward of +1 (not +2), named in the line
    (`"…and came back sharper: <trait or +1 attr>."`). No logging, no `loggedOn`, no pause.
  - A season with breaks (`noBreaks` unset) runs exactly as today, including a break already open.
- [ ] **Step 1: Failing tests**: a season started after the switch takes 28 real days from day 1 to day 28 (Review
  Focus 4); one under way at the switch still takes 34; duty lines on day 10 and 20; a good week gives a reward,
  a weak week gives none; nothing reads logging.
- [ ] **Steps 2–4:** fail, implement, pass (plus `world2-flow`, `pyramid-shape`).
- [ ] **Step 5: Commit** `feat(2b): duty is story; seasons have no breaks`.

### Task 9: World 1 saves convert to World 2

**Files:**
- Create: `src/football/store/toWorld2.ts`, `tests/football/to-world2.test.ts`
- Modify: `src/football/store/play.ts` (`playThrough`: `toWorld2` before `upgradeSave`)

**Interfaces:**
- Produces: `toWorld2(now: DayKey): Promise<boolean>` — when `worldOf(save) !== 2`: keeps every stored match as the
  founding season's history; drops a waiting match unplayed (`save.waiting` cleared, the match stays unstored);
  plays no missed fixture; seats Brabo with `redrawSave` + `placeBrabo` as on 15 Nov (budget, squad, tree, built
  ids kept); sets `world: 2`. Unlike `redrawWorld` it never calls `playDue` first. Idempotent.
- [ ] **Step 1: Failing test**: a World 1-shaped synthetic save (seeded via the World 1 code still present) with a
  waiting match and 3 missed fixtures → after `playDue`, `world` is 2, stored matches are unchanged, the waiting
  match is gone, no fixture was played, budget/squad/tree equal (Review Focus 5); a second run changes nothing.
- [ ] **Steps 2–4:** fail, implement, pass.
- [ ] **Step 5: Commit** `feat(2b): a World 1 save opens as World 2 where it stands`.

### Task 10: World 1 code deleted

**Files:**
- Delete: `src/football/cups.ts`, `src/football/oldSelves.ts`, `src/football/world.ts`, `src/football/promotion.ts`,
  `newSeason` in `store/season.ts`, the World 1 calendar in `calendar.ts`, the World 1 half of
  `screens/football/league/LeagueHome.tsx` (route straight to `League2`), and World 1-only tests
  (`world1-replay`, `season-end`, `club-rules`, `world-flow`, plus World 1 cases in `save`, `calendar`, `table`,
  `league-pace`). Move any helper still used by World 2 to its World 2 home first.
- Modify: every `world === 1` / `worldOf(...) !== 2` branch listed in the survey (pyramid/shape, data/load,
  continental, duty, talks, tree/season, cup/store, store/save, store/redraw, store/play, the listed screens):
  keep the World 2 side. `worldOf` returns 2; `FbSave.world` stays in the type (old saves) but nothing branches on it.
  Task 9's test switches its fixture to a hand-built World 1-shaped object.

- [ ] **Step 1:** Delete in small steps, running `npx tsc --noEmit` and `npx vitest run tests/football` after each
  file group; no World 2 test may change its expectations.
- [ ] **Step 2:** `grep -rn "world === 1\|worldOf(.*) !== 2\|newSeason(" src` returns nothing.
- [ ] **Step 3: Commit** `refactor(2b): delete World 1`.

### Task 11: Whole-branch gates

- [ ] `npx vitest run` — all pass; record the count.
- [ ] `TZ=UTC npx vitest run` — all pass; record the count.
- [ ] `npx tsc --noEmit` and `npm run build` — clean.
- [ ] Built artefact: `npm run preview`, open `#/football`, Tonight, the Ground, the parcel; then stop the server and
  reload to confirm it still opens offline. Record what was seen.
- [ ] Commit any fixes as `fix(2b): …`. No push, no PR.
