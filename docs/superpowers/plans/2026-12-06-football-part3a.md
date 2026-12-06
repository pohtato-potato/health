# Football part 3a: the world's people — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the 128 world clubs real managers and named XIs, simulate every world match with scorers and cards, let
the world age, trade and sack on its own, and bring real players to Brabo through loans, mentoring and signings for
good.

**Architecture:** A new pure module family `src/football/world/` (people, strength, match, time, market, stories,
loans, scouting, former). It runs inside the existing 4 am fold (`store/play.ts` `clubDay` and the other-match sites),
behind a one-time `save.switch3a`, with three new Dexie tables at version 19. A build-time Python script writes the
seed snapshot `src/football/data/people.json`. Tests use a synthetic fixture until the real snapshot lands (Task 13).

**Tech Stack:** React 19, TypeScript, Dexie (IndexedDB), Vitest with fake-indexeddb, Python 3 for the build script.

**Spec:** `docs/superpowers/specs/2026-12-06-football-part3a-design.md` (decisions: `Football shared/decisions/DECISIONS.md`,
rounds 14–17).

## Global Constraints

- Every world draw is seeded with `hashSeed(...)`/`rng(...)` from `src/football/rng.ts`; no `Math.random`.
- Nothing changes a match stored before `save.switch3a.on`; opponent-XI rules apply only to matches set up on or after it.
- Shown odds = used odds: the adjusted opponent goes through the same `matchup()` and 300-seed chance run.
- No injuries anywhere. A red card is a one-match ban, the only absence.
- Brabo's habit players are never sold; Brabo is never a world-market club.
- Brabo's loans and signings happen any time; windows (days 1–3, and `WINDOW_2` = 14–16) govern world moves only.
- Up to 2 real players among a unit's 4 places (signed-for-good and academy prospects alike); extras sit in reserve.
- Loans in are free; stays are 7 days, 10 with the loan-manager tech (`content/staff.ts:54`).
- A season counts as half a year: ages move one year every 2 seasons.
- `switch3a` runs only on a night when `switch2b` is set.
- Stories carry facts, never sentences; `spoils` = the Brabo matchId whose result they reveal, or null.
- Real backups never enter the repo; tests use round made-up numbers and invented names.
- Both route tables (`src/App.tsx`, `src/screens/football/Football.tsx`) list any new route (guarded by
  `tests/football/routes-wired.test.ts`).
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. A save that skipped releases and opens after days away: switches 2a, 2b, 3a run in order on one night and the
   world catches up every missed night without double-seeding → Task 3 test `switch3a after a 5-night gap`.
2. A club whose XI is thin after retirements and moves (fewer than 11 available, or a ban) still fields 11 and never
   lists a retired or banned person → Task 6 test `club never below 11` and Task 4 test `banned player sits out`.
3. A former habit player whose habit is done again returns to Brabo and disappears from his world club's XI the
   same night (no player at two clubs) → Task 11 test `returning player leaves the world XI`.
4. A loan that ends while its player's club has sold him in a window (the player moved): the loan still ends
   cleanly and signing talks go to his new club → Task 9 test `sign after his club changed`.
5. Backup size after 4 simulated seasons stays under 5 MB → Task 12 test.

---

### Task 1: Storage, version 19, and the World carrying people

**Files:**
- Modify: `src/db/db.ts` (version 19; tables in `TABLES`), `src/football/store/tables.ts` (types, `FbSave.switch3a`),
  `src/football/store/play.ts` (`World`, `loadWorld`, `saveWorld`)
- Create: `src/football/world/types.ts`
- Test: `tests/football/world-db.test.ts`

