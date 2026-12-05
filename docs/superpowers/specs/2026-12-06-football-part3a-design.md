# Football revamp part 3a: the world's people

Date: 6 Dec 2026. Owner's calls: `Football shared/decisions/DECISIONS.md` (rounds 5–11, 14–16). Overview:
`2026-12-05-football-revamp-overview.md`. Risks: `Football shared/decisions/2026-12-05-revamp-risks.md` (D, E).
Parts 3b (the World section and news) and 4 (stories from the habits) build on this part, in parallel, after it
merges (owner, A a).

## Intent

The owner wants Football to feel alive: open a club Brabo doesn't play and find that something has happened there
(round 14, 3). Today the world has no people. Its 128 clubs carry a name, ground, style, rating and lore
(`data/world.json`), and other matches are a Poisson score from the rating gap (`otherMatches.ts:11`). Part 3a gives
the world real people and lets it run on its own every night. 3b and 4 tell what happens; 3a makes it happen.

## Goals

1. Every club has a real manager and about 11 named real players (owner: N a, B b), seeded once from a snapshot of
   the real world and then going its own way (Q a).
2. Every match in the world is simulated with a score, scorers and cards (owner: 6). No injuries anywhere (8).
3. Players age a year every 2 seasons (O), grow or decline with age, and retire around real ages (11). Retirements
   are replaced by real youth from 15 (P c, round 8), then invented ones when those run out. Managers come only from
   a real pool.
4. Two transfer windows a season, with a mix of moves (9). Managers are sacked and replaced.
5. The opponent's real players make up its units, so a weakened club is weaker that night; shown odds stay the odds
   used (C b).
6. Loans in from the whole world, mentoring as a pairing of a loaned-in player and a habit player, and signing a
   loan player for good at the loan's end (13, G a, H b, I a). Real prospects can join the academy (AA a, AE b).
7. Former players and loaned-out players play for world clubs, can face Brabo, are named in the commentary, and get
   a heads-up on Tonight (12; idea 24).
8. A story feed: every notable thing that happens is written once into one place that 3b and 4 read.

## Non-goals (and where they go)

- The World section, front page, round-ups, club pages, awards, nemesis, final day, giant-killers, the parcel item
  and the badge: **3b**.
- The group chat, captain, legends, eras, rivalries with memory, habit storylines, Old Selves' founding: **part 4**.
- Selling habit players: never (owner, 7). Big clubs' interest is a story only (3b writes it).

## Anti-goals

