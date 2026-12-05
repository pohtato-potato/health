# Football revamp part 3b: the World section and the news

Date: 6 Dec 2026. Owner's calls: `Football shared/decisions/DECISIONS.md` (rounds 2–6, 8, 14–15). Builds on part 3a
(`2026-12-06-football-part3a-design.md`), which must merge first. It runs in parallel with part 4 (A a); the two
share only 3a's story feed.

## Intent

Part 3a makes things happen in the world. Part 3b makes sure the owner finds them. It adds a World section, a daily
front page, a round-up every 3 days, a club page for every club, an "Around the world" item in the morning parcel
and a badge for big news (owner: M b, R b, S b). On top of that come the stories the owner said yes to: stars'
careers, awards in which habits stand against real players, the final day, giant-killers, a nemesis, big clubs
wanting Brabo's players, and press about the whole league (ideas 17–23, H 8). News is straight where it should be
and light where it can be (round 8: not all press has to be jokes).

## Goals

1. A World section, in the order Tonight, Club, World, League, Story (S b).
2. A daily front page: one headline and about 4 one-line stories (Claude's call, round 14, 15). A round-up every 3
   days: a longer list of what happened across the world (R b; H 1).
3. Every club's page shows its own fixtures and results against anyone, its squad with form, and its manager (R b).
4. An "Around the world" tile in the morning parcel, and a badge on the Football tab when something big touches
   Brabo (M b).
5. A storyteller that ranks the 3a story feed, favouring what touches Brabo, and turns facts into lines written for
   the actual result.
6. Awards: habit players and real players on one table (idea 17). Also the final day (19), giant-killers (20), a
   nemesis that can be anyone and can change (21; owner, 10), big clubs' interest in habit players as a story only
   (22; owner, 7), and stars' careers (18).
7. Only Brabo's own unwatched result is hidden. The rest of the world shows (owner, 5).

## Non-goals

- Recaps or reports for other matches (owner, 6). Depth comes only where the storyteller picks it.
- The group chat, captain, legends, eras and rivalries: part 4.
- Anything that asks the owner to act. No journalist (round 4, 10), no letters (9).

## Anti-goals

- A line written for the wrong result (the 30 Nov "Beating Newcastle again" after a loss).
- Brabo's own result in a headline, table, ticker or club page before it's watched.
- Repetition: the same line within 30 days, or the same kind of headline twice in 3 days (risk 27).
- A flood that buries the one thing that matters (risk 28).
- A contradiction, such as a sacked manager quoted after the sacking, or a retired player in an XI (risk 26).

## Today, in the code

- Sections: `FootballHome.tsx:7-12` (Tonight, Club, League, Story). "world" exists only as a label for sub-pages
  (atlas, cup, congress, club-page).
- Club page: `league/ClubPage.tsx` shows Brabo's head-to-head only (`store/league.ts:58-61`) and the news about
  that club.
- News: the `fbNews` table, with lines picked by `pickLine` (`news.ts:60-81`, a 30-day no-repeat window, facts
  required) from `data/press.ts`. Nothing ever prunes it.
- Parcel: tiles at `parcel.ts:6-24`, at most 6. A tile is added in `parcel.ts`, `store/around.ts:130-146` and
  `Parcel.tsx`.
- Spoilers: `watched` on stored matches and the gate in `store/matchGate.ts`. Kick-off lines that carry a score
  (`store/lines.ts`) may reach League → News unfiltered (`League/News.tsx`, through `NewsFeed`). That is not yet
  confirmed. The builder confirms it with a test first, and 3b closes it.
- Tab: no badge (`TabBar.tsx:29`).

## The design

### 1. The storyteller

A pure module (`world/storyteller.ts`) reads the day's 3a stories and returns a ranked list. Score = weight +
nearness + freshness:
- **Nearness**, the biggest bonus to the smallest:
  - a story about Brabo or a habit player
  - a former or loaned-out habit player
  - Brabo's division or next opponent
  - the nemesis or a rival
  - the top division
  - the rest
- **Freshness**: subjects already headlined in the last 3 days lose ground.

Lines come from a new bank (`data/worldPress.ts`) in the shape of `data/press.ts`. Every line names the facts it
needs and a `fits` test on the facts (who won, the margin, home or away, a red card, a late goal). `pickLine`'s rules
apply: all facts present, `fits` true, and no line used in 30 days. When nothing fits, the line is the plain fact
("Club Brugge 2–1 Genk. Nusa 88'.") rather than a wrong flourish. Tone (round 8): results, sackings and retirements
are straight, and transfers and giant-killings may be light.

**Spoilers.** The storyteller drops any story whose `spoils` names an unwatched Brabo match. A shared helper
`hideUnwatched(items)` is used by every World view, the League tables and League → News, which closes the
leak above.

### 2. The World section (S b)

`/football/world`, in both route tables (`App.tsx` and `Football.tsx`; the 2a route test covers it). Order:
Tonight, Club, World, League, Story. Its views:

```
WORLD                               6 Dec · season 2, day 9
┌──────────────────────────────────┐
│ HEADLINE                         │
│ Anderlecht sack Hein after a     │
│ fifth straight defeat            │
└──────────────────────────────────┘
· Gyökeres four in Lisbon; Sporting top Div 1
· Deadline in 5 days: Ajax want a striker
· Your old Squats scores again for Mechelen
· Giant-killers: Div 7 Lommel knock out Celtic
Round-up (every 3 days) ›   Clubs ›   Awards ›
```

- **Front page.** The day's headline plus the next 4 stories. It's built at the fold and fixed for the day.
- **Round-up.** Every third day, about 12 to 20 one-liners grouped by: results that mattered, moves, managers, rising
  youth, and your former players. Older round-ups can be read back (current and previous season).
- **Clubs.** A list by division, which opens each club's page (section 3).
- **Awards** (section 5).
- **About.** "Real squads as of the snapshot taken on <date>; the world has gone its own way since." (3a, Q a.)

### 3. Club pages (R b)

These extend `ClubPage.tsx`, FotMob-like:
- **Fixtures and results** across all competitions against anyone, from `fbWorldMatches`, with scorers on tap. Brabo's
  match shows as "Watch first" until it's watched.
- **Squad.** The XI with position, age, rating (on the shown 1–20 scale for Brabo's tier), form dots, and goals this
  season. Former habit players are marked.
- **Manager** and how long he has been in the job, plus past managers this save.
- **News** about the club (stories naming it), spoiler-filtered.
- Each real player has a page with his clubs, seasons, goals, rating over time, and retirement if any.

### 4. Parcel and badge (M b)

- **Parcel tile** `world`, "Around the world": the front page's headline and the top story that touches Brabo, if
  there is one. It sits after the result tile, and `PARCEL_MAX` stays at 6 (the tile only shows when it has
  something).
- **Badge.** A small dot on the Football tab when a story with nearness of "Brabo, a habit player, a former player
  or the next opponent" and weight 70 or more arrives that hasn't been seen on the World front page. Opening World
  clears it. No numbers, and never for a story that `spoils` an unwatched match.

### 5. Awards (idea 17)

Season awards at each season's turn, and monthly awards on the 1st:
- **Player of the season, by division.** Ranked by mean match mark × games. Habit players' marks come from their
  match ratings, on the same 1–100 scale (round 8).
- **Golden Boot.** All divisions, with habit players included.
- **Young player.** 21 and under, which includes academy youngsters.
- **Manager of the season.** Real managers only.

A habit player who wins or makes the top 3 gets a story with weight 90 and a card in the album (2b's
self-filling album, AD a).

### 6. Season stories

- **Stars' careers (idea 18).** Milestones (100 goals, a hat-trick, a big move, a 10th season at one club) and the
  retirement story for players rated 85+ (from 3a), with the career line.
- **The final day (19).** On the last league matchday, the World section shows a ticker of the matches that matter
  (title, promotion, relegation) with minute-by-minute scores. Brabo's own match shows only as "playing" until it's
  watched. While Brabo's match plays live, the ticker runs in step with its clock, so other grounds' goals arrive as
  they happen. It replays the stored scorer and card minutes from 3a against Brabo's clock. There is no second
  engine (Claude's call).
- **Giant-killers (20).** A cup win by a club 3 or more divisions lower, given weight by the gap. Brabo's own cup
  giant-killings are hidden until watched.
- **The nemesis (21; owner, 10).** A rolling score over the last 2 seasons: goals scored against Brabo by a player,
  wins against Brabo by a club or manager, and cup exits Brabo suffered at their hands. The top scorer, if clearly
  ahead, is "the nemesis" in the story and on Tonight's preview when he meets Brabo. It can be a person or a club, and
  it changes when someone else leads. There is no fixed title (owner, 10).
- **Big clubs want your players (22).** When a habit player's form is in the top 5% of his division for 3 weeks, a
  top-division club "is watching" him. That's a story only, and he can't be sold (owner, 7). At most one a fortnight.
- **The whole league's press (H 8).** The front page draws on every division, ranked by nearness, so Brabo's
  division is in it most days.

### 7. News housekeeping (risk 6, 27, 28)

- `fbNews` and `fbStories` keep the current and previous seasons. Older rows are folded into a season summary row,
  and the history book keeps those.
- **Flood guard.** The front page holds at most 5 items and the round-up at most 20. The badge fires at most once a
  day.

## Approaches considered

- **A news stream, filterable** (like FM's inbox): rejected. It floods (risk 28) and asks the owner to sort it.
- **A front page and periodic round-up** (chosen; R b): one thing to read each day, with more on the third.
- **Per-match reports**: rejected (owner, 6).

## Left to the builder

- The line bank's wording, within the tone rules.
- The exact weights and nearness bonuses, tuned so that on the 5 Dec backup's division about 1 headline in 3 touches
  Brabo or its division.
- The visual design of World pages, within the app's current Football style (owner: evolve, don't strip).
