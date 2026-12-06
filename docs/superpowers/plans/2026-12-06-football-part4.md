# Football part 4: stories from the habits — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the owner's habits stories they watch unfold: a read-only dressing-room chat, habit storylines, an
automatic captain and leaders, legends at a visible mark with a testimonial, habit and club eras, rivals who remember,
and Old Selves founded on the 1st.

**Architecture:** A new pure module family `src/football/story4/` (habits index, storylines, chat, leaders, legends,
rivalry memory, eras, founding) plus the line bank `src/football/data/chat.ts`. The fold runs a part-4 night step in
`store/play.ts` `nightAfter` (after the night's matches) behind a one-time `save.switch4`, set at the first 4 am fold
after release on a night when `switch3a` is set. Part-4 state lives in `save.part4`; chat lines in a new Dexie table
`fbChat` (version 20). Stories go into 3a's feed with new kinds added at the end of `StoryFacts`.

**Tech Stack:** React 19, TypeScript, Dexie (IndexedDB), Vitest with fake-indexeddb.

**Spec:** `docs/superpowers/specs/2026-12-06-football-part4-design.md` (decisions: `Football shared/decisions/DECISIONS.md`,
rounds 3–5, 14–18; Claude's calls for this build under "Part 4 build (6 Dec)").

## Habit data (the builder check: named here)

Every habit signal reads the same data the players' ratings and part 1's Power rule read, through
`globe/duty.ts` `loggedOn` semantics: exercise sets (`h.sets`, Hevy and home alike) by the player's `refs`; steps,
walks and routes; food (`h.kcal`, `h.meals`); checklist ticks; weigh-ins and waist; sleep. Sick days count as not
logged. Personal bests: a set marked `'!!'` for an exercise player's refs (Train's record mark, the one part 1's Power
counts), and `domain/dayRecords.ts` day records for steps, sleep and protein mapped to the `steps`, `hours` and
`protein` players. Place changes: the four of each unit read night to night from the roster's `status`.

## Global Constraints

- Every draw is seeded with `hashSeed(...)`/`rng(...)` from `src/football/rng.ts`; no `Math.random`.
- Nothing changes a match stored before `save.switch4.on`; part 4 never rewrites `fbMatches` rows.
- `switch4` runs only on a night when `switch3a` is set, after `switchTo3a` in `clubDay`; it is quiet (no beats for
  streaks already running, no legends retro-fired with testimonials).
- Shown odds = used odds: the default captain axis goes through `armbandOf(save)` in every place that reads
  `save.captain` for a match input (`levelNightIn`, `braboMaybe`, `store/players.ts` night opts, `store/dependents.ts`).
- Chat lines and stories that reveal a Brabo result carry `spoils` = that match id and stay hidden until the stored
  match has `watched: true`.
- The chat never addresses the owner (no "you"/"your") and never asks (no "?"); slumps are told as a dip with a way
  back, never a scolding.
- At most 6 chat lines a day; a day with no events has no lines. No bank line twice within 30 days.
- At most 4 storylines open at once, the most active first.
- Stories carry facts, never sentences; part 4's new kinds are appended at the end of 3a's `StoryFacts` union. 3a's
  other files, the World section, `worldPress` and the storyteller are not touched.
- Both route tables (`src/App.tsx`, `src/screens/football/Football.tsx`) list any new route (guarded by
  `tests/football/routes-wired.test.ts`).
- Real backups never enter the repo; tests use round made-up numbers and invented names.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. A save that skipped releases and opens after days away: 2a, 2b, 3a and 4 switch in order on one night, part 4
   switches once, and the catch-up nights don't flood the chat (≤ 6 lines a night) → Task 1 test
   `switch4 after a 5-night gap` and Task 4 test `catch-up keeps 6 a night`.
2. An unwatched Brabo match: its chat lines and stories are hidden in the chat page, the parcel tile and the feed
   until the match is watched, then shown → Task 4 test `chat hides an unwatched result`.
3. The default captain: Tonight's win % equals the kick-off % when the armband comes from the automatic captain, and
   the owner's own pick still wins → Task 5 test `default captain shown equals used`.
4. Tone: no bank line addresses the owner or asks, every slump line has a way back → Task 3 test
   `bank never addresses the owner`.
5. A match stored before the switch is unchanged after the switch and 10 folded nights, and no part-4 default applies
   to a match set up before `switch4.on` → Task 1 test `stored matches unchanged across the switch`.

---

### Task 1: Storage, version 20, the switch and the new story kinds

**Files:**
- Modify: `src/db/db.ts` (version 20, `fbChat: 'id, date, season'`, in `TABLES`), `src/football/store/tables.ts`
  (`FbSave.switch4?: { on: DayKey }`, `FbSave.part4?: Part4State`), `src/football/store/play.ts` (`World.chat`,
  `loadWorld`, `saveWorld`, `clubDay` switch call), `src/football/world/types.ts` (append kinds only)
- Create: `src/football/story4/types.ts`, `src/football/store/switch4.ts`
- Test: `tests/football/part4-switch.test.ts`

**Interfaces:**
- `story4/types.ts`:
  - `type Speaker = { role: 'habit' | 'staff' | 'mentor' | 'former' | 'captain'; name: string; ref?: string; club?: string }`
  - `interface ChatLine { id: string; date: DayKey; season: number; speaker: Speaker; text: string; lineId: string; spoils: string | null; thread: string }`
  - `interface Storyline { id: string; habitId: string; kind: 'streak' | 'slump' | 'best' | 'pushing' | 'arrival'; from: DayKey; last: DayKey; beats: string[]; open: boolean; heat: number }`
  - `interface Part4State { lines: Storyline[]; captain?: { id: string; unit: Unit; since: DayKey; season: number }; leaders?: Partial<Record<Unit, string>>; honours: { id: string; name: string; real: boolean; on: DayKey; why: string }[]; eras: Era[]; unitWeeks: { week: DayKey; means: Partial<Record<Unit, number>> }[]; near: string[]; founded: string[]; chatted: string[] }`
  - `interface Era { id: string; kind: 'habit' | 'club'; name: string; from: DayKey; to: DayKey; best: string[] }`
- `world/types.ts` `StoryFacts` gains (at the end): `{ kind: 'storyline'; habitId; line: Storyline['kind']; beat: string; n?: number }`,
  `{ kind: 'captain'; habitId; unit: string; from?: string }`, `{ kind: 'legend'; subject: string; real: boolean; why: string }`,
  `{ kind: 'era'; era: 'habit' | 'club'; name: string; from: DayKey; to: DayKey }`, `{ kind: 'old-self'; month: string }`.
- `store/switch4.ts`: `on4(save, date): boolean`; `switchTo4(w: World, date: DayKey): void` — only when `switch3a`
  is set and not `switch4`; sets `switch4 = { on: date }`, `part4 = emptyPart4()`, a `'club'` news line "The dressing
  room opens: the squad has a group chat now."; picks the first captain quietly (Task 5 fills it in).
- `World` gains `chat: ChatLine[]` (new this run); `loadWorld` also loads `used` chat line ids of the last 31 days
  into `w.chatUsed`; `saveWorld` `bulkPut`s `w.chat`.
- [ ] **Step 1: Failing tests:** `db.verno === 20`, `fbChat` exists and is in `TABLES`; a v19 database with a
  `fbStories` row opens at v20 intact; `switchTo4` twice switches once; no switch without `switch3a`;
  **`switch4 after a 5-night gap`**: a 2a-only save folded over 5 nights runs 2a, 2b, 3a, 4 on the first night in
  that order; **`stored matches unchanged across the switch`**: a stored match is deep-equal after the switch and
  10 folded nights; World round-trip keeps one ChatLine.
- [ ] **Step 2:** Run `npx vitest run tests/football/part4-switch.test.ts` → FAIL.
- [ ] **Step 3:** Implement. **Step 4:** Run → PASS; `npx vitest run tests/football` → no new failures.
- [ ] **Step 5:** Commit `feat(4): version 20 — the chat table, part 4's switch and story kinds`.

### Task 2: The habit index and storylines (pure)

**Files:**
- Create: `src/football/story4/habits.ts`, `src/football/story4/storylines.ts`
- Test: `tests/football/part4-storylines.test.ts`

**Interfaces:**
- `habitIndex(h: Health, players: Iterable<FbPlayer>): Map<string, Set<DayKey>>` — the dates each player's habit was
  logged, the same answer as `loggedOn` for every (player, date), built in one pass (exercise sets grouped by
  exercise id first).
- `bestsOn(h: Health, players, date): Set<string>` — player ids with a personal best on `date` (see "Habit data").
- `streakOf(dates: Set<DayKey>, date): number` — consecutive logged days ending on `date`.
- `storylinesDay(prev: Storyline[], i: { date; players: { id; name; unit; status; overall; realId?; signed }[]; logged: Map<string, Set<DayKey>>; bests: Set<string>; fourth: Record<Unit, number>; fourBefore: Set<string>; fourNow: Set<string> }): { lines: Storyline[]; beats: Beat[] }`
  - `interface Beat { habitId; line: Storyline['kind']; beat: 'open' | 'milestone' | 'ended' | 'back' | 'closing' | 'took' | 'settled'; n?: number; weight: number }`
  - Streak: opens at 5 days; beats at 5, 10, 20, 30; `ended` when it breaks. Slump: last 7 days' logged count below
    half the 4-week weekly mean (mean ≥ 2) → `open`; logged ≥ the mean again in a 7-day window → `back`, closed.
    Best: a one-beat line the night of the record. Pushing: a reserve within 2 of his unit's 4th → `closing`; moving
    into the four → `took`, closed. Arrival: a real player (`realId`) signed in the last 14 days → `open` on signing,
    `settled` at day 14.
  - At most 4 open; when a fifth would open, the lowest `heat` (beats in the last 7 days, then newest) closes quietly.
  - Weights: best 50, streak milestone 30 + n, slump open 35, back 45, took 55, ended 25, arrival 40.
- [ ] **Step 1: Failing tests:** the index equals `loggedOn` over 60 days for one player of every kind on a synthetic
  Health; a 5-day streak opens with a beat and a 10th day beats again; a break ends it with an `ended` beat; a slump
  opens and comes back; a sick day is not logged; a reserve 1 below the 4th gets `closing` then `took`; a fifth line
  never makes 5 open.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(4): habit storylines read from the logs`.

### Task 3: The chat engine and its line bank (pure)

**Files:**
- Create: `src/football/data/chat.ts`, `src/football/story4/chat.ts`
- Test: `tests/football/part4-chat.test.ts`

**Interfaces:**
- `type ChatEvent` — a union on `kind`: `'beat'` (a Beat and the habit's name), `'mentor'` (mentor name, habit name,
  done), `'staff'` (staff id, name, role, the staff line text), `'captain'` (new, old), `'near-legend'` (name, what),
  `'legend'` (name, real), `'former-goal'` (name, club, spoils?), `'match'` (matchId, score, result, opp name, comp,
  callback?: string), `'old-self'` (month name), `'era'` (name). Each carries `weight` and `spoils: string | null`.
- `data/chat.ts`: `CHAT_BANK: ChatLineDef[]`, `ChatLineDef = { id: string; on: ChatEvent['kind']; who: Speaker['role'] | 'subject' | 'teammate'; fits?: (e) => boolean; text: string /* {name} {n} {club} {opp} {score} {by} */; reply?: string[] /* ids of lines that answer it */ }`.
  At least 3 lines for each event kind (and for each beat kind), plain and straight about results.
- `chatDay(events: ChatEvent[], o: { date; season; seed: number; used: { id: string; date: DayKey }[]; cast: { teammates: Speaker[]; staff: Speaker[]; captain?: Speaker } }): ChatLine[]`
  — sorts events by weight, takes the top 2 as exchanges (an opener and up to 2 replies), at most 6 lines; skips a
  bank line used in the last 30 days; nothing in → nothing out. Line ids `${date}:chat:${n}`; each exchange's lines
  share a `thread`; a line inherits its event's `spoils`.
- [ ] **Step 1: Failing tests:** a quiet day gives no lines; 5 weighty events give ≤ 6 lines in ≤ 2 threads, the
  heaviest first; a line used 10 days ago is not reused, one used 31 days ago may be; a match event's lines carry its
  `spoils`; **`bank never addresses the owner`**: no bank text contains a whole-word "you"/"your" or "?", every slump
  line mentions a way back (a bank flag `wayBack: true` checked for every `slump` opener); the same seed gives the same
  lines.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(4): the dressing-room chat and its line bank`.

### Task 4: The part-4 night in the fold, and the chat's visibility

**Files:**
- Create: `src/football/store/story4.ts` (the night step and readers)
- Modify: `src/football/store/play.ts` (`nightAfter`: `if (on4(w.save, date)) story4Night(w, date, staffToday)`
  before the staff report is settled; `afterNight` former-goal event), `src/football/world/retention.ts` is NOT
  touched — `store/story4.ts` exports its own `pruneChat`, called beside 3a's `prune` in `saveWorld`
- Test: `tests/football/part4-night.test.ts`

**Interfaces:**
- `story4Night(w: World, date: DayKey, staff: StaffEvent[]): void` — builds the habit index once per fold (cached on
  `w`), runs `storylinesDay`, pushes a `'storyline'` story per beat (weight from the beat, `subjects.habits`), gathers
  the night's ChatEvents (beats; 3a's `mentor` stories of the date; the staff line from `staffLineFor` when that
  date has no waiting Brabo match; Brabo matches stored and not yet in `part4.chatted`, each with `spoils = match.id`;
  former players' goals; Tasks 5–9 add theirs) and appends `chatDay(...)` to `w.chat`.
- `visibleChat(lines: ChatLine[], watched: (id: string) => boolean): ChatLine[]` and
  `loadChat(o?: { since?: DayKey }): Promise<ChatLine[]>` — visible lines, newest day first, from `fbChat` with
  `watched` read from `fbMatches`.
- `pruneChat(season: number): Promise<void>` — deletes chat rows older than the previous season.
- [ ] **Step 1: Failing tests:** a 6-day streak on a synthetic save gives a storyline story and chat lines on its 5th
  night; **`chat hides an unwatched result`**: the night's match lines are stored but `loadChat` hides them until
  `markWatched(id)`; a quiet night writes no chat; **`catch-up keeps 6 a night`**: 10 folded nights with busy habits
  never give a date more than 6 lines; a staff report lands in both news and chat; after 3 season turns only the
  current and previous seasons' chat remains.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS; `npx vitest run tests/football` → no new failures.
- [ ] **Step 5:** Commit `feat(4): the night writes storylines and the chat; results wait until watched`.

### Task 5: Captain and leaders

**Files:**
- Create: `src/football/story4/leaders.ts`
- Modify: `store/story4.ts` (pick at the switch; review in `endSeason2` when `on4`), `store/play.ts`
  (`levelNightIn`, `braboMaybe` read `armbandOf`), `store/players.ts` and `store/dependents.ts` (same),
  `store/switch4.ts`
- Test: `tests/football/part4-leaders.test.ts`

**Interfaces:**
- `pickLeaders(players: { id; unit; overall; status }[], logged: Map<string, Set<DayKey>>, from: DayKey, to: DayKey): { captain?: string; leaders: Partial<Record<Unit, string>> }`
  — among players in the four (`status === 'squad'`), order by logged days in `[from, to]`, then longest streak in it,
  then overall, then name; the best of each unit is its leader; the best leader is captain.
- `armbandOf(save: Pick<FbSave, 'captain' | 'part4' | 'switch4'>, date?: DayKey): Axis | undefined` — the owner's
  `save.captain` when set, else the automatic captain's unit (only on or after `switch4.on`).
- Review at each season's turn: a new captain writes a `'captain'` story (weight 70), news "X takes the armband from Y."
  and a hand-over chat exchange (the old captain speaks first). Leaders change quietly (news line only).
- [ ] **Step 1: Failing tests:** logged days decide before streak, streak before rating; the captain is one of the
  6 leaders; a change writes news, story and a chat thread with the old captain first; **`default captain shown
  equals used`**: with `save.captain` unset after the switch, `tonightInput`'s win % equals the kick-off match's %, and
  the input's captain is the automatic unit; with `save.captain` set, the owner's pick wins; before `switch4.on` no
  default applies.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS, plus `tests/football/chance.test.ts`.
- [ ] **Step 5:** Commit `feat(4): an automatic captain and six leaders, reviewed each season`.

### Task 6: Legends at a visible mark, and testimonials

**Files:**
- Create: `src/football/story4/legends.ts`
- Modify: `store/story4.ts`, `store/play.ts` (`clubDay`: mark part-4 legends just before the existing
  `treeLegends` line), `store/tree.ts` (`treeLegends` words for the new reasons), `players/types.ts`
  (`clubLegend.why` gains `'years' | 'sessions' | 'matches'`), the player page (`screens/football/players/Screens.tsx`:
  the mark bar)
- Test: `tests/football/part4-legends.test.ts`

**Interfaces:**
- `legendMark(p: FbPlayer, o: { today: DayKey; founded: DayKey; sessions: number }): { progress: number; why?: 'years' | 'sessions' | 'matches'; label: string }`
  — a habit: 730 days at the club (from the later of `signed` and the club's founding) or 300 logged sessions in that
  time; a real player (`realId`): 730 days at Brabo or 100 apps. `progress` 0–1 is the nearer of the two.
- On reaching it (on or after `switch4.on`): `clubLegend = { on, why }`; a `'legend'` story (weight 95); a send-off
  chat thread (3 lines: the legend, the captain, a teammate); `awardCard(..., 'legend', 'A Legend card for X')`;
  `part4.honours` gains him. At 90% once (`part4.near`): a `near-legend` chat event. A legend who leaves keeps the
  title (existing behaviour); the honours board keeps him.
- [ ] **Step 1: Failing tests:** a habit at 300 sessions is a legend with why `sessions`; at 729 days not, at 730
  `years`; a real player at 100 apps `matches`; the story, chat thread, card and honours entry each appear once; the
  90% beat fires once; nobody is retro-fired at the switch; the bar label reads e.g. "212 of 300 sessions".
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(4): legends at a visible mark, with a testimonial and the honours board`.

### Task 7: Rivalries with memory

**Files:**
- Create: `src/football/story4/memory.ts`
- Modify: `store/hooks.ts` (Tonight gains `rivalNote?: string` for a rival opponent), `screens/football/Tonight.tsx`
  (shows it beside `tieNote`), `store/story4.ts` (the match chat event gets `callback`),
  `screens/football/story/Rivalry.tsx` (the series record and the biggest night)
- Test: `tests/football/part4-memory.test.ts`

**Interfaces:**
- `rivalMemory(matches: StoredMatch[], clubId: string): { last: Meeting4[]; record: { w: number; d: number; l: number }; biggest?: Meeting4 }`
  with `Meeting4 = { id; date; score: [number, number] /* Brabo first */; result; scorers: { name: string; minute: number; ours: boolean }[]; lateWinner?: { name: string; minute: number } }`
  — only watched matches, newest first, at most 5; the biggest night is the widest win (a final counts first).
- `callbackLine(mem): string | undefined` — "Last time: 2–3, Isak in the 90th." (the late winner, else the last scorer).
- [ ] **Step 1: Failing tests:** an unwatched meeting is never in memory; 7 meetings keep the last 5 and the full
  record; a late winner is named; the Tonight note appears only for a rival or the legend rival; the post-match chat
  line for a rival carries the callback of the meeting before.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(4): rivals remember the last five meetings`.

### Task 8: Eras

**Files:**
- Create: `src/football/story4/eras.ts`
- Modify: `store/story4.ts` (each Monday: snapshot unit means into `part4.unitWeeks`, at most 104; detect; new eras
  get a story, news and a chat event)
- Test: `tests/football/part4-eras.test.ts`

**Interfaces:**
- `habitEras(weeks: { week: DayKey; active: Set<string> /* habits logged ≥ 2 days that week */; means?: Partial<Record<Unit, number>> }[], names: (id: string) => string): Era[]`
  — a boundary is a week where a habit starts (4+ weeks inactive then 4+ active) or drops (the reverse), or a unit's
  mean moved 8+ against 4 weeks before; an era is the stretch between two boundaries of at least 4 weeks, named
  after the habit that started it ("The Squats era") or the unit that moved ("The Fuel era"); only eras whose end
  boundary has happened.
- `clubEras(seasons: FbSeason[], matches: StoredMatch[]): Era[]` — unbeaten spells of 10+ matches ended by a defeat
  ("The 12-match unbeaten run"), promotions in consecutive seasons ("The rise: Div 6 to Div 4"), a title season
  ("The Div 4 title era"), a cup won ("The Big Cup run").
- [ ] **Step 1: Failing tests:** a habit started for 6 weeks then dropped makes one era named after it; a month of
  synthetic data with steady habits gives at most one era; an era still running is not named; an unbeaten 12 ended by
  a loss is a club era; a title season is one.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(4): habit eras and club eras`.

### Task 9: Old Selves founded on the 1st

**Files:**
- Create: `src/football/story4/founding.ts`
- Modify: `store/story4.ts`
- Test: `tests/football/part4-founding.test.ts`

**Interfaces:**
- `foundingOn(date: DayKey, months: MonthData[], founded: string[]): OldSelf | undefined` — on the 1st, the month
  just ended as `oldSelfFrom2` makes it (7+ real nights), once (`part4.founded`).
- The night writes news "AFC November 2026 are founded: a month of your nights, rated 64. They join a division at the
  season's turn.", an `'old-self'` story and a captain's chat line. Joining is unchanged (`refreshOldSelves2`), no
  rival.
- [ ] **Step 1: Failing tests:** founded on the 1st only, once; a thin month (6 nights) isn't founded; nothing touches
  `save.rivals`; the captain speaks the line.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(4): each month founded as an Old Self on the 1st`.

### Task 10: The screens — the chat, the parcel tile, the history book

**Files:**
- Create: `src/screens/football/story/Chat.tsx`, `src/screens/football/story/History.tsx`
- Modify: `src/App.tsx` and `src/screens/football/Football.tsx` (`/football/story/chat`, `/football/story/history`),
  `screens/football/story/StoryLead.tsx` (two doors), `src/football/parcel.ts` (`'chat'` tile "From the dressing
  room", after `squad`), `store/around.ts` (`Parcel.chat`: the latest 2 visible lines of yesterday's fold),
  `screens/football/Parcel.tsx` (`ChatTile`), the styles file the Story screens use
- Test: `tests/football/part4-screens.test.tsx`

**Interfaces:**
- Chat page: days newest first, each line "speaker (role or club)  text", threads grouped, spoiling lines hidden;
  an empty state "Quiet in the dressing room." History page: Honours board (legends, newest first, with the date and
  the mark), and Eras: habit eras first, then club eras, each with dates and best players.
- [ ] **Step 1: Failing tests:** routes-wired passes with both new routes; the chat page renders visible lines and
  hides a spoiling one; the parcel shows the chat tile with 2 lines when the night wrote some and none on a quiet day;
  the history page lists habit eras before club eras and a legend on the honours board; the player page shows the
  mark bar.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement within the current Football style. **Step 4:** Run → PASS;
  `npx vitest run tests/football` → green.
- [ ] **Step 5:** Commit `feat(4): the dressing-room page, its parcel tile and the history book`.