- A real person's prose copied from Wikipedia. Facts only (risk 24).
- A retired player scoring, a player at two clubs, a sacked manager on the touchline (risk 26).
- The 4 am fold slowing down on the phone (risk 7, 13).
- Brabo's own result visible anywhere before it's watched (owner, 5: only Brabo's own result is hidden).
- A switch that changes stored matches (anti-goal from the overview).

## Today, in the code

- Clubs: 128 in `data/world.json` (94 pyramid, 33 pool, 1 neighbour), ratings 47–104, with per-axis `shrinks` and
  `presses` (`opponent.ts:26`; attack axes Pace, Power, Fuel; defence axes Rest, Routine, Shape).
- Pyramid: 8 divisions of 12 (`pyramid/shape.ts:34`); a season is 28 days with 22 league matchdays
  (`calendar.ts:39`), the Big Cup (128 places) and the Pair cup.
- Habit players: `FbPlayer` (`players/types.ts:84`), overall 1–100, shown on a tier-relative 1–20 scale
  (`ratings.ts:8`). Four places per unit (`players/places.ts:16`). Chances are credited to a unit's starters by
  rating (`players/credit.ts:23`); opponents are never named.
- Loans: a pool of 60 real names with tier ratings (`content/loans.ts`, `globe/loans.ts:17`), 7-day stays,
  three tapped talk rounds (`market/talks.ts:238`), a 1.5 youth mentor factor (`globe/loans.ts:21`). Youngsters are
  already loaned out to world clubs with a farewell line (`store/globe.ts:142`).
- Scouts: 3 staff, assignments of a club, a division or abroad (`fog/fog.ts:117`), reports in the parcel.
- Storage: Dexie at version 18 (`db/db.ts:189`); the switch flags live in the one fbSave row.

## The design

### 1. The snapshot (owner: N a, B b, P c, Q a, 4)

A build-time script, beside `Football shared/league/build_world.py`, writes `src/football/data/people.json`. Nothing
is fetched at run time.

- **Squads.** Each of the 128 clubs: its manager and a likely first XI (11 players) from its English Wikipedia
  squad table. Where the English page is thin, the club's home-language page (risk 18). Fields: name, birth date
  (or birth year), nationality, position (GK, DF, MF, FW, with the wider role where the table has it), shirt number.
- **Youth.** Up to 5 promising players per club aged 15 to 21, from the club's reserves or academy section, to
  replace retirements (P c; the owner's example: JJ Gabriel). The 17+ guard from risk 21 is dropped (owner, round 8).
- **Manager pool.** The 128 current managers plus about 40 real managers without a club at snapshot time.
- **Ratings (owner, 4).** Each player's current rating is the mean of his EA FC overall and his Football Manager
  current ability turned into the same 1–100 scale (CA ÷ 2). If one source lacks him, the other alone. If both lack
  him, the club's rating band and his role decide it (captain or regular starter: the band's top third; others:
  its middle). The potential rating comes the same way (EA potential, FM PA ÷ 2). Habit players and real players
  share the 1–100 overall scale (round 8), so a real 85 and a habit 85 are equally good.
- **Name matching (risk 17).** Every club is matched to its app id by hand-checked aliases in the script. The script
  fails if any club has fewer than 11 players, or if any player is listed at two clubs.
- **Loan pool clash (risk 19).** The 60-name loan pool goes (section 6). Retired icons in it stay in the album only.
- **Snapshot date** is written into the file and shown on the World section's about line (3b).
- **Licence (risk 24).** Facts only; no sentences copied. Ratings are stored as numbers for personal use.

Size: about 1,400 players, 600 youngsters, 170 managers. Under 0.4 MB in the bundle.

### 2. People in the save

New Dexie version 19 with two tables:

- `fbPeople`: `id, clubId, kind` (kind: 'player' | 'youth' | 'manager' | 'free'). Fields: name, born, nation,
  position, rating, potential, form (last 5 match marks), goals and cards this season and in total, clubs (history
  of { clubId, from, to }), retired (season) or null, `habitId` for a former or loaned-out habit player (pointing to
  the `FbPlayer`) instead of copying him.
- `fbWorldMatches`: `id, season, day, comp`. Fields: home, away, score, scorers ({ personId, minute }), cards
  ({ personId, minute, red }).

Retention: the current and previous seasons keep every match. Older seasons keep their final tables and their top
10 scorers only (risk 6). With about 1,300 world matches a season, this keeps the backup under the 5 MB the owner
accepted.

Seeding happens once, at the switch (section 9), from `people.json`.

### 3. Every match simulated (owner: 6, 8)

`otherMatches.ts` keeps its Poisson shape. Its strength input changes: a club's strength is its rating moved by its
current XI. That is the mean rating of its 11 best available players against the rating the club's band expects,
with the move capped at ±6. A club that has lost its stars is weaker. One that has signed well is stronger.

Per match:
- **Scorers.** Each goal goes to one of the side's XI, weighted by position (FW 5, MF 3, DF 1, GK 0) times rating,
  with a minute drawn from 1–90 (plus stoppage). An own goal is 1 in 30.
- **Cards.** About 2 yellows a match spread over both sides, and a red in about 1 match in 12. A red means a one-match
  ban, the only kind of absence (there are no injuries).
- **Form.** Each player in the XI gets a match mark from the result, his goals and his rating. Form is his last 5
  marks.
- **Seeds.** Each match draws from `hashSeed('world', matchId)`, so a rebuild gives the same world.

Cost: about 50 matches a night. That's a few milliseconds each, well inside the fold.

### 4. Time: ageing, growth, retirement (owner: O, 11)

- **Ageing.** Every player's age is his birth date plus game time. A season counts as half a year, so ages move one
  year every 2 seasons. A real date is never used.
- **Growth.** At each season's turn, each real player moves toward a curve. Under 24 he grows toward his potential by
  a share of the gap. Between 24 and 30 he holds, with ±1 noise. From 31 he declines 1 to 3 a season, faster after 34.
  Form adds ±1.
- **Retirement.** At each season's turn, retirement starts at 33 at 5%. The chance rises each year, and at 39 he always
  retires. A player rated 85 or more gets a retirement story with his career line (3b tells it).
- **Replacements.** A club below 11 fills from its own youth first, then from any club's youth by need. If the real
  youth runs out, it gets an invented player (a name from that country's name list, aged 17, rating at the band's
  floor). Invented players are flagged, and the story never treats them as famous.
- **Habit players in the world** (former and loaned out) don't age or retire. They are habits, not people (Claude's
  call).

