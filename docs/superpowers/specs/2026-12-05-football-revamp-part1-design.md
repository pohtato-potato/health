# Football revamp, part 1: fixes, and how matches reach you

Date: 5 Dec 2026. Overview: `2026-12-05-football-revamp-overview.md`. Decisions: `Football shared/decisions/DECISIONS.md`.
Code base: `health-redesign`, `main` at 7634fcd. Test data: `Download dump/health-backup-2026-12-05.json` (never
committed).

## Why

The owner loves watching matches but has watched 2 of 27 live. Every match since 8 Nov was set up at 4 am, waited,
and was finished by the assistant at the next 4 am (`store/play.ts`, `braboMaybe` with `wait`; the paused match is
finished by the next night), because the owner usually opens the app after that. What they then saw was the old
broadcast replay. Power ignores records and weights, and about ten days of unread Hevy screenshots sank Power
silently. Draws never happen. The paper congratulated a loss. These are daily annoyances; part 1 fixes them before
the larger parts.

## Goals

1. Every Brabo match waits until the owner watches it, however many days pass.
2. Replays and the catch-up reel are gone; a past match opens its full-time page.
3. No result is shown anywhere before the owner has watched (or skipped) that match.
4. Power counts records and training volume, and a data gap never sinks it.
5. League matches can end in a draw at a believable rate.
6. Known bugs fixed: the Settings → Football link, wrong-result press lines, the loan market count, the lost deal,
   and the `watched` flag.

## Non-goals

Squad size, the Desk, loans redesign, the living world, the World section, habit stories (parts 2 to 4). The
market bugs are fixed here only because the market stays live until part 2 replaces it.

## Anti-goals

- A spoiler on any surface.
- Any change to a match already played and stored.
- A late-logged session changing a match already set up (owner, 2 Dec: no replays or make-ups).
- A Power value lower because data didn't arrive than it would have been with no session at all.

## Constraints

- Offline PWA on a Samsung Galaxy S23; all work on the phone, no server. The night's work runs when the app opens.
- Honest dice: a match's result comes from fixed seeds, and Tonight's percentage is worked out from the same engine
  input. Any engine change keeps those equal.
- Old backups (20 Oct, 2 Dec, 5 Dec) must restore and play on.
- No OS notifications (standing call). No reduced-motion variants (standing call).
- The live match screen from the redesign (part 6 of the art build) is the only match screen; its crash test stays.
- The test suite (4,338) passes; rule changes update their tests in the same commit. Tests use round numbers, never
  the owner's real data.

## Approaches considered (for the whole revamp)

- **a) Four parts in order, each with its own design, branch and pull request.** Chosen (owner accepted Claude's
  recommendation). Fixes land first; each later part builds on something tried on the phone.
- b) The living world first with these fixes folded in: the big change sooner, but weeks more of the broken match
  flow.
- c) One branch for everything: one review, but a very large change and nothing on the phone until the end.