**Interfaces:**
- Produces, in `world/types.ts`:
  - `type Position = 'GK' | 'DF' | 'MF' | 'FW'`
  - `interface Person { id: string; kind: 'player' | 'youth' | 'manager' | 'free'; clubId: string | null; name: string; born: string /* YYYY-MM-DD */; approxAge?: boolean; nation: string; position?: Position; rating: number; potential: number; form: number[] /* last 5 marks, 1–10 */; season: { goals: number; yellows: number; reds: number; apps: number }; total: { goals: number; apps: number }; clubs: { clubId: string; from: string; to?: string }[]; retired: number | null /* season id */; habitId?: string; invented?: boolean; banned?: number /* matches left */; onLoanAt?: string /* Brabo, while loaned in */ }`
  - `interface WorldMatch { id: string; season: number; day: number; comp: string; home: string; away: string; score: [number, number]; scorers: { personId: string; minute: number; own?: boolean }[]; cards: { personId: string; minute: number; red: boolean }[] }`
  - `interface Story { id: string; date: DayKey; kind: StoryKind; subjects: { clubs: string[]; people: string[]; habits: string[] }; weight: number; facts: StoryFacts; spoils: string | null }` (kinds and facts: Task 2)
- `World` gains `people: Map<string, Person>`, `worldMatches: WorldMatch[]` (new this run), `stories: Story[]` (new this run).
- `FbSave.switch3a?: { on: DayKey }`.

- [ ] **Step 1: Failing test** `world-db.test.ts`: `db.verno === 19`; tables `fbPeople` (`id, clubId, kind`),
  `fbWorldMatches` (`id, season, day, comp`), `fbStories` (`id, date, kind`) exist; `TABLES` includes all three;
  a v18 database with one `fbNews` row opens at v19 with the row intact; a World round-trip through
  `loadWorld`/`saveWorld` keeps one Person, one WorldMatch and one Story.
- [ ] **Step 2:** Run `npx vitest run tests/football/world-db.test.ts` → FAIL.
- [ ] **Step 3:** Add version 19 (stores only, no upgrade function), the types, and load/save. `loadWorld` loads all
  `fbPeople`; `worldMatches`/`stories` start empty and `saveWorld` `bulkPut`s them with the people.
- [ ] **Step 4:** Run the test → PASS; run `npx vitest run tests/football` → no new failures.
- [ ] **Step 5:** Commit `feat(3a): version 19 — people, world matches and stories in the save`.

### Task 2: The story feed

**Files:**
- Create: `src/football/world/stories.ts`
- Test: `tests/football/world-stories.test.ts`

**Interfaces:**
- Produces:
  - `type StoryKind = 'result' | 'goals' | 'transfer' | 'deadline' | 'sacking' | 'hiring' | 'retirement' | 'debut' | 'loan-in' | 'breakthrough' | 'loan-out' | 'signed' | 'facing' | 'mentor'`
  - `type StoryFacts` — a discriminated union on `kind`, one record per kind, e.g. `{ kind: 'transfer'; personId; from; to; deadline: boolean; size: 'big' | 'small' }`, `{ kind: 'result'; matchId; home; away; score; upset: boolean }`, `{ kind: 'retirement'; personId; age; goals; apps; star: boolean }`, `{ kind: 'mentor'; mentorId; habitId; day: number; done: boolean }`, `{ kind: 'facing'; personId; habitId; clubId; matchDate }`. This union is the contract 3b and part 4 conform to.
  - `story(date: DayKey, facts: StoryFacts, o: { weight: number; subjects: Story['subjects']; spoils?: string | null }): Story` — id `${date}:${facts.kind}:${stable key of facts}`.
  - `pushStory(w: World, s: Story): void` — keeps at most 40 a day (drops the lowest weight).
  - `visibleStories(stories: Story[], watched: (matchId: string) => boolean): Story[]` — drops stories whose `spoils` is unwatched.