### 5. Transfer windows and managers (owner: 9)

- **Windows.** Two a season: a new opening window on days 1 to 3, and the existing mid-season window
  (`calendar.ts:41`, `WINDOW_2` = days 14 to 16). The last day of each (day 3, day 16) is deadline day, with every
  move that day marked as a deadline deal for 3b.
- **Moves.** Each club gets a mood per window from where it sits against its band and its money (its rating stands
  in for money): buying, selling, standing pat, or rebuilding. About 15 to 30 moves per window across the world. Mostly
  sideways and down, a few big ones up. A club buys for its weakest position. Fees are story only, since world clubs
  don't keep a budget.
- **Abroad.** Some players leave the 128 clubs for "abroad" and are gone from the world. A few players come in from
  abroad, as invented or real youth. This keeps numbers steady.
- **Sackings.** After each matchday, a manager whose club is 4 or more places below where its rating ranks it, after
  at least 6 league matches, is at risk. So is a manager on a run of 5 defeats. The chance grows each matchday. A new
  manager comes from the free pool, and the sacked one joins it. A manager can be hired again after a season.
- **Brabo is never part of the market.** Big clubs' interest in habit players is a story only (owner, 7).

### 6. Loans in, mentoring, signing for good (owner: 13, G a, H b, I a; D a; round 9)

- **The pool is the world.** Any real player at any of the 128 clubs can be a loan target. The old 60-name pool goes.
  That also fixes risk 19.
- **Who's offered.** Each week the loan manager lists 3 players for Brabo's weakest unit. At least one is an
  upgrade on that unit's 4th place (D a). Scout reports (section 7) add names. The loan manager exists today only
  as a staff role whose tech lengthens stays from 7 to 10 days (`content/staff.ts:54`). The weekly list, and the
  loans out in section 8, are new behaviour that every save gets, whether or not that tech is researched. Stays
  are 7 days, or 10 with the tech.
- **Talks.** These are the existing three tapped rounds (`market/talks.ts`). Odds come from what the scouts know of the
  player and his club's opinion of Brabo. A strong habit week gives a stronger hand (U b). Loans are free (2: 6 b).
  The player's club loses him for those days and is weaker for them (section 3).
- **His place.** A loaned player plays in the unit his position maps to: FW to Pace or Power, MF to Fuel or Routine,
  DF and GK to Rest or Shape, whichever needs him more. He can be the best player in the side (round 9).
- **Mentoring.** Each loan names a mentee, the habit player in the loaned player's unit whose rating is lowest among
  its 4. While the loan runs, each day the mentee's habit is done adds growth to the mentee at the existing 1.5
  mentor factor, now used for habit players as well as youngsters. A loan in which the mentee's habit was done on 5
  of the 7 days ends with a breakthrough: +1 overall or a trait, and a story beat. The mentor's comments are written
  to the story feed for part 4's chat.