Within part 1, waiting matches are built by extending today's single paused match (`save.paused`) into an ordered
list of waiting matches (Claude's call). The alternative, deciding the whole match at 4 am and replaying it, was
dropped: the owner's calls during the match (the call, half-time) would no longer change anything.

## Design

### 1. Matches wait until watched (owner: A a)

- At 4 am each Brabo match of the day (league, cups, continental, play-offs, friendlies) is set up from the state at
  4 am and added to a **waiting list** in date and kick-off order. Its inputs are frozen then: later logs never
  change it.
- A waiting match is never finished by the assistant because time passed. It stays until the owner watches it on
  the live screen or skips it.
- Tonight leads with the oldest waiting match. With more than one, it shows how many are waiting and a
  **"Skip to the latest"** button: every earlier one is finished with the assistant's calls and opens as its
  full-time page; the latest stays to be watched.
- Everything a result moves (table, points, morale, rivals, player growth, money, lesson points, press, news,
  moments, achievements) is applied when the match finishes, in date order, never earlier.
- **Dependent fixtures** (Claude's call): a 4 am that needs a waiting Brabo result to go on finishes that match with
  the assistant first, marks it "finished by the assistant", and tells the owner on Tonight; it opens as its
  full-time page. Needing it means: Brabo's next tie in a cup or a second leg, advancing a cup bracket Brabo is in,
  setting up a play-off, or ending the league or the season. Other divisions and other clubs' cup ties never wait
  for Brabo. This is the only case where the assistant finishes a match. Same-night double-headers both wait, in
  kick-off order.
- **What carries between waiting matches** (Claude's call): the habit inputs are frozen at 4 am for good. Football
  state that a result moves (morale, form, chemistry, rivals) is applied when the earlier match finishes, so the
  next waiting match is worked out again from it, and Tonight's percentage is recalculated before kick-off. The
  shown odds still equal the odds used.
- Other clubs' matches play every night as now. The table shows Brabo with a game pending until watched.
- How each match ended is stored: `watched` (live), `skipped`, or `assistant` (dependent fixture). This replaces
  today's `watched: true` on every auto match. Stored matches from before keep what they have; they read as
  `assistant`.

### 2. Replays and the catch-up reel go (owner: answer 9, decision 6a)

- The old broadcast player (`match/Replay.ts`, `CatchUp.tsx`, the replay branch of `/football/match`) is deleted.
- Every link to a past match (14 screens link to `/football/match`, including the parcel, Tonight, the club page,
  Story moments, the fog page, Today's cards) opens that match's full-time page. An unknown id keeps its message
  ("That match isn't in your history").

### 3. One rule hides results (anti-goal 1)

- One function decides whether a match's result is known to the owner: finished and (watched, skipped, or finished
  by the assistant).
- Every surface that shows a Brabo result or anything derived from it goes through it: Today (Last night, the
  football card, the match card), the morning parcel, Tonight, the table and form chips, League and club pages,
  player pages (goals, ratings), Story (moments, rivals, seasons), press and the back page, news, achievements and
  moments, You's football line, Wrapped.
- A test walks every Football and Today page with one match waiting and fails on any result, scoreline, scorer or
  derived line of that match.

### 4. Power (owner: B a; from the first day of season 2, about 16 Dec)

Today (`axes.ts` `powerFromTraining`): 18 for two sessions, or one once the week's target is met; 16 for one full
session; 11 for a short one; with no session, 13 if the target is still reachable or a session was 2 days ago or
less, else 4. The match then takes 70% of the day and 30% of the squad's Power players.

New:
- **Sessions done:** unchanged (18, 16, 11).
- **No session** (owner: b): 13 plus one for each session already done this week (13, 14, 15), and 16 once the
  week's target is met. The 4 is removed: an empty day never scores below 13. There is no training schedule.
- **Records:** a record set in a session (as Train already detects them) adds +1 to Power on the first match set up
  after the session was logged (Claude's call: a late log never reaches back to a match already set up).
- **Volume** (Claude's call on what it is): working sets across every session, gym and home, so bodyweight and home
  weeks count. When this week's sets so far pass the weekly average of the previous 4 weeks, +1 on each match day
  for the rest of the week. With fewer than 2 weeks of history there is no volume lift; with 2 or 3, the average of
  those.
- Records and volume add after the base; Power caps at 20.
- **Data gaps** (owner: b): on any day with no session logged while the week's target isn't met yet, opening the app
  after 10 pm shows a line on Today and Tonight: "Power has nothing logged today." With the 4 gone, a gap in data
  can't sink Power below the no-session value.
- Late sessions still fix Health's own counts but never a match already set up.
- Stored matches keep their values. Season 1's remaining matches play under today's rule.

### 5. Draws

- No league match in 22 has ended level, while Tonight shows about 25% for a draw. Two suspects in the code: the
  match that is set up and finished later goes through the assistant's calls (`pausedInput`), which may chase a
  winner when level; and a level score outside the listed competitions goes to penalties (`store/play.ts:813`),
  which doesn't exclude the league (confirmed by the builder check).
- Required: a level league match is a draw (1 point each); cups and play-offs keep penalties. Over a simulated season
  the share of draws in Brabo's league matches is within 5 points of the average draw share Tonight showed for them.
  The placing simulation is rerun and the division bands adjusted if the change moves them.
- **When** (Claude's call): it is a bug fix, so it applies from release, to season 1's remaining matches too. Band
  changes from the simulation wait for season 2, so the current table isn't reshuffled.

### 6. Bugs

- **Settings → Football** (`App.tsx:151`, `Settings.tsx:223`): opens the Football settings page
  (`/football/story?view=settings`), and a test checks every Football route in App's table exists in Football's.
- **Wrong-result press and news:** every press question and news line declares which results it fits (win, draw,
  loss, penalties won or lost). The rival group is split into lines for each. A test runs every template against
  every result kind and fails on any mismatch.
- **Loan market count:** the Deals door counts leads with the same rule the market uses (after the redraw, from the
  morning after).
- **Lost deal:** a deal that falls through at 4 am frees the target: it can be talked to again after the usual wait.
- **`watched`:** as in section 1.

## Left to the builder

- Data shapes for the waiting list and migration from `save.paused`; the schema version bump.
- Where the "known result" function lives and how surfaces call it.
- How records and weekly volume are read from Train's data.
- The exact draw fix, once the cause is confirmed.
- Wording of the Tonight lines, in the app's existing voice.

## Done when

- On the 5 Dec backup with 3 days skipped, three matches wait in order; each plays live; no page shows any of their
  results before it is watched; "Skip to the latest" works.
- Every past-match link opens a full-time page; no code references the old player.
- Power tests cover every case above, including a data gap and a record.
- A simulated season shows draws at the required rate.
- The bug tests pass; the full suite, typecheck and build pass; checked in the browser at 360 px on the backup.
