# Football part 2a: the squad. Implementation plan

> **For agentic workers:** Codex (MCP) implements each task in the worktree; Claude checks each diff and test run;
> one whole-branch review at the end (owner's standing preference). Steps use checkbox (`- [ ]`) syntax.

**Goal:** A squad of 24 (4 places a habit, reserves, former players with news), every pick moving the odds, three
scouts on standing assignments, an academy that grows by itself, sponsor talks in tapped rounds, and no more packs.

**Architecture:** Approach A of the design: statuses on the existing `fbPlayers` rows (`reserve` added, `leftReason`
added). Every new rule is pure (in `src/football/players`, `src/football/scouts`, `src/football/market`) and is
called from the nightly fold `clubDay` in `src/football/store/play.ts`. A one-time switch (`save.switch2a`) at the
first 4 am after release turns the rules on; days before it replay under the old rules, so stored matches never
change.

**Tech stack:** React 19 + TypeScript, Dexie (IndexedDB), Vitest (fake-indexeddb, server render), Vite.

**Spec:** `docs/superpowers/specs/2026-12-05-football-part2a-design.md` (approved 5 Dec). Decisions:
`C:/Users/sanya/Downloads/claude code/Football shared/decisions/DECISIONS.md`, rounds 3–13.

## Global constraints

- Worktree `C:/Users/sanya/Downloads/claude code/health-football-part2a`, branch `claude/football-part2a`. Commit per
  task; commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Test-first: each task's tests are written and seen failing before the code.
- Nobody is deleted; no player history (card, trail, form, limit breaks, goals) is lost.
- Stored matches never change. Rules from this plan apply only on days on or after `save.switch2a.on`.
- The shown odds are the odds used: Tonight, the team-sheet preview and the match share one function.
- Tests use a synthetic fixture shaped like the 5 Dec backup (33 Power players, 22 done in the last 28 days; Fuel 5,
  Pace 4, Rest 3, Shape 3, Routine 3; 3 youngsters). Round, made-up numbers. The real backup never enters the repo.
- No new Dexie version: everything new lives in the `fbSave` row (`switch2a`, `scouts`, `scoutLog`, `talks`). Part 2b
  takes Dexie version 19 if it needs one.
- Part 2b runs in parallel on `claude/football-part2b`: 2a deletes only the Desk's `scout`, `academy` and `negotiate`
  jobs and the Packs door; leave the Desk screen, dice and other jobs alone.
- Copy follows the house style: plain sentences, no exclamation marks; quoted lines from the spec are used verbatim.
- Gates per task: `npx vitest run <touched tests>`; at the end `npx vitest run`, `TZ=UTC npx vitest run`,
  `npx tsc -b`, `npm run build`.

## Review focus

1. **The rebuild path** (`store/players.ts` rebuild loop): replaying history from scratch must reach the same
   statuses as the nightly fold, and days before `switch2a.on` must replay with no reserves and no 28-day departures.
   Test in Task 4.
2. **Dangling ids after the switch:** sheet picks, captains, set-piece taker, chemistry unit lists and youth links all
   name players who are in the 4 (or are dropped with one news line). Test in Task 4.
3. **A habit with 0 players and no youngster:** the place stays empty, plays short through `COVER`, and the screen says
   why; nothing throws on an empty unit. Test in Task 2.
4. **A youngster in a place who is promoted, or overtaken, on the same night** keeps a single identity: never in
   both the 4 and the academy list, never counted twice in `squadValues`. Test in Task 2.
5. **Honest odds with fractions:** `tonightInput`, the waiting card's odds and the match all read the unrounded base;
   a display that rounds never feeds back into a draw. Test in Task 1.

---

### Task 1: Fractions survive, and the effect of a swap is measured

**Files:**
- Modify: `src/football/players/eleven.ts` (`blend`)
- Test: `src/football/players/eleven.test.ts`, `src/football/chance.test.ts` (or the existing "chance matches the
  engine" test file; extend it)

**Interfaces:**
- Produces: `blend(today, squad, todayShare?, full?) -> AxisValues` returns unrounded values clamped to 1–20.
  `squadValues` is unchanged: it already takes the plain mean of the starters (the spec's "best one" was wrong; the
  hiding was done by the rounding in `blend`).

- [ ] **Step 1: Tests**
  - `blend keeps fractions`: today all 10, squad Power 16.5 → Power `0.7*10 + 0.3*16.5 = 11.95`.
  - `a quarter point moves the chance`: two `MatchInput`s that differ only by Power 12 vs 12.25 give different
    `chanceOf(...).win` (use the same seeds).
  - `a 10-point swap in a two-starter unit`: Fuel starters 80 and 80 against 80 and 90 on an otherwise fixed night
    (all today values 12). Record the difference in Tonight's win % in the test name's comment and assert it is ≥ 1
    percentage point. Run `chanceOf` with the default seed count.
  - Extend the honest-odds test: the value used by the match equals the value Tonight shows, unrounded.
- [ ] **Step 2: Run, see the failures.**
- [ ] **Step 3: Remove `Math.round` from `blend`.** Fix any call site or test that assumed integers; display code
  rounds where it shows a number.
- [ ] **Step 4: If the swap test shows < 1 point**, stop and report the measured figure; do not change the share
  yourself. (The spec's fallback raises the squad share for that unit; Claude rules on the amount.)
- [ ] **Step 5: Run the touched tests and the whole `src/football` folder; commit** `feat(2a): fractions survive the blend`.

### Task 2: The 4 places, reserves and a youngster in an empty place

**Files:**
- Create: `src/football/players/places.ts`, `src/football/players/places.test.ts`,
  `src/football/test/fixture2a.ts` (the synthetic fixture of the Global constraints, used by Tasks 2–8)
- Modify: `src/football/players/types.ts` (status union), `src/football/players/eleven.ts` (`SquadMember`),
  `src/football/store/players.ts` (`membersOf`, `playersDay`), `src/football/rotation/night.ts` (captains and set
  piece skip youth)

**Interfaces:**
- Produces:
  - `FbPlayer['status']`: `'squad' | 'reserve' | 'academy' | 'left'`; `FbPlayer.leftReason?: 'unused' | 'inactive'`.
  - `export const PLACES = 4`.
  - `placesOf(roster: Roster, youth: FbSquadRow[], date: DayKey): { roster: Roster; filled: Record<Unit, YouthPlace[]>; news: FbNews[] }`
    re-sorts each unit by `overall` (ties by name): the top 4 `squad`, the rest `reserve`. A unit with fewer than 4
    takes its best `growing` youngster of that axis (highest potential, then growth) into `filled[unit]`.
    `type YouthPlace = { youth: string; name: string; rating: number }`, `rating = PROMOTED_START[potential] + growth`.
  - News: a reserve moving into the 4 is one line per unit per night,
    `"<in> moves into the four ahead of <out>."` (id `${date}:four:${unit}`).
  - `SquadMember.youth?: true`. `membersOf(roster, places?: Record<Unit, YouthPlace[]>)` adds youth members with
    `youth: true` and id `youth:<squadRowId>`.
  - `playersDay(..., switchOn?: DayKey)`: after the existing pass, when `switchOn && date >= switchOn`, run
    `placesOf`. Before it, behaviour is unchanged.
- Consumes: `PROMOTED_START` (`players/youth.ts`), `COVER` (`players/eleven.ts`).

- [ ] **Step 1: Tests in `places.test.ts`**
  - 33 Power players → 4 `squad`, 29 `reserve`; Fuel 5 → 4 and 1 `reserve`; Rest 3 + a growing Rest youngster
    (potential 4, growth 3) → 3 squad and 1 youth place rated `PROMOTED_START[4] + 3`.
  - Rest 3 and no Rest youngster → `filled.Rest` empty; `squadValues` with `FORMATIONS['4-3-3']` plays short (no
    throw).
  - A reserve whose overall passes the 4th → swaps that night, with exactly one news line for the unit.
  - A youth member is never `captainsOf`'s pick nor `setPieceOf`'s taker.
  - Review focus 4: a youngster promoted the same night appears once (as a squad player) and not as a youth place.
- [ ] **Step 2: Run, see the failures.**
- [ ] **Step 3: Implement** the signatures above. Reserves keep everything; only the status changes.
- [ ] **Step 4: Run** `places.test.ts`, `store/players` tests, `rotation/night` tests.
- [ ] **Step 5: Commit** `feat(2a): four places a habit, reserves, a youngster in an empty place`.

### Task 3: Former players after 28 days, and their return

**Files:**
- Modify: `src/football/players/catalogue.ts` (`playersOn`), `src/football/store/players.ts`,
  `src/football/rotation/freeAgents.ts` (`bringHome`)
- Create: `src/football/players/departures.ts`, `src/football/players/departures.test.ts`

**Interfaces:**
- Produces:
  - `export const UNUSED_DAYS = 28`.
  - `playersOn(h, date, o?: { unusedFrom?: DayKey })`: when `o.unusedFrom` is set and `date >= unusedFrom`, an
    exercise is `active` only if it is in the plan **and** a set of any of its `refs` was done on or after
    `addDays(date, -27)` (local days). An exercise first done within the last 28 days is safe. A planned exercise
    never done stays active (Claude's call: nothing to judge yet). Sick days don't pause the count.
  - Leavers by this rule get `leftReason: 'unused'`; earlier leavers keep theirs (`'inactive'` when set by the
    existing path from now on).
  - `departureNews(before: Roster, after: Roster, date: DayKey): FbNews[]`: one row for all departures that night,
    `"<n> players left the club: <names>."` (one name: `"<name> left the club."`), id `${date}:left`; one row for
    returns, `"Back from the wilderness: <name>."`, id `${date}:back:<id>`. Each row carries `parcel: 'squad'`.
  - `bringHome` returns the player as `'reserve'`; the 4 am sort places him.
- Consumes: Task 2's `playersDay(..., switchOn)` (pass `switchOn` as `unusedFrom`).

- [ ] **Step 1: Tests**: fixture with 33 Power players, 22 done within 28 days → 11 leave on the first night with
  one news row naming all 11; done on day −28 leaves, day −27 stays; an exercise first done 3 days ago stays; a
  player who left and is done again gets `freeAgent.readded` and, after `bringHome`, `'reserve'` plus the
  "Back from the wilderness" row; Rest/Fuel/Pace players never leave by this rule.
- [ ] **Step 2: Run, see the failures.**
- [ ] **Step 3: Implement**; call `departureNews` in `clubDay` after `signFreeAgents`.
- [ ] **Step 4: Run** the new tests and `rotation/freeAgents` tests.
- [ ] **Step 5: Commit** `feat(2a): former players after 28 days, with news`.

### Task 4: The switch, and the parcel's squad item

**Files:**
- Create: `src/football/store/switch2a.ts`, `src/football/store/switch2a.test.ts`
- Modify: `src/football/store/tables.ts` (`FbSave.switch2a?: { on: DayKey }`, `FbNews.parcel?: 'squad'`),
  `src/football/store/play.ts` (`clubDay`), `src/football/store/players.ts` (rebuild loop),
  `src/football/parcel.ts` and `src/screens/football/Parcel.tsx` (tile `'squad'`, title "Comings and goings")

**Interfaces:**
- Produces: `switchTo2a(w: World, date: DayKey): void`, run once at the top of `clubDay` when `!w.save.switch2a`.
  It sets `save.switch2a = { on: date }`; then (a) Tasks 2–3 rules start that night; (b) team-sheet picks, captains
  and the set-piece taker naming a player outside the 4 are dropped, with one news row
  `"The team sheet lost <n> picks to the new squad of 24; the highest ratings fill in."`; (c) Task 5's
  `seedScouts`; (d) Task 8's `openStoredPacks`; (e) Task 7's `carryTalks`. This task wires (a) and (b); Tasks 5, 7
  and 8 each add their own call to `switchTo2a`.
  - The rebuild loop passes `save.switch2a?.on` as `switchOn`, so a rebuilt save matches the nightly one.
  - `TileKind` gains `'squad'`, placed after `'club'` in `TILE_ORDER`; the tile lists the night's `parcel: 'squad'`
    rows as one item ("2 players left the club").
- [ ] **Step 1: Tests**: the fixture through the switch night: 11 leave, 4 places per unit, every id in
  `save.sheet.picks`, `save.captain`/unit captains, the set-piece taker, `save.chem` unit lists and youth links
  resolves to a player in the 4 (or was dropped with the news row); a rebuild from history gives the same statuses;
  matches stored before the switch are byte-equal before and after; the parcel shows one squad item with 11 names.
  Risk 29: every departure, return and four-swap produces a parcel row.
- [ ] **Step 2: Run, see the failures. Step 3: Implement. Step 4: Run the touched tests and `src/football`.**
- [ ] **Step 5: Commit** `feat(2a): the switch at the first 4 am, and the squad in the parcel`.

### Task 5: Three scouts on standing assignments

**Files:**
- Create: `src/football/scouts/scouts.ts`, `src/football/scouts/scouts.test.ts`,
  `src/screens/football/club/Scouts.tsx` (route `#/football/club/scouts`, linked from the Club page)
- Modify: `src/football/fog/fog.ts` (`FogSource.scoutLog`, `scoutReports`), `src/football/store/fog.ts`
  (`morningReports`), `src/football/store/play.ts` (`clubDay`), `src/football/store/switch2a.ts`
- Delete: `src/football/desk/jobs/scout.ts` (and its line in `desk/jobs/index.ts`, its tests). Keep `targetName`,
  `covered` and `findable` by moving them into `scouts.ts`.

**Interfaces:**
- Produces:
  - `interface Scout { id: 's1' | 's2' | 's3'; name: string; target: string; filled: number }` (target as today:
    a club id, `div:<n>` or `abroad`). Names: three fixed names from `content/staff.ts` if it has scout names, else
    "Mira Osei", "Tom Varga", "Inés Calderón".
  - `FbSave.scouts?: Scout[]`; `FbSave.scoutLog?: { day: DayKey; e: ScoutEffect }[]`.
  - `scoutNight(scouts: Scout[], world: { clubs: { id: string; name: string; tier: number; facts: Set<Fact> }[]; ownTier: number }, yesterdayScore: number | undefined, date: DayKey): { scouts: Scout[]; log: { day: DayKey; e: ScoutEffect }[] }`.
    Each scout adds 1 segment, 2 when `dieFromScore(yesterdayScore)` is 5 or 6; a full clock (`clockSize`) reveals
    with `revealFor` (never thin) and resets `filled` to 0. A known club moves the scout to the next unknown club in
    the same division (by name); a finished division to the next club with fog in it; a finished abroad to the next
    unknown abroad club; nothing left → the scout stays, idle, with the line "Nothing left to find here."
  - `scoutReports(desk, scoutLog?)` returns both sources; `factsOf` counts both. No lead effects are ever made.
  - `seedScouts(save, nextOpponentTier): Scout[]` (called by `switchTo2a`): the three most recent distinct Desk scout
    targets, filled up with `div:<next league opponent's tier>`.
  - `setAssignment(id, target)` in `src/football/store/scouts.ts` writes the save.
  - The Scouts screen: three rows (name, target, `filled of size`, a target picker using the old job's target list);
    two scouts on one target show "Two scouts share this."
- [ ] **Step 1: Tests**: 1 segment on a score of 3, 2 on a 5; a club clock fills in 2 nights, a division in 4; a
  reveal lands in the next morning's `morningReports` as one grouped item; an assignment follows its club after
  promotion; no `lead` effect is ever produced; seeding from desk spends and from the fallback.
- [ ] **Step 2–4:** fail, implement, pass (plus `store/fog` and parcel tests).
- [ ] **Step 5: Commit** `feat(2a): three scouts with standing assignments`.

### Task 6: The academy grows on its own

**Files:**
- Modify: `src/football/players/youth.ts` (`youthDay`), `src/football/store/globe.ts`
- Delete: `src/football/desk/jobs/academy.ts` and its line in `desk/jobs/index.ts`. The `grow` effect stays readable
  in old desk logs.

**Interfaces:**
- Produces: `export const NIGHTLY_GROWTH = 1`; from `switch2a.on`, `youthDay` adds `NIGHTLY_GROWTH` each night
  (doubled after a kept bedtime, as the existing bedtime rule does) on top of what it does today. Promotion still
  needs 12 linked sessions and 12 growth. `youthDay`'s options gain `nightly?: boolean`; `globe.ts` passes
  `nightly: date >= save.switch2a?.on`.
- [ ] **Step 1: Tests**: 10 nights with no kept bedtime → growth +10; with kept bedtimes → +20; promotion still
  waits for 12 linked sessions; no growth from this before the switch.
- [ ] **Step 2–4:** fail, implement, pass. **Step 5: Commit** `feat(2a): the academy grows by itself`.

### Task 7: Sponsor talks in tapped rounds

**Files:**
- Modify: `src/football/market/market.ts` (`OddsCtx`, `pushOdds`), `src/football/store/market.ts`
- Create: `src/football/market/talks.ts`, `src/football/market/talks.test.ts`,
  `src/screens/football/club/Talks.tsx` (opened from the Deals page's open offer)
- Delete: `src/football/desk/jobs/negotiate.ts` (move `sponsorTalk`, `SPONSOR_PREFIX`, `splitTarget`, `dayInWords`,
  `untilFor`, `takeBackable` and anything else still imported elsewhere into `talks.ts`)

**Interfaces:**
- Produces:
  - `OddsCtx` loses `die`, gains `goodWeek: boolean`; `pushOdds` adds the edge `{ why: 'A good week', d: 10 }` when
    `goodWeek`. `GOOD_WEEK = { days: 7, need: 5, score: 4 }` (5 or more of the last 7 days scoring 4+).
  - `FbSave.talks?: TalkRow[]` (the same `TalkRow` as today, now outside the Desk).
  - `tapRound(save, talk: string, reply: Reply | 'walk', date: DayKey): { row: TalkRow; news?: FbNews }`: the
    shown `pct` is drawn with `rng(hashSeed('talk', talk, String(n), String(round)))() * 100 < pct`; a failed push
    uses the round and keeps the terms; round 3 offers only `agree` and `walk`; `walk` ends the talk and adds the
    sponsor to `save.walkedOut[season]` so it doesn't return this season; `playRound` and `talkState` are reused.
  - `lapseTalks(save, date): FbNews[]`: an offer left 7 days lapses, `"The <brand> offer lapsed."`.
  - `carryTalks(save)` (called by `switchTo2a`): copies the Desk's talk rows into `save.talks` so an open talk keeps
    its round.
- [ ] **Step 1: Tests**: the shown % is the probability drawn (same seed → same outcome; across 1,000 seeds within
  ±3 points of the shown %); the good-week edge is +10; round 3 has two options; walking away blocks the sponsor
  until the next season; a 7-day lapse; an open Desk talk at round 2 resumes at round 2.
- [ ] **Step 2–4:** fail, implement, pass (plus `market` tests).
- [ ] **Step 5: Commit** `feat(2a): sponsor talks in three tapped rounds`.

### Task 8: Packs stop

**Files:**
- Modify: `src/football/content/packs.ts`, `src/football/tree/packs.ts`, `src/football/store/tree.ts` (wherever a
  source grants a pack), `src/screens/football/club/ClubHome.tsx` and `Bits.tsx` (the Packs door),
  `src/screens/football/Football.tsx` (pack routes), `src/football/parcel.ts` (the `'pack'` tile no longer offered
  for new days)

**Interfaces:**
- Produces: `PACK_PAYOUT: Record<PackSource, { research: number; money: number }>`: research = the source's expected
  research today (`PACK_SLOTS` research share × mean of `PACK_RESEARCH`); money = expected boost slots + loan slots
  valued at today's fee levels (state the formula in a comment). From `switch2a.on` a source pays `PACK_PAYOUT`
  instead of granting a pack, with its existing news line reworded ("…pays 2 research and 0.4m").
  `openStoredPacks(save, date)` (called by `switchTo2a`) opens every unopened pack once with today's opener.
  The album keeps its cards; the running pack loan finishes under today's rules.
- [ ] **Step 1: Tests**: each of the 8 sources pays its payout after the switch and grants a pack before it; unopened
  packs open at the switch exactly once; the Club page has no Packs door (server render).
- [ ] **Step 2–4:** fail, implement, pass. **Step 5: Commit** `feat(2a): packs stop; their sources pay research and money`.

### Task 9: The Squad screen and the team sheet

**Files:**
- Modify: `src/screens/football/players/Screens.tsx`, `src/screens/football/club/ClubHome.tsx`, the team-sheet
  picker component, the Desk's job list if the screen breaks without the three jobs.

**Interfaces:**
- Consumes: Task 2 statuses and `filled`; Task 3 `leftReason`.
- Produces: per habit, the 4 (a youth place marked "Academy"), then one collapsed "Reserve (N)" row; an empty place
  shows "<Habit> has <n> players; a trialist tied to <habit> would take the fourth place."; a "Former players"
  section lists `left` players with their date and club. The team-sheet picker offers only the 4.
- [ ] **Step 1: Server-render tests** for each of the above at 360 px class names already used by the Club screens.
- [ ] **Step 2–4:** fail, implement, pass. **Step 5: Commit** `feat(2a): the squad of 24 on screen`.

### Task 10: Whole-branch gates

- [ ] `npx vitest run`, `TZ=UTC npx vitest run`, `npx tsc -b`, `npm run build`, all green; record counts.
- [ ] Hand to Claude for the whole-branch review (most capable model), one fix wave, then the browser check at
  360 px with the 5 Dec backup (Claude, by hand).