- [ ] **Step 1: Failing tests:** ids are stable for equal facts; a 41st story on a day drops the lowest weight;
  `visibleStories` hides only stories with an unwatched `spoils`; a story with `spoils: null` always shows.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(3a): the story feed and its fact schema`.

### Task 3: Seeding people, and the switch

**Files:**
- Create: `src/football/world/people.ts`, `src/football/store/switch3a.ts`, `src/football/data/people.sample.json`
  (synthetic, invented names, 4 clubs), `tests/football/fixture3a.ts`
- Modify: `src/football/store/play.ts` (`clubDay`: `if (!w.save.switch3a && w.save.switch2b) switchTo3a(w, date)`)
- Test: `tests/football/world-seed.test.ts`

**Interfaces:**
- Consumes: Task 1 types; `FbPlayer` (`players/types.ts:84`), the globe's loaned-out youngsters (`store/globe.ts`).
- Produces:
  - `interface Snapshot { taken: string; clubs: Record<string, { manager: SnapPerson; xi: SnapPerson[]; youth: SnapPerson[] }>; free: SnapPerson[] }`, `SnapPerson = { name; born?; nation; position?; rating; potential; invented?: boolean }` — the shape of `people.json`.
  - `seedPeople(snap: Snapshot, date: DayKey): Person[]` — ids `p:${clubId}:${n}`, `y:${clubId}:${n}`, `m:${clubId}`, `f:${n}`; a missing `born` gets the role-band age (FW/MF 24, DF 26, GK 28) and `approxAge: true`.
  - `xiOf(people: Iterable<Person>, clubId: string): Person[]` — the 11 best available (not retired, not banned, not on loan at Brabo) by rating, at least 1 GK; tops up from the club's youth.
  - `on3a(save, date): boolean`; `switchTo3a(w: World, date: DayKey, snap?: Snapshot): void` — seeds `w.people` once; links each former habit player (status 'left', with a signing club) and each loaned-out youngster as a Person with `habitId`, at that club; writes a `'club'` news line "The world has its people: real squads as of <taken>."
  - `tests/football/fixture3a.ts` exports `sampleSnapshot()` (the sample file) and `worldWithPeople()` for later tasks.
- [ ] **Step 1: Failing tests:** seeding gives every sample club 11 players and a manager; a missing birth date gives
  `approxAge`; `switchTo3a` twice seeds once; a save without `switch2b` doesn't switch; **`switch3a after a 5-night
  gap`**: a save at 2a-only, folded over 5 nights, runs 2a, 2b, 3a on the first night in that order and has people
  after; a former player with a signing club is a Person with `habitId` at that club.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement; the real `people.json` is loaded when present, else the sample.
- [ ] **Step 4:** Run → PASS; `npx vitest run tests/football` → no new failures.
- [ ] **Step 5:** Commit `feat(3a): seed the world's people at the 3a switch`.

### Task 4: Every world match simulated

**Files:**
- Create: `src/football/world/strength.ts`, `src/football/world/match.ts`
- Modify: `src/football/store/play.ts` (`otherResult` and its five call sites: pass a match id and comp; record a
  `WorldMatch` when `on3a`)
- Test: `tests/football/world-match.test.ts`

**Interfaces:**
- Produces:
  - `bandExpected(tier: number): number` — the middle of the division's band (`data/world.json` `bands`); pool clubs use their own rating.
  - `xiStrength(rating: number, expected: number, xi: Person[]): number` — `rating + clamp(mean(xi.rating) − expected, −6, 6)`.
  - `markOf(rating: number, goals: number, conceded: number, result: 'W' | 'D' | 'L'): number` — 1–10, one decimal.
  - `worldMatch(o: { id; season; day; comp; home; away; score: [number, number]; xiH: Person[]; xiA: Person[]; seed: number }): WorldMatch` — scorers weighted FW 5, MF 3, DF 1, GK 0 × rating; own goal 1 in 30; minute 1–90 (+1–5 stoppage at 90); about 2 yellows a match, a red in about 1 in 12.
  - `applyMatch(people: Map<string, Person>, m: WorldMatch, xiH: Person[], xiA: Person[]): void` — goals, apps, cards, form (last 5 marks), ban 1 for a red; each played match takes 1 off an existing ban.
- [ ] **Step 1: Failing tests:** the same id and seed give the same `WorldMatch`; over 1,000 seeded matches the mean
  yellows is 1.8–2.2 and reds 0.06–0.10; no GK scores; a strength move is capped at ±6; **`banned player sits out`**:
  after a red, `xiOf` leaves him out of the next match and he's back after; matches before `switch3a.on` record no
  `WorldMatch`; **a night's world (about 50 matches) runs under 200 ms** in Node (`performance.now()`).
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement; in `play.ts` the strength input becomes `xiStrength(...)` only when
  `on3a` for that date, else the old `rating(w, id)`; the score stays `simResult`'s.
- [ ] **Step 4:** Run → PASS; `npx vitest run tests/football` → no new failures (older-season tests unchanged).
- [ ] **Step 5:** Commit `feat(3a): every world match gets scorers, cards and form`.

