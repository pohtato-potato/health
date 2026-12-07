# Storymaster (app side) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The app imports a story pack written by the weekly Storymaster session, applies its moves to the Football world on their days, can undo the last chapter for 7 days, flags big moments, and shows a chronicle.

**Architecture:** A new folder `src/football/master/` owns the pack (types and checks), the master state inside `FbSave.master`, import/undo, the nightly application of queued moves, and big-moment detection. The night loop (`foldNight` in `store/play.ts`) calls into it; `otherResult` asks it for a forced score. A new Story kind `master` carries the storymaster's own words to the front page. UI: import and undo in the Football Story tab's Settings view, a big-moment card on Football home, a Chronicle story view.

**Tech Stack:** React 19 + TypeScript, Dexie (IndexedDB), Vitest with fake-indexeddb.

**Spec:** `docs/superpowers/specs/2026-12-06-storymaster-design.md`; pack format `docs/superpowers/specs/2026-12-06-storymaster-pack-format.md` (copy of `Storymaster/pack-format.md`).

## Global Constraints
- A pack can only write football state: `FbSave.master` and rows in fb* tables. Never a health table.
- No move may name a Brabo match or change Brabo's squad; only `rival`, `news`, `storyline` may name `brabo` (the club id is `OWN`).
- `score` applies only to a match not yet played; a move whose day is already played is skipped and logged, never applied late.
- A pack with any format error is refused whole, with every reason listed.
- Undo restores the football tables and save from the pre-import snapshot, **except `fbMatches`** (Brabo's played matches stay), and is offered for 7 days after import. `fbSnapshots` is never in a backup.
- Queued moves, `notebook` and `wishlist` never render anywhere.
- UI text 14px and up; follow the Story tab's existing styles.
- Tests use round made-up data; no real backup in the repo.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus
1. A pack imported twice (same chapter number): refuse the second with "Chapter N is already in", rather than doubling every move. (Task 2 test.)
2. A forced `score` for a match the fixture list never has (wrong home/away order or comp): it is skipped and logged when its day passes, not left in the queue for ever. (Task 3 test.)
3. Undo after several days have been played since import: the days replay without the pack, Brabo's fbMatches are untouched, and the queue is gone. (Task 2 test.)
4. A backup exported after an import, then restored: `save.master` (chapter, notebook, log, chronicle) comes back; `fbSnapshots` is not in the file. (Task 2 test.)
5. A `transfer`/`sack` naming a person or manager who has since moved or retired: skipped and logged with the reason. (Task 3 test.)

---

### Task 1: The pack and its checks

**Files:**
- Create: `src/football/master/pack.ts`
- Test: `tests/football/master-pack.test.ts`

**Interfaces:**
- Produces:
  - `type MoveType = 'score'|'injury'|'sack'|'hire'|'transfer'|'loan'|'form'|'rival'|'storyline'|'news'|'chat'`
  - `type Move` — a discriminated union on `type` with exactly the fields in the pack-format table.
  - `interface PackEvent { id: string; on: DayKey; move: Move }`
  - `interface StoryPack { app:'health'; kind:'storypack'; version:1; chapter:number; writtenAt:DayKey; basedOn?:string; notebook?:string; chronicle:{title:string; opening:string; pages?:{on:DayKey; title:string; text:string}[]}; front?:{on:DayKey; headline:string; text:string; clubs?:string[]}; lore?:{id:string; clubs?:string[]; people?:string[]; text:string}[]; events?:PackEvent[]; wishlist?:{want:string; why?:string}[] }`
  - `function checkPack(raw: unknown, clubIds: ReadonlySet<string>): { ok: true; pack: StoryPack } | { ok: false; errors: string[] }`

- [ ] **Step 1: Write the failing tests** — port every rule in `Storymaster/check_pack.py` (it is the reference; error wording may differ). Tests: `accepts a minimal valid pack` (chapter 1, chronicle title+opening, one `score` sev–rafc [0,3], one `rival` brabo–rafc); `refuses a wrong header`; `refuses chapter 0`; `refuses a bad date`; `refuses an unknown move and says to use the wishlist`; `refuses a missing field and an extra field`; `refuses a non-club id`; `refuses score/injury/form/sack/hire/transfer/loan naming brabo`; `allows rival/news/storyline naming brabo`; `refuses score outside 0–15, form outside -10..10, injury days outside 1–200`; `refuses duplicate event ids`; `lists every error, not just the first` (a pack with 3 faults gives 3 errors).
- [ ] **Step 2: Run** `npx vitest run tests/football/master-pack.test.ts` — FAIL (module missing).
- [ ] **Step 3: Implement `checkPack`** in `src/football/master/pack.ts`. `clubIds` comes from the caller (the world's club ids plus `OWN`).
- [ ] **Step 4: Run** the test — PASS. `npm run typecheck` clean.
- [ ] **Step 5: Commit** `feat(master): story pack format and checks`.

### Task 2: Master state, import, undo, backups

**Files:**
- Create: `src/football/master/state.ts`, `src/football/master/importPack.ts`
- Modify: `src/football/store/tables.ts` (add `master?: MasterState` to `FbSave`), `src/db/db.ts` (version 21: `fbSnapshots: 'id'`; NOT added to `TABLES`)
- Test: `tests/football/master-import.test.ts`

**Interfaces:**
- Consumes: `checkPack`, `StoryPack`, `PackEvent` (Task 1).
- Produces:
  - `interface MasterState { chapter: number; notebook: string; lore: {id:string; clubs:string[]; people:string[]; text:string}[]; queue: PackEvent[]; wishlist: {want:string; why?:string; chapter:number}[]; log: {chapter:number; eventId:string; on:DayKey; ok:boolean; why?:string}[]; chapters: {chapter:number; importedOn:DayKey; title:string; opening:string; pages:{on:DayKey; title:string; text:string}[]}[]; front: {on:DayKey; headline:string; text:string; clubs:string[]}[]; forms: {club:string; delta:number; until:DayKey}[]; rivalries:{a:string; b:string; why:string; since:DayKey}[]; storylines:{id:string; title:string; text:string; clubs:string[]; people:string[]; open:boolean; since:DayKey; last:DayKey}[]; bigMoment?: BigMoment; lastImport?: {chapter:number; on:DayKey; snapshotId:string} }`
  - `interface BigMoment { kind: 'title'|'promotion'|'relegation'|'sacking'|'run'|'slump'|'final'; date: DayKey; text: string }` (defined here, filled in Task 5)
  - `function emptyMaster(): MasterState`
  - `async function importPack(raw: unknown, today: DayKey): Promise<{ ok: true; chapter: number } | { ok: false; errors: string[] }>` — checks; refuses a chapter ≤ `master.chapter` ("Chapter N is already in"); writes a snapshot row `{id, takenOn, chapter, tables: {<fb table>: rows}}` of every fb* table in `TABLES` plus fbSave; then in one transaction merges the pack into `save.master` (queue appends events, lore upserts by id, wishlist appends with chapter, chapters appends, front appends, notebook replaced) and sets `lastImport`. Keeps only the newest snapshot (deletes older rows).
  - `async function undoLastChapter(today: DayKey): Promise<{ ok: true } | { ok: false; why: string }>` — only when `lastImport` exists and `today ≤ lastImport.on + 7 days`; restores every snapshotted fb table except `fbMatches`; deletes the snapshot. The next `playDue` replays the days.
  - `function canUndo(save: FbSave, today: DayKey): boolean`
- [ ] **Step 1: Failing tests** (fake-indexeddb, a seeded save from the existing football fixtures, e.g. `tests/football/fixture3a.ts`): `imports chapter 1 and queues its events`; `refuses a pack with errors and changes nothing`; `refuses the same chapter twice`; `undo restores the world but keeps fbMatches` (import, add an fbMatches row and change fbSave.budget, undo → budget back, the match row still there, `master.chapter` back to 0); `undo is refused after 7 days`; `a backup carries save.master and leaves out fbSnapshots` (exportData → JSON has `tables.fbSave[0].master.chapter === 1` and no `fbSnapshots` key; restoreData of it brings master back).
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** the files above; Dexie version 21 adds only `fbSnapshots: 'id'`.
- [ ] **Step 4: Run** the test file and the existing backup tests (`npx vitest run tests/football/master-import.test.ts tests/backup*`) — PASS; typecheck clean.
- [ ] **Step 5: Commit** `feat(master): import a story pack, snapshot and undo`.

### Task 3: Moves applied at night, and the forced score

**Files:**
- Create: `src/football/master/apply.ts`
- Modify: `src/football/store/play.ts` (`foldNight` calls `applyMasterDay(w, date)` first; `otherResult` uses `forcedScore`; `rating` adds `formDelta`), `src/football/world/types.ts` (StoryFacts gains `{ kind: 'master'; headline: string; text: string; lead?: boolean }`), `src/football/world/storyteller.ts` (`lineFor` returns `headline` for kind `master`, `text` kept for the round-up/press)
- Test: `tests/football/master-apply.test.ts`

**Interfaces:**
- Consumes: `MasterState`, `PackEvent` (Task 2); `World`, `pushStory`, `story` (`world/stories.ts`), `ChatLine`.
- Produces:
  - `function applyMasterDay(w: World, date: DayKey): void` — for every queued event with `on === date` (and any with `on < date`, which are logged `ok:false, why:'day already played'`): applies it, logs it, removes it from the queue. Re-checks the Brabo rule at apply time.
    - `score`: stays queued until its match is played; on its day `forcedScore` consumes it. At the end of `foldNight`, any `score` event for `date` still queued is logged `why:'no such match that day'` and removed.
    - `injury`: the person (by exact name, at `club`) gets `banned = days` (matches missed) and a `master` story "<name> out for <days> days: <what>".
    - `sack`: the club's manager becomes `kind:'free'`, `clubId:null`, `sackedSeason` set; push a `sacking` story with `reason: why`.
    - `hire`: an existing person named `person` (or a new invented manager when nobody has that name) becomes that club's manager; push a `hiring` story.
    - `transfer`: person at `from` moves to `to` (`clubs` history closed/opened), push a `transfer` story with `fee`.
    - `loan`: like transfer, plus a queued return event on `until` (a `transfer` back, logged as the loan's end).
    - `form`: push `{club, delta, until: on + days}` to `master.forms`.
    - `rival`: push to `master.rivalries` and a `master` story.
    - `storyline`: open/advance/close in `master.storylines`; `open`/`close` also push a `master` story.
    - `news`: a `master` story (`where: front` sets `lead: true`); `press`/`club` also write an `fbNews` row of that kind with `text = headline + '. ' + text`.
    - `chat`: a `ChatLine` `{speaker:{role:'habit', name: speaker}, text, lineId:'master', thread:'master', spoils:null}`.
    - A failed lookup (person not at that club, no manager to sack) logs `ok:false` with the reason.
  - `function forcedScore(w: World, date: DayKey, comp: Comp, home: string, away: string): [number, number] | undefined` — consumes a matching queued `score` (comp `league` matches `'league'`; `cup` matches any cup comp; `friendly` matches `'friendly'`).
  - `function formDelta(w: World, club: string, date: DayKey): number` — sum of live `master.forms` for the club.
  - In `otherResult`: in both branches, `const forced = forcedScore(...)`; when set, use it in place of `simResult(...)` (on the 3a branch before `worldMatch()`, so scorers match the score).
- [ ] **Step 1: Failing tests** with a 3a fixture world: `a forced score replaces the simulated one and the stored WorldMatch has that many scorers`; `a score for a match that does not exist is logged and dropped at the end of its day`; `a move dated before today is logged as day already played`; `injury, sack, hire, transfer, loan each change the person and push a story`; `a transfer of someone no longer at from is logged with the reason`; `form raises the club's rating until it runs out`; `news on front makes a lead master story`; `chat adds a dressing-room line`; `nothing here can touch brabo even if the queue was edited by hand`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the new tests plus the whole suite (`npm test`) — PASS; typecheck clean. The existing determinism tests must still pass with an empty master.
- [ ] **Step 5: Commit** `feat(master): apply the storymaster's moves at night`.

### Task 4: The front page lead and lore

**Files:**
- Modify: `src/football/world/desk.ts` (`buildFront`: a `master` story with `lead` on `date` is the headline, ahead of the ranking), `src/football/master/apply.ts` (pack `front` entries become a lead `master` story on their `on` date)
- Test: `tests/football/master-front.test.ts`

**Interfaces:**
- Consumes: Story kind `master` (Task 3), `MasterState.front` (Task 2).
- Produces: no new exports.
- [ ] **Step 1: Failing tests**: `the pack's front entry leads the front page on its day`; `without a master lead the front page is built as before` (same output as today for a fixture day).
- [ ] **Step 2–4:** Run (FAIL), implement, run (PASS) + typecheck.
- [ ] **Step 5: Commit** `feat(master): the week's headline leads the front page`.

### Task 5: Big moments

**Files:**
- Create: `src/football/master/moments.ts`
- Modify: `src/football/store/play.ts` (`foldNight`, after `playDay`: `const m = bigMomentOn(w, date); if (m) w.save.master = { ...(w.save.master ?? emptyMaster()), bigMoment: m }`), Football home screen (find the component that renders Football's landing page under `src/screens/football/`) for the card
- Test: `tests/football/master-moments.test.ts`

**Interfaces:**
- Consumes: `BigMoment`, `emptyMaster` (Task 2).
- Produces: `function bigMomentOn(w: World, date: DayKey): BigMoment | undefined`, checked in this order, first wins:
  - `title` / `promotion` / `relegation`: Brabo's season closed this night (the season id changed or `closeSeason` ran on `date`) and Brabo finished 1st / went up / went down.
  - `final`: Brabo played a match tonight whose round is a final.
  - `run`: Brabo's last 10 league matches have no loss (and the 11th back was a loss or there is none, so it fires once).
  - `slump`: Brabo's last 5 matches are all losses (fires once, same rule).
  - `sacking`: a `sacking` story dated `date` for a club in tiers 1–5.
  - Text, e.g. "Brabo are champions", "A sacking at Arsenal".
- The card: "Big moment: <text>. Send this to the storymaster." Two buttons: **Send the backup** (builds the quick backup with `exportData()`, then `navigator.share({ files: [file] })` when `navigator.canShare` allows files, else downloads it via `saveBackup`) and **Not now**; either clears `bigMoment`.
- [ ] **Step 1: Failing tests**: one per kind with a made-up fixture; `fires once for a 10-match run`; `the card shows and clears` (component test).
- [ ] **Step 2–4:** Run (FAIL), implement, run (PASS) + typecheck.
- [ ] **Step 5: Commit** `feat(master): big moments ask for the storymaster`.

### Task 6: Import, undo and the chronicle on screen

**Files:**
- Create: `src/screens/football/story/Chronicle.tsx`, `src/screens/football/story/StoryPackImport.tsx`
- Modify: `src/screens/football/story/StoryHome.tsx` (`STORY_VIEWS` gains `{ id: 'chronicle', label: 'Chronicle' }` after `home`), `src/screens/football/story/Settings.tsx` (renders `StoryPackImport`), `src/App.tsx` if the route table needs `/football/story/chronicle`
- Test: `tests/football/master-screens.test.tsx`

**Interfaces:**
- Consumes: `importPack`, `undoLastChapter`, `canUndo` (Task 2), `MasterState.chapters` (Task 2).
- Produces: `Chronicle` and `StoryPackImport` components.
- Import: a file input ("Import a story pack"); on success "Chapter N is in. It plays out from tonight."; on refusal "This pack was refused:" and every error as a list. Under it, while `canUndo`: "Undo chapter N" with a confirm step ("This puts the world back to before chapter N. Days since then replay without it.").
- Chronicle: chapters newest first; each the title (title face) and opening; pages whose `on ≤ today` under their chapter, dated. Empty state: "The storymaster has not written a chapter yet." Never shows the queue, notebook or wishlist.
- [ ] **Step 1: Failing tests**: `import shows the chapter on success`; `import lists every error on refusal`; `undo appears only within 7 days`; `chronicle lists chapters newest first and hides future pages`; `chronicle never renders notebook or wishlist text`.
- [ ] **Step 2–4:** Run (FAIL), implement, run (PASS); `npm test` and `npm run build` clean.
- [ ] **Step 5: Commit** `feat(master): import, undo and the chronicle`.
