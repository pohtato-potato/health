# Football part 3b: the World section and the news — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tell the owner what the 3a world does: a World section with a daily front page and a 3-day round-up, club and
player pages, a parcel tile and a tab dot, awards, and season stories — with Brabo's unwatched result hidden everywhere.

**Architecture:** A pure storyteller (`src/football/world/storyteller.ts`) ranks 3a's `fbStories` and picks lines from
a new bank (`src/football/data/worldPress.ts`) by facts. The fold builds the front page and round-up and saves them in
`FbSave.worldDesk`. The screens live in `src/screens/football/world/` (the folder already exists for globe screens; new
files are prefixed `Wd`). The story writers for awards and season stories run in the fold, behind 3a's `on3a`.

**Tech Stack:** React 19, TypeScript, Dexie, Vitest (fake-indexeddb, server render).

**Spec:** `docs/superpowers/specs/2026-12-06-football-part3b-design.md` (with 3a's design and the decisions file,
rounds 2–6, 8, 14–18).

## Global Constraints

- Only Brabo's own unwatched result is hidden; everything else in the world shows (owner, 5). One helper,
  `hideUnwatched`, is used by every World view, League tables, League → News and the parcel tile.
- Every printed line fits the actual facts (who won, margin, scorer); when no line fits, print the plain fact.
- No line repeats within 30 days; no headline kind twice in 3 days.
- Front page at most 5 items; round-up at most 20; the tab dot at most once a day, never for a story that spoils.
- No recaps or reports for other matches; no journalist, no letters, nothing that asks the owner to act.
- Habit players can't be sold; big clubs' interest is a story only, at most one a fortnight.
- Section order: Tonight, Club, World, League, Story. Both route tables list every new route.
- `fbNews` and `fbStories` keep the current and previous seasons; older rows fold into a season summary.
- Facts come from 3a's `StoryFacts` union (`world/types.ts`); add kinds only by appending to it.
- Tests use invented names and round numbers. Commit messages end with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Brabo's match is waiting while the world's other results from that night show: the front page, the club page of
   Brabo's opponent, the table and League → News show nothing derived from Brabo's result → Task 1 test
   `waiting night leaks nothing`.
2. A day with no stories (an off day, or before the 3a switch) shows a calm empty front page, no parcel tile and no
   dot → Task 2 test `quiet day`.
3. The final day while Brabo's match waits: the ticker shows Brabo as "playing" and other grounds' full scores only
   after the owner reaches that minute in the live match → Task 7 test `ticker in step`.
4. The nemesis when nobody leads clearly (a tie) shows no nemesis, and it changes when someone else leads → Task 6
   test `no clear nemesis`.
5. A retired or sacked person is never quoted or listed as current after the day it happened → Task 1 test
   `no contradictions`.

---

### Task 1: The storyteller, the line bank and one spoiler rule

**Files:**
- Create: `src/football/world/storyteller.ts`, `src/football/data/worldPress.ts`, `src/football/world/spoilers.ts`
- Modify: `src/screens/football/league/News.tsx` (and whatever feeds `NewsFeed`), League tables' data hook
- Test: `tests/football/storyteller.test.ts`, `tests/football/world-spoilers.test.tsx`

**Interfaces:**
- Consumes: 3a `Story`, `StoryFacts`, `visibleStories`; `pickLine` rules from `news.ts:60-81`.
- Produces:
  - `type Nearness = 'brabo' | 'former' | 'division' | 'nemesis' | 'top' | 'rest'`; `nearnessOf(s: Story, ctx: { braboTier: number; nextOpp?: string; nemesis?: string; rivals: string[]; tierOf: Record<string, number>; habitPeople: Set<string> }): Nearness`
  - `rank(stories: Story[], ctx, recent: { id: string; date: DayKey; kind: StoryKind; subjects: string[] }[]): Story[]` — score = weight + nearness bonus (brabo 40, former 30, division 20, nemesis 15, top 10, rest 0) − 25 for a subject headlined in the last 3 days.
  - `lineFor(s: Story, used: { id: string; date: DayKey }[], names: (id: string) => string): { text: string; lineId?: string }` — from `WORLD_PRESS` (`{ id; kind: StoryKind; text: string; needs: string[]; fits?: (f) => boolean; tone: 'straight' | 'light' }[]`); plain fact when nothing fits.
  - `hideUnwatched<T>(items: T[], matchIdOf: (t: T) => string | null | undefined, watched: (id: string) => boolean): T[]` in `world/spoilers.ts`.
