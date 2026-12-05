# Football revamp part 2a: the squad

Date: 5 Dec 2026. Part of the revamp (overview: `2026-12-05-football-revamp-overview.md`). Decisions in full:
`Football shared/decisions/DECISIONS.md` (rounds 3–12). Part 2b, club running, is designed and built in parallel on
its own branch; 2a merges first.

## Intent

The owner has "far too many squad members to care about": 51 in the squad, 33 of them exercises, while every
other habit has 3 to 5. Swapping players also "barely does anything": two 80s for one 90+ left the chances the same.
Part 2a makes the squad small enough to know by name, makes each pick count a little, tells the owner when players
come and go, and replaces the Desk's daily dice for scouting, the academy and sponsor talks with things that run on
their own.

## Goals

1. A squad of 24: 4 places per habit, with the rest of a habit's players in its reserve.
2. Exercises not done for 4 weeks leave the club as former players, with news the owner actually sees.
3. Every starter's rating moves the odds a little, and Tonight's figure moves when the owner swaps one in.
4. Three scouts with standing assignments do the scouting by themselves; reports come in the parcel.
5. The academy grows on its own each night; a youngster tied to a habit still earns promotion with real sessions.
6. Sponsor talks run in three rounds of accept, push or walk away, with no dice.
7. Packs stop; what they paid becomes research and money.

## Non-goals (and where they go)

- Loans in, real prospects and loan mentoring: part 3, which brings the world's real people (owner, 7 b). The
  running pack loan finishes under today's rules.
- Loans out of reserves and youngsters: part 3 (they need clubs with people to play for).
- The Desk screen and its other jobs, money and buildings, staff, the album, bounties and the tree: part 2b.
- The dressing-room chat and mentors' comments: part 4.

## Anti-goals

- A player deleted, or a player's history (card, trail, form, limit breaks, goals) lost.
- A team-sheet pick, captain or set-piece taker left pointing at a player who is no longer in the squad.
- A player leaving or arriving without the owner being told (the 23 exercises that left unannounced).
- A new daily chore.
- Tonight's figure differing from the odds the match uses.

## Today, in the code

- Departures: a player whose data source goes inactive is `left` and `signFreeAgents` places him at a world club
  (`rotation/freeAgents.ts`); that is how 23 exercises left before, unannounced.

- Membership: every data source signs a player (`players/catalogue.ts:20` `playersOn`); status is `squad`, `academy`
  or `left` (`store/players.ts:57`); the squad is every `fbPlayers` row with status `squad`. On the 5 Dec backup:
  Power 33 (22 done in the last 4 weeks), Fuel 5, Pace 4, Rest 3, Shape 3, Routine 3 (+3 in the academy).
- The eleven: the formation gives each habit 1 or 2 starters (`players/eleven.ts` `FORMATIONS`); the team sheet's
  picks override the highest ratings.
- Squad strength: `squadValues` takes each habit's **best** starter's rating only; it is blended 30% with the day
  (`blend`, `TODAY_SHARE` 0.7). So only the top player in a habit matters.
- Goals and saves are credited after the match by `creditsFor` (`players/credit.ts:22`), weighted by rating, so 9 a
  ("weighted by rating, the commentary names him") already holds for scorers.
- Scouting is a Desk job (`desk/jobs/scout.ts`): a die fills a fog clock on a club, a division or abroad, reveals
  facts and rarely raises a loan lead; reports reach the parcel (`store/fog.ts` `morningReports`).
- The academy grows on kept bedtime (`players/youth.ts` `youthDay`); the Desk's academy job adds growth with a die;
  promotion needs 12 linked sessions and 12 growth. Trials come on Sundays by sleep style (`globe/trials.ts`).
- Sponsor talks are a Desk job, one die per round (`desk/jobs/negotiate.ts`, terms in `market/market.ts`).
- Packs come from 8 sources (`content/packs.ts:27`) and open into album cards, boosts, research or loans
  (`tree/packs.ts`).

## The design

### 1. The 24 (owner: K a, 3 a, AE b)

- Each habit has **4 places**. The 4 are the habit's highest match ratings among its players, re-sorted at each 4 am.
  The rest of that habit's players are its **reserve** (a new status `reserve`). A team-sheet pick may only name one
  of the 4.