### Task 5: The opponent's real players shape Brabo's match

**Files:**
- Modify: `src/football/opponent.ts` (`opponentFor` opts gain `xi?: Person[]; expected?: number`),
  the Brabo match setup in `store/play.ts` (and `tonightInput`), `players/credit.ts` (opponent credits)
- Test: `tests/football/world-opponent.test.ts`

**Interfaces:**
- Produces:
  - `axisAdjust(xi: Person[], expected: number): { shrinks: Partial<AxisValues>; presses: Partial<AxisValues> }` in `world/strength.ts` — FW → Pace, Power; MF → Fuel, Routine; DF → Rest, Shape; GK → Shape; per axis `clamp((mean − expected) / 4, −2, 2)` added to shrinks (attack axes) or presses (defence axes).
  - `opponentFor(club, { rating, xi, expected })` applies `xiStrength` to the rating and adds `axisAdjust`.
  - `creditsFor(...)` gains an optional `oppXi?: { id: string; name: string; position: Position; rating: number }[]`; the opponent's goals and big misses are credited to it with the same weighting, so the commentary names them.
- The XI is frozen at 4 am with the night's inputs (bans included); only matches set up on or after `switch3a.on`.
- [ ] **Step 1: Failing tests:** an opponent whose XI averages 6 above expected gets a higher strength and shrinks
  capped at ±2; Tonight's win % from `tonightInput` equals the % from the input used at kick-off (one fixture night);
  a match set up before the switch gets the same `Opponent` as before; an opponent goal is credited to a named XI
  player.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS, plus `tests/football/chance.test.ts`.
- [ ] **Step 5:** Commit `feat(3a): the opponent's real XI shapes the night`.

### Task 6: Time — ageing, growth, retirement, replacements

**Files:**
- Create: `src/football/world/time.ts`
- Modify: the season turn in `store/play.ts` (where the season closes) to call `seasonTurn` when `on3a`
- Test: `tests/football/world-time.test.ts`