- [ ] **Step 1: Failing tests:** ranking puts a former-player story above a top-division one of equal weight; a
  subject headlined yesterday drops; `lineFor` never picks a win line for a loss (iterate every `result` line over
  a W, D and L fact set); no line within 30 days; plain fact when none fits; **`no contradictions`**: a story about
  a manager sacked today isn't followed by a line quoting him as manager tomorrow (the bank's manager lines require
  `facts.managerId` to equal the club's current manager); **`waiting night leaks nothing`** (server-render League →
  News, a League table and a club page with one waiting Brabo match and stored kick-off lines: no score, result
  word or table change from that match appears).
- [ ] **Step 2:** Run `npx vitest run tests/football/storyteller.test.ts tests/football/world-spoilers.test.tsx` → FAIL.
- [ ] **Step 3:** Implement; write about 120 lines in the bank across the 14 kinds (results straight; transfers and
  giant-killings may be light).
- [ ] **Step 4:** Run → PASS; `npx vitest run tests/football` → no new failures.
- [ ] **Step 5:** Commit `feat(3b): the storyteller, the world's line bank, and one spoiler rule`.

### Task 2: The World section, front page and round-up

**Files:**
- Create: `src/football/world/desk.ts`, `src/screens/football/world/WdHome.tsx`, `WdRoundup.tsx`, `WdClubs.tsx`
- Modify: `src/screens/football/FootballHome.tsx` (`SECTIONS` gains `{ id: 'world', label: 'World', path: '/football/world' }`
  after Club), `src/screens/football/Football.tsx` and `src/App.tsx` (routes `/football/world`, `/football/world/roundup`,
  `/football/world/clubs`), `src/football/store/tables.ts` (`FbSave.worldDesk`), `store/play.ts` (build at the fold)
- Test: `tests/football/world-desk.test.ts`, `tests/football/world-screens.test.tsx`

**Interfaces:**
- Produces:
  - `FbSave.worldDesk?: { front: { date: DayKey; ids: string[] }; roundups: { date: DayKey; ids: string[] }[]; used: { id: string; date: DayKey }[]; dotSeen?: DayKey }`
  - `buildFront(w: World, date: DayKey): void` — the day's ranked stories, at most 5 (headline first), fixed for the day.
  - `buildRoundup(w: World, date: DayKey): void` — every third day since `switch3a.on`, at most 20, grouped as results that mattered, moves, managers, rising youth, your former players; keeps current and previous season.
  - The About line: "Real squads as of the snapshot taken on <taken>; the world has gone its own way since."
- [ ] **Step 1: Failing tests:** the front page holds ≤ 5 with the headline first; it's the same all day; a round-up
  appears on day 3, 6, 9… after the switch with ≤ 20 items in the five groups; **`quiet day`**: no stories → the
  page says "A quiet day around the world." and nothing else; the section bar lists Tonight, Club, World, League,
  Story; `routes-wired` passes.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement in the app's current Football style (Aurora, PageHead, Panel). **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(3b): a World section with a daily front page and a round-up every 3 days`.

### Task 3: Club pages and player pages

**Files:**
- Modify: `src/screens/football/league/ClubPage.tsx`, `src/football/store/league.ts`
- Create: `src/screens/football/world/WdPerson.tsx` (route `/football/world/person`, `?id=`)
- Test: `tests/football/world-club-page.test.tsx`