- **Signing for good (G a).** When a loan ends, the player can be signed through the same three talk rounds, for
  money. The fee comes from his rating and age, and is moved by his club's opinion of Brabo. If signed, he is tied to
  the mentee's habit. He takes one of that unit's 4 places on rating, at most 2 real players per unit (H b). His
  chances in a match are his rating scaled by that habit's day (I a), the same scale as the habit's own players, so
  a skipped habit drags him down too.
- **The cap.** Real prospects in the academy (section 7) count toward the same 2-per-unit cap when they are among
  the 4. A real player beyond the cap sits in the reserve.
- **Contracts and ageing.** A signed real player ages, grows and declines like everyone in the world (section 4), and
  retires at Brabo with a story.

### 7. Scouts find people (owner: T b; AA a)

The scouts' assignments stay as they are (a club, a division, abroad). Their reports now also name people:
- **A club.** Its XI's true ratings and potentials.
- **A division.** The 3 most promising players in it.
- **Abroad.** Up to 2 youth prospects not yet at any of the 128 clubs (invented if the real youth list runs dry).

A prospect a scout has found can be signed to the academy through the talk rounds. Unsigned prospects stay in the
world, where they can be followed and loaned in (AA a). The division list is widened to all 8 divisions; today only
1 to 6 appear (`scoutTargets`).

### 8. Former and loaned-out players (owner: 12; idea 24; 4 a)

- A former habit player (status 'left') and a habit player loaned out are linked in `fbPeople` by `habitId`, at the
  club that signed him. He plays in that club's XI when his rating earns it, scores and is booked like anyone, and
  moves in windows.
- Loans out are run by the loan manager. He loans out reserves outside the 4 and academy youngsters when a world
  club below Brabo needs that position, for 7 days. The owner can recall a player or block loans from the player's
  card. Each loan out writes a story: games, goals, and a trait or form change brought home.
- **Facing Brabo.** When tonight's or tomorrow's opponent has a former or loaned-out player in its XI, Tonight shows
  a line beside the tie note: "Brabo may face Squats tonight — he's at Mechelen now." In the match, the opponent's
  chances are credited to its XI the way Brabo's are (`players/credit.ts`), so the commentary names him when he
  scores or misses.

### 9. The opponent's units (owner: C b)

The opponent stays one club with a rating plus per-axis `shrinks` and `presses`. On match night the XI adds a
bounded adjustment:
- Each of the opponent's players maps to two axes by position: FW to Pace and Power, MF to Fuel and Routine, DF to
  Rest and Shape, and GK to Shape.
- For each axis, the players' mean rating against the club's expected rating gives an adjustment of up to ±2 on that
  axis's shrink (attack) or press (defence).
- The club's strength input is its rating moved by the XI (section 3).

The adjusted opponent goes into the same `matchup()` and the same 300-seed chance run, so Tonight's figure is the
figure used. The XI is frozen at 4 am with the rest of the night's inputs (part 1's rule).

### 10. The story feed

Version 19 adds `fbStories`: `id, date, kind`. Fields: subjects (clubIds, personIds, habit player ids), weight
(0–100, how big), facts (a typed record the writers fill in), and `spoils`: the matchId of a Brabo match whose
result the story gives away, or null. 3a writes these story kinds:
- result: big scorelines and upsets
- goals: hat-tricks and milestones
- transfer
- deadline
- sacking and hiring
- retirement
- youth debut
- loan in and its breakthrough
- loan out
- signing for good
- former player facing Brabo
- mentor comment

3a writes facts, not sentences. The 3b storyteller and part 4's chat turn facts into lines picked for the actual
result (risk 25). Until 3b lands, nothing reads the feed, apart from Tonight's heads-up and the parcel's "Comings and
goings", which get the loan and signing beats.

The spoiler rule: any reader hides a story whose `spoils` names a Brabo match that hasn't been watched. Everything
else in the world shows (owner, 5).

### 11. The switch