- The formation's starters (1 or 2 per habit) come from the 4; the others are the bench.
- **A habit with fewer than 4 players** fills the empty place with its best youngster in the academy (owner 3 a). A
  youngster in a place still grows and still needs his 12 sessions to be promoted; he plays at his current rating. If
  the academy has none for that habit, the place stays empty and the screen says why ("Rest has 3 players; a trialist
  tied to sleep would take the fourth place").
- Reserves keep everything. A reserve whose rating passes the 4th player's swaps in at the next 4 am, with a news
  line. Fuel's 5th player is a reserve too.
- *Claude's call:* the Squad screen shows the 4 per habit and one collapsed "Reserve (N)" row per habit.

### 2. Former players (owner: 4 a; round 3: never told)

- An exercise not done for **28 days** leaves the club: status `left`, `leftOn` set, `leftReason: 'unused'`. He keeps
  his card and history and appears under "Former players" on the Squad screen. Part 3 follows his career.
- Doing the exercise again brings him back as a reserve, with a news line ("Back from the wilderness: <name>").
- **The owner is told:** each departure or return is a news row and an item in the next morning parcel ("2 players
  left the club"), listing names. Several at once are one item.
- First run: on the 5 Dec backup, 11 of 33 Power players leave at once. They arrive as one parcel item with all names.
- *Claude's call:* only exercises leave this way. The other habits' players are their real data sources and stay.

### 3. Every pick counts (owner: L b, "even if not much")

- `squadValues` uses the **plain mean of the habit's starters' ratings** instead of the best one, so swapping any
  starter moves the habit's value. The blend share stays 30%.
- Effect size, *Claude's call:* the rounding in `blend` is removed, so small differences survive (the engine already
  works in fractions: `sizeChance` returns `pctF`, fog values are in quarters). The plan measures the effect of a
  10-point swap in a two-starter habit on Tonight's figure and states it. The target is 1 to 2 percentage points. If
  it falls below 1, the squad share for that habit's starters rises until it reaches 1, and the plan says so.
- Tonight's figure, the team-sheet preview and the match all use the same function, so the shown odds stay honest.
- Scorers and savers keep the existing rating-weighted credit (9 a).

### 4. Scouts as staff (owner: T b, 5 b)

- **Three scouts**, fixed. Each has a name, a standing **assignment** (a club, a division or abroad) and a progress
  clock. Assignments are set on a Scouts screen and stay until changed.
- Every 4 am each scout fills his clock by 1 segment, or by **2 after a strong habit day**: yesterday's score of 5 or
  6, using the existing `dieFromScore`. A full clock reveals facts as the Desk's scout job does today. A finished
  club starts again on the next fact; a finished division moves to its next club.
- Reports arrive in the morning parcel as today, grouped as one item per morning.
- No loan leads in 2a (7 b). The lead roll is removed; leads return in part 3, from the world's real players.

### 5. The academy grows on its own (owner: Y; AA a)

- The Desk's academy job goes. In its place every youngster grows each night by the average of what a die gave:
  about 1 a night, doubled after a kept bedtime as today. Promotion still needs 12 linked sessions and 12 growth.
- Trials stay as they are (Sunday, by sleep style).

### 6. Sponsor talks in rounds (owner: U b)

- When an offer is open, the talk is three rounds. Each round the owner picks **accept**, **push** (more money,
  longer, or a bonus, as today's `SPONSOR_PUSHES`) or **walk away**.
- A push's odds come from the club's opinion of Brabo (league place and form) plus a stronger hand after a good habit
  week (5 or more of the last 7 days scoring 4+). They are shown as a percentage before the owner taps.
- Rounds wait for the owner; an offer left 7 days lapses with a news line.
- Open talks from the Desk carry into the new rounds at their current round (8 a).

### 7. Packs stop (owner: X a)

- No new packs. Each of the 8 sources pays its research and money instead. *Claude's call on amounts:* each source's
  expected research as today, plus money equal to the expected value of its loan and boost slots at today's fee
  levels.
- Unopened packs in the save open once, at the switch, as today; the album keeps what it has. Part 2b makes the
  album fill itself from the world.
- The Packs door goes from the Club page.

### 8. The switch (owner: 2 b, 8 a)

- 2a switches on at the first 4 am after release, mid-season 2 if need be. One migration sets statuses (4 places,
  reserves, former players), moves the scout and academy work off the Desk, seeds three scouts (assignments taken
  from the most recent Desk scout targets, else the next league opponent's division), and opens unopened packs.
- Team-sheet picks, captains and the set-piece taker that name a player no longer in the 4 are dropped; the default
  (highest rating) fills in, with a news line.
- Stored matches never change.

## Approaches considered

- **A. Statuses on the existing players (chosen).** The squad stays one `fbPlayers` table; `reserve` and a `leftOn` /
  `leftReason` pair are added. Every screen that lists the squad filters by status. Least migration, no history
  moved.
- B. A separate squad list of 24 ids in the save. Clean to read, but every place that reads status today would need
  two sources kept in step.
- C. Hiding reserves only in the UI. Cheapest, but the engine and rotation would still see 33 Power players.

## Risks and guards (from `2026-12-05-revamp-risks.md`)

- Risk 3, cutting the squad: nobody is deleted; every id reference (sheet picks, captains, set piece, chemistry's
  unit lists, youth links) is checked after the migration; a test restores the 5 Dec backup and asserts none
  dangles.
- Risk 4, the Desk mid-flight: the switch happens at a 4 am; open sponsor talks keep their round; the pack loan
  finishes under the old rules.
- Risk 11, honest odds: the existing "chance matches the engine" tests extended to the new `squadValues`.
- Risk 29, silent changes: a test that every departure, return and swap reaches the parcel.

## Builder check: Claude's calls (5 Dec)

A reviewer read this as the builder would. All ten questions were settled here; none needed the owner.

1. **Talk rounds.** A push is a seeded draw, and the percentage shown is its probability, the same honest-dice rule
   as matches. The existing `pushOdds` stays and gains +10 points after a good habit week.
   - A failed push uses up the round, and the sponsor holds his last terms.
   - In round 3 the owner can only accept or walk away.
   - Walking away ends the talk, and that sponsor doesn't return this season.
   - The existing `playRound`/`talkState` are rewired to taps instead of dice, not rewritten.
2. **The pick effect.** A plain mean of the starters (section 3, corrected).
3. **Fractions.** The engine takes fractional values; a test pins that a quarter-point difference changes
   `chanceOf`.
4. **Former players use the existing departure path.** Today a player leaves when his data source goes inactive, and
   `signFreeAgents` (`rotation/freeAgents.ts`) then places him at a world club. That is how the 23 exercises left
   before.
   - "Active" for an exercise becomes: in the plan **and** done within 28 days.
   - Leavers go through the same free-agent signing; in part 3 they show up in those clubs' sides.
   - Doing the exercise again brings him back. It is free if no club signed him; otherwise the existing buy-back
     applies.
   - Earlier leavers keep their reason. The new part is the 28-day rule and the news.
5. **Shared files with 2b.**
   - 2a deletes the Desk's `scout`, `academy` and `negotiate` job definitions, the lead roll in `study`, and the
     Packs door.
   - 2b deletes the Desk screen, its dice, and the other jobs.
   - 2a takes the next save schema version; 2b rebases after 2a merges and takes the one after.
   - 2a adds parcel items; 2b removes the "Today's dice" item.
6. **A youngster in a place.**
   - He joins `membersOf` as a member of kind `youth`, at his current overall: the promoted-start overall for his
     potential plus his growth so far.
   - He can start, score and save. He can't be captain or take set pieces.
   - He keeps the place when promoted. If a squad player overtakes him, he goes back to the academy only.
7. **Reserves don't play.**
   - Sick days, injuries and cover use only the 4 places; the 24 is a hard cap.
   - An empty place takes the existing "plays short" path.
   - Tonight counts only the 4.
8. **"Not done for 28 days."**
   - Counted in local days, from the last done set of any of the exercise's `refs`.
   - An exercise first done within the last 28 days is safe.
   - Sick days don't pause the count.
9. **Scouts.**
   - A segment is today's clock size: a club takes 2, a division or abroad 4.
   - A finished abroad assignment moves to the next unknown abroad club.
   - An assignment follows its club through promotion and relegation.
   - Two scouts may share a target, with a note on screen.
   - The academy assignment is dropped from 2a. Potential is already shown on youngsters, and revealing real
     prospects' potential belongs to part 3.
10. **Tests use a synthetic fixture.** It is shaped like the 5 Dec backup, with 33 Power players, 22 of them active.
    The real backup stays out of the repo (privacy) and is checked by hand in the browser at the end.

## Left to the builder

File layout, the Scouts screen's exact look (following the existing Club screens), and copy beyond the lines quoted
above.