**Interfaces:**
- Produces:
  - `ageAt(p: Person, seasonsSinceSeed: number, seedDate: string): number` — real age at the snapshot plus `floor(seasonsSinceSeed / 2)`.
  - `seasonTurn(people: Map<string, Person>, o: { season: number; seasonsSinceSeed: number; seedDate: string; seed: number; names: (nation: string, r: () => number) => string }): Story[]` — growth (<24 toward potential by 30% of the gap; 24–30 ±1; ≥31 −1 to −3, −2 to −4 from 35; form ±1), retirement (from 33 at 5%, +7 points a year, certain at 39; never for `habitId` people), season tallies reset, replacements (own youth, then any club's youth by need, then invented at the band floor, age 17, flagged), `retirement` stories (`star` at rating ≥ 85) and `debut` stories.
- [ ] **Step 1: Failing tests:** ages move one year every 2 seasons; a 39-year-old always retires; a habit-linked
  person never ages or retires; **`club never below 11`** across 10 simulated season turns on the fixture; an invented
  replacement is flagged and gets no `star`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(3a): the world ages, retires and brings through youth`.

### Task 7: Transfer windows and managers

**Files:**
- Create: `src/football/world/market.ts`
- Modify: `store/play.ts` (a window day and after each matchday, when `on3a`); `calendar.ts` (export `WINDOW_1 = [1, 2, 3]`)
- Test: `tests/football/world-market.test.ts`

**Interfaces:**
- Produces:
  - `windowDay(people, clubs: { id: string; tier: number; rating: number; place: number }[], o: { season; day; deadline: boolean; seed }): Story[]` — per-club mood (buying, selling, standing pat, rebuilding) from place vs rating rank; 15–30 moves across a whole window, spread over its days; buys for the weakest position; some players leave for "abroad" (`clubId: null`, `clubs` closed) and a few arrive; `transfer` stories, `deadline` on the last day; never touches Brabo or a person `onLoanAt`.
  - `managerCheck(people, table: { id: string; place: number; expected: number; played: number; lostRun: number }[], o: { season; matchday; seed }): Story[]` — at risk when 4+ places below expected after 6+ matches, or 5 straight defeats; the chance rises 10 points per matchday at risk; the sacked manager goes `free`; a free manager sacked this season can't be rehired until next; `sacking` and `hiring` stories.
- [ ] **Step 1: Failing tests:** a full window gives 15–30 moves on the fixture world; every club still has 11
  available after it; no person is at two clubs; deadline moves are marked; a club 5 places below expected after 8
  matches is sacked within the season on seed X (fixed); Brabo's habit players never move.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(3a): two windows a season, and managers who get sacked`.

### Task 8: Loans in from the world, and mentoring

**Files:**
- Create: `src/football/world/loans.ts`
- Modify: `market/market.ts`, `market/talks.ts`, `store/market.ts` (the pool becomes the world when `on3a`),
  `globe/loans.ts` (`mentorFor` covers habit players), `content/loans.ts` consumers (the 60-name pool is used only
  before the switch)
- Test: `tests/football/world-loans.test.ts`

**Interfaces:**
- Produces:
  - `unitFor(position: Position, need: (u: Unit) => number): Unit` — FW → Pace | Power, MF → Fuel | Routine, DF/GK → Rest | Shape, whichever has the higher need (weaker 4th place).
  - `weeklyLoanList(people, roster, o: { date; seed; scouted: string[] }): string[]` — 3 person ids for Brabo's weakest unit, at least one rated above that unit's 4th place; scouted people (Task 10) first when they fit.
  - `menteeOf(roster, unit): string` — the habit player with the lowest overall among the unit's 4.
  - `mentorDay(...)`: the existing 1.5 mentor factor applies to the mentee's growth on each day his habit is done.
  - `endLoan(...)`: 5 or more done days of 7 (or of 10) → `breakthrough` (+1 overall or a trait); writes `loan-in`, `mentor` (one per done day) and `breakthrough` stories; the player returns to his club (`onLoanAt` cleared).
- [ ] **Step 1: Failing tests:** the list has 3 people and one upgrade on the fixture; a loaned person leaves his
  club's XI for the stay; the mentee is the unit's lowest; 5 done days gives a breakthrough and 4 doesn't; stays are
  7 days, 10 with the loan-manager tech; before the switch the old pool still serves.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(3a): loans in from the whole world, with a habit to mentor`.

### Task 9: Signing for good, the tie and the cap

**Files:**
- Modify: `world/loans.ts`, `market/talks.ts` (a `sign` talk kind on the same three rounds), `players/types.ts`
  (`FbPlayer.realId?: string; tiedHabit?: string`), `players/places.ts` (cap), the match-night chance input for a
  real player, the player card and Squad screen (name, plain crest art, shown 1–20 rating)
- Test: `tests/football/world-signing.test.ts`

**Interfaces:**
- Produces:
  - `signingFee(p: Person, opinion: number): number` — from rating and age, moved by opinion.
  - `signForGood(w: World, personId: string, date: DayKey): FbPlayer` — creates an `FbPlayer` with `realId`, `tiedHabit` = the mentee's habit, unit from `unitFor`; the Person moves to `clubId: 'brabo'`; a `signed` story.
  - `placesOf` enforces at most 2 `realId` players among a unit's 4; a third sits in reserve.
  - A loan's start and a signing also write an `fbNews` row with `parcel: 'squad'`, so "Comings and goings" carries
    them (spec §10).
  - A real player's day scale is his `tiedHabit`'s day scale (the same function habit players use); if his tied habit's player leaves, he re-ties to the unit's habit with the most logged days in 4 weeks (a story beat).
- [ ] **Step 1: Failing tests:** signing is offered when a loan ends; the fee rises with rating and falls with age;
  a third real player in a unit goes to reserve; a skipped tied-habit day lowers his chance weight like a habit
  player's; **`sign after his club changed`**: a loan whose player was sold mid-stay ends cleanly and signing talks
  open with his new club; re-tie on his habit's departure.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS; `npx vitest run tests/football` → no new failures.
- [ ] **Step 5:** Commit `feat(3a): sign a loan player for good, tied to a habit`.

### Task 10: Scouts find people

**Files:**
- Modify: `scouts/scouts.ts` (`scoutTargets` lists divisions 1–8), `fog/report.ts` (`ScoutReport.people?: string[]`),
  `store/scouts.ts`, the academy signing path (`players/youth.ts` and the talks store)
- Test: `tests/football/world-scouts.test.ts`

**Interfaces:**
- Produces: a club trip reports its XI's true ratings and potentials (marks those people `known`); a division
  reports its 3 highest-potential players; abroad reports up to 2 prospects (aged 15–21, not at a world club; invented
  when the real youth runs dry). A found prospect can be signed to the academy through the talk rounds; an academy
  `realId` counts toward the Task 9 cap when among the 4.
- [ ] **Step 1: Failing tests:** division 7 and 8 appear in `scoutTargets`; each assignment kind reports the right
  people; a signed prospect joins the academy with `realId`; unsigned prospects stay in the world.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(3a): scouts report real people and prospects`.

### Task 11: Former and loaned-out players, and the heads-up

**Files:**
- Create: `src/football/world/former.ts`
- Modify: `store/globe.ts` (loans out by the loan manager: reserves outside the 4 and academy youngsters, 7 days,
  to a club below Brabo needing that position), the player card (recall, and "No loans" toggle stored on the
  `FbPlayer` as `noLoan?: boolean`), `store/hooks.ts` (`tieNoteOf` gains the heads-up), `players/departures.ts`
  (a returning player leaves the world)
- Test: `tests/football/world-former.test.ts`

**Interfaces:**
- Produces:
  - `facingNote(people, oppId: string, roster): string | undefined` — "Brabo may face Squats tonight — he's at Mechelen now." for the first habit-linked person in tonight's opponent XI.
  - `loanOutNight(...)`: the loan manager's picks, `loan-out` stories with games, goals and the trait or form brought home.
- [ ] **Step 1: Failing tests:** a former player at tonight's opponent gives the heads-up text above; a player with
  `noLoan` is never loaned out; recall ends the loan that night; **`returning player leaves the world XI`**: a former
  player whose habit is done again is back in Brabo's roster and not in his world club's `xiOf` the same night.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(3a): former and loaned-out players play on, and Tonight warns you`.

### Task 12: Retention and size

**Files:**
- Create: `src/football/world/retention.ts`
- Modify: the season turn in `store/play.ts` (call `prune` when `on3a`)
- Test: `tests/football/world-size.test.ts`

**Interfaces:**
- Produces: `prune(o: { season: number }): Promise<void>` — deletes `fbWorldMatches` and `fbStories` older than the
  previous season after writing a season summary (final tables, top 10 scorers) into the season row.
- [ ] **Step 1: Failing tests:** after 4 simulated seasons on the fixture world, only the current and previous seasons'
  world matches remain, older seasons keep their summary, and the JSON export of all `TABLES` is under 5 MB.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(3a): keep two seasons of world detail`.

### Task 13: The real snapshot (build script and data)

**Files:**
- Create: `Football shared/league/build_people.py` (outside the repo, beside `build_world.py`), and its output
  `src/football/data/people.json`
- Test: `tests/football/people-data.test.ts`

**Interfaces:**
- Consumes: `data/world.json` club ids and names; the `Snapshot` shape (Task 3).
- The script: English Wikipedia squad tables (home-language page when thin); EA FC overall/potential and FM CA/PA ÷ 2
  from public pages within each site's terms; mean of the two, else the one, else band and role (captain or regular
  starter: band's top third; others: middle); hand-checked aliases for club matching; up to 3 invented fillers per
  club, more fails; youth 15–21 up to 5 a club; managers plus about 40 free ones. It prints the fallback count, which
  the owner sees before the snapshot is used (round 17, K a).
- [ ] **Step 1: Failing test** `people-data.test.ts`: every club id in `world.json` has a manager and 11 players; no
  name at two clubs; ratings 1–100; `taken` is set; at most 3 invented per club.
- [ ] **Step 2:** Run → FAIL (no file). **Step 3:** Write and run the script; report the fallback count to the owner.
- [ ] **Step 4:** Run → PASS; the whole suite under `TZ=UTC` too.
- [ ] **Step 5:** Commit `data(3a): the real people snapshot` (only `people.json` and the test; the script lives in
  `Football shared`).