`save.switch3a` (`on: DayKey`), set at the first 4 am fold after release. On that night:
- Seed `fbPeople` from `people.json`.
- Place former habit players at the clubs that signed them, and current loaned-out youngsters at their clubs.
- Move a running pack or market loan to the new rules unchanged: it finishes as it is (2: 8 a carried over).
- Matches before `switch3a.on` are never re-simulated or re-scored. Stored world results before the switch stay
  score-only. The opponent XI adjustment applies only to matches set up on or after the switch.

## Approaches considered

- **Live data from a football API** (football-data.org): rejected in round 7. Squads are paid, and 4 of the
  countries aren't covered.
- **Full squads of 25** (B c): rejected. About 3,200 names, and reserves would almost never matter.
- **The full match engine for world matches**: rejected (Claude's call). It plays 300 seeds per Brabo match. Running
  it for 50 matches a night would slow the fold, and world matches are only shown as score, scorers and cards.
- **Chosen: a seeded snapshot plus a light Poisson simulation with named XIs**, which the owner accepted through
  N a, Q a, B b, C b and 6.

## Risks and guards

- 1 and 6 (old saves, size): version 19 only adds tables, and its upgrade leaves old rows untouched. Retention keeps
  2 seasons of full detail.
- 7 and 13 (fold time): the light simulation, with a test that one night's world takes under 200 ms in Node.
- 11 (determinism): every world draw is seeded by match id or by (season, window, club).
- 17 to 20 (data): the script fails on unmatched clubs, short XIs, duplicates and missing ages. A missing birth date
  gets an age from the role band (FW and MF 24, DF 26, GK 28) and is marked approximate.
- 26 (contradictions): the people table is the only record of who is where, and retired people never get a
  match mark.
- Spoilers: `spoils` on every story that mentions a Brabo result, and one reader rule.

## Builder check: Claude's calls (6 Dec)

A reviewer read the three designs as a builder would. These are Claude's answers to its questions; the owner's
answers are in DECISIONS.md, round 17.

- **The fact schema is owned by 3a.** Each story kind gets a typed facts record in `world/stories.ts`. 3b and 4
  conform to it, and 3a merges first.
- **Stories and news sit side by side.** `fbStories` is the world's feed (World section, chat). `fbNews` stays as
  Brabo's club news and press (League → News, the parcel). A story that touches Brabo may also write a news row,
  and both go through the same spoiler rule.
- **Gaps in a squad table.** Where Wikipedia lists fewer than 11 for a club, the script fills the gap with invented
  players, flagged and at most 3 per club. More than 3 missing fails the script, for a hand fix.
- **A real player in a unit's places** shows his name, a plain crest art instead of a habit's art, and his rating
  on the same shown 1–20 scale as everyone else. Two real players in one unit are each scaled by their own tied
  habit's day. If a tied habit's player leaves the club, the real player re-ties to the habit in his unit with the
  most logged days in the last 4 weeks, with a story beat.
- **Bans and form are frozen at 4 am** with the rest of the night. The opponent XI adjustment (±6 strength, ±2 per
  axis) is applied before the 300-seed run, with a banned player replaced by the next best at his position. So
  Tonight's figure includes it.
- **Brabo's loans and signings are not bound to windows.** World windows govern world moves only (owner's answer
  in round 17 may change this).
- **Ordering.** `switch3a` runs only on a night when `switch2b` is already set, so on a save that skipped a release
  the three switches run in order on the same night.
- **Size.** A test seeds the world, simulates 4 seasons on the test fixture and checks that the backup export stays
  under 5 MB. Stories are capped at 40 a day (the lowest weights drop).
- **One mark function** `markOf(rating, goals, conceded, result)` gives world players' match marks. Habit players'
  existing match ratings are mapped onto the same scale for the awards. The Golden Boot is goals only.

## Left to the builder

- The exact growth curve numbers and retirement odds, within the shapes above.
- The name lists for invented players (per country, facts only).
- How the build script fetches pages and ratings. It must respect each site's terms and robots rules, and fall back
  as section 1 says.