**Interfaces:**
- Produces:
  - `clubWorld(clubId: string): Promise<{ fixtures: WorldMatch[]; xi: Person[]; manager?: Person; pastManagers: { id: string; name: string; from: string; to?: string }[]; news: Story[] }>` in `store/league.ts` — fixtures from `fbWorldMatches` (home or away = club) plus Brabo's own matches, all competitions, newest first.
  - Club page sections: Fixtures and results (scorers on tap; Brabo's waiting match reads "Watch first"), Squad (position, age, shown 1–20 rating via `shownRating(real, braboTier)`, form dots, season goals, a "Former Brabo" mark for `habitId` people), Manager (and time in the job), News (spoiler-filtered).
  - Player page: clubs, seasons, goals, rating over time (from season summaries), retirement.
- [ ] **Step 1: Failing tests:** a club page lists a world match between two other clubs; Brabo's waiting match shows
  "Watch first" and no score; a former habit player is marked; a retired person's page says retired and he's not in
  the squad; the existing club-page tests still pass.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(3b): every club's own fixtures, squad and manager, and a page for every player`.

### Task 4: The parcel tile and the tab dot

**Files:**
- Modify: `src/football/parcel.ts` (`TileKind` gains `'world'`, after `'result'` in `TILE_ORDER`; `TILE.world = { ink: '#7fd8c8', title: 'Around the world' }`),
  `src/football/store/around.ts`, `src/screens/football/Parcel.tsx`, `src/ui/TabBar.tsx`
- Test: `tests/football/world-parcel.test.tsx`

**Interfaces:**
- Produces: the tile shows the front page's headline and the top story whose nearness is `brabo` or `former`, if any;
  `worldDot(save, stories, date): boolean` — true when an unseen story of nearness brabo/former/division-with-next-opponent
  and weight ≥ 70 arrived today and doesn't spoil; opening `/football/world` sets `worldDesk.dotSeen = date`.
- [ ] **Step 1: Failing tests:** the tile appears only with stories; `PARCEL_MAX` stays 6; the dot shows once and
  clears on opening World; a spoiling story never sets it; **`quiet day`** (no tile, no dot).
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(3b): "Around the world" in the parcel, and a dot on the tab for big news`.

### Task 5: Awards

**Files:**
- Create: `src/football/world/awards.ts`, `src/screens/football/world/WdAwards.tsx` (route `/football/world/awards`)
- Modify: the season turn and the 1st-of-month hook in `store/play.ts`; the 2b album fill
- Test: `tests/football/world-awards.test.ts`

**Interfaces:**
- Produces: `seasonAwards(...)` and `monthAwards(...)` returning `{ award: 'player' | 'boot' | 'young' | 'manager'; tier?: number; ranked: { id: string; habit: boolean; value: number }[] }[]`
  — player of the season by division (mean mark × games, min 6 games), Golden Boot (goals, all divisions), young player (≤ 21, academy included), manager of the season (real managers only).
  Habit players' match ratings map onto 3a's `markOf` scale. A habit player in a top 3 → an `award` story (append `'award'` to `StoryKind` with facts `{ award; place; id; habit: boolean; season }`), weight 90, and an album card.
- [ ] **Step 1: Failing tests:** a habit player with the most goals wins the Golden Boot over real players; fewer
  than 6 games can't win player of the season; a manager award never goes to a habit; a habit top-3 writes the story
  and the card once.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(3b): awards where habits stand against real players`.

### Task 6: Season stories

**Files:**
- Create: `src/football/world/seasonStories.ts`
- Modify: `store/play.ts` (call after each night when `on3a`), Tonight preview (`store/hooks.ts`) for the nemesis
- Test: `tests/football/world-season-stories.test.ts`

**Interfaces:**
- Produces (each appends its kind to `StoryKind`):
  - `milestones(...)`: 100 goals, a hat-trick, a big move (rating ≥ 85 to a higher division), a 10th season at one club.
  - `giantKillers(...)`: a cup win by a club 3+ divisions lower; weight 50 + 10 × the gap; Brabo's own hidden until watched (`spoils`).
  - `nemesisOf(history, now): { id: string; kind: 'person' | 'club' | 'manager' } | undefined` — over the last 2 seasons: goals against Brabo (person), wins against Brabo (club, manager), cup exits caused (×2); the leader must be at least 2 points clear, else none. Shown on Tonight's preview when he meets Brabo.
  - `bigClubWatching(...)`: a habit player in the top 5% of his division's form for 21 days → a top-division club "is watching" story; at most one per 14 days; never a sale.
- [ ] **Step 1: Failing tests:** each writer fires on its fixture and not otherwise; **`no clear nemesis`** (a tie
  gives none; a new clear leader replaces the old); big-club interest is at most one a fortnight and changes no
  squad state.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(3b): stars' careers, giant-killers, a nemesis, and big clubs watching`.

### Task 7: The final day

**Files:**
- Create: `src/screens/football/world/WdTicker.tsx`
- Modify: `src/screens/football/match/Live.tsx` (mount the ticker on the last league matchday), the World home on that day
- Test: `tests/football/world-ticker.test.tsx`

**Interfaces:**
- Produces: `tickerAt(matches: WorldMatch[], minute: number): { id: string; home: string; away: string; score: [number, number] }[]` — replays stored scorer minutes; only matches that matter (title, promotion and relegation places, from the tables before the day). On the World page, Brabo's match reads "playing" until watched; other matches show their full time.
- [ ] **Step 1: Failing tests:** at minute 0 all scores are 0–0; a goal stored at 67' shows from 67; **`ticker in step`**:
  during Live at minute 30 the ticker shows only goals up to 30; only deciding matches are listed.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(3b): the final day ticker, in step with Brabo's match`.

### Task 8: News housekeeping

**Files:**
- Modify: `src/football/world/retention.ts` (3a), the season turn
- Test: `tests/football/world-news-retention.test.ts`

**Interfaces:**
- Produces: `fbNews` rows older than the previous season fold into the season summary (count by kind, plus the 10
  heaviest headlines' text) and are deleted; `worldDesk.used` and `roundups` keep two seasons.
- [ ] **Step 1: Failing tests:** after 3 season turns only two seasons of news remain, the summary holds the 10
  headlines, and the history book still renders.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS; full `npx vitest run`; `npx tsc -p . --noEmit`.
- [ ] **Step 5:** Commit `feat(3b): two seasons of news, older seasons summarised`.
