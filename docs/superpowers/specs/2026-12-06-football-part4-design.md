# Football revamp part 4: stories from the habits

Date: 6 Dec 2026. Owner's calls: `Football shared/decisions/DECISIONS.md` (rounds 3–5, 14–16). Builds on part 3a
(`2026-12-06-football-part3a-design.md`) and runs in parallel with 3b (A a). It reads 3a's story feed and writes its
own stories into it.

## Intent

The owner's players are their habits. Part 4 gives those habits stories the owner watches unfold, built from real
habit data and from the world (round 4: yes to stories the owner watches; no to invented characters who address the
owner, and no to anything that asks something of the owner). It adds:
- the dressing-room chat
- habit storylines
- captain and leaders
- legends and testimonials, for habits and real players
- eras
- rivalries that remember
- the Old Selves' founding news

## Goals

1. **Dressing-room chat (round 3, idea 4; owner, 14).** Everyone speaks: habit players, staff, mentors and former
   players. A few lines a day, each tied to something that happened, never filler (Claude's call, round 14).
2. **Habit storylines (round 3, idea 1).** Several running at once (idea 5: more than one at a time). They're read
   from real habit data: streaks, slumps, comebacks, personal bests, and a habit pushing for a place.
3. **Captain and leaders (D a).** Picked automatically from each habit's record, reviewed each season, with news when
   they change.
4. **Legends (F a, J a).** A habit player or a real player becomes a club legend at a visible mark, with a
   testimonial.
5. **Eras (E c).** Habit eras and club eras side by side, habit eras first.
6. **Rivalries with memory (idea 11).** Rivals remember past meetings, and the lines and previews call them back.
7. **Old Selves (round 8).** Each month is founded on the 1st with news and joins at the season's turn, with no rival
   treatment (round 3, idea 3).

## Non-goals

- Anything the owner must answer or do. The chat is read-only (W a: the cast lives in the story only).
- Contract drama (round 4, 15) or the club's own saga (14).
- Invented characters writing to the owner. Chat members speak to each other, not to "you".

## Anti-goals

- Filler lines, or a chat that reads like a notification log.
- A storyline that shames a skipped habit. A slump is told as a player's dip with a way back, never as a scolding.
- Spoilers: chat lines about a Brabo match wait until it's watched (3a's `spoils`).
- Contradictions with the world (risk 26). The chat reads the same people table as everything else.

## Today, in the code

- The cast of 7 (`content/desk/cast.ts`, `store/cast.ts`), with a morning `castNote` in the parcel. There's no chat.
- Staff lines from 2b (`tree/staffLines.ts`), at most one a night, written as `fbNews` kind 'club'.
- Rivals: one legend rival (Royal Antwerp) and up to 3 earned ones, with `afterMatch` (`rivals.ts:101`). There's no
  memory of past meetings beyond results.
- Old Selves: `pyramid/oldSelves.ts`, which join only at the season's turn. There's no founding news.
- There's no captain mechanic (a one-match "captain" boost only, in `content/packs.ts:63`) and no legends or eras.

## The design

### 1. The dressing-room chat (owner: 14; W a)

`/football/story/chat`, linked from the Story section and from a parcel tile "From the dressing room", which shows
the latest 2 lines.

```
DRESSING ROOM                       Sat 6 Dec
Mira (head scout)  Found a 16-year-old in Ghent. Quick.
Squats             Six days on the bounce. Legs are talking.
Ødegaard (loan)    Push-ups, elbows in. Better today.
Push-ups           He's not wrong.
Squats (Mechelen)  Saw the lads won. Miss it.
```

- **Who speaks:** habit players (named by their habit, as today), the 2b staff, loaned-in mentors, and former and
  loaned-out players, from their new clubs.
- **What triggers a line.** Each line comes from a story-feed item or a habit event of the day:
  - storyline beats (section 2)
  - mentor comments (from 3a)
  - a staff report (2b's staff lines move here, kept in news too)
  - a captain change
  - a legend mark coming close
  - a former player's goal
  - a match (after it's watched)
- **How much.** Up to 6 lines a day, one or two short exchanges. The weightiest events win. A quiet day has a quiet
  chat, and if nothing happened there are no lines.
- **Lines** come from a bank (`data/chat.ts`). Each line has a speaker role, required facts and a `fits` test, and
  follows the same no-repeat rule as the press (30 days).
- **History.** The current and previous seasons, kept like news.

### 2. Habit storylines (round 3, idea 1; idea 5)

A pure module reads each habit's real data (logged days, sessions, Hevy sets, records) and opens storylines when a
pattern starts, giving each a beat as it moves and an ending:
- **Streak:** 5 or more days in a row. Beats at 5, 10, 20 and 30. It ends when the streak breaks, told kindly.
- **Slump:** a habit below half its 4-week average for a week. Beats when it starts and, if it comes back, when it
  comes back.
- **Personal best:** a record (part 1's records), told the next morning.
- **Pushing for a place:** a reserve whose rating is within 2 of a unit's 4th. Beats when the gap closes, and when he
  takes the place (2a's place change).
- **The new arrival:** a newly signed real player (3a, G a) settling in over his first 2 weeks.

At most 4 storylines run at once, the most active first. Each storyline writes to the story feed (for 3b's front
page when the weight is high) and drives chat lines.

### 3. Captain and leaders (D a)

- **Captain.** The habit player with the best record over the last season: logged days, then streak length, then
  rating.
- **Leaders.** The best of each unit by the same order (6 leaders, one of whom is the captain).
- **Review.** At each season's turn. A change writes news and a chat exchange (the old captain hands over).
- **Effect.** Today the captain is an axis set per match (`engine.ts:24`, `:460`: +2 on that axis). The captain's
  unit becomes the default captain axis on the team sheet. The owner or the assistant can still change it for a
  match, as today. That's no new number and no permanent boost, only a default. Leaders have story effect only.

### 4. Legends and testimonials (F a, J a)

- **The mark (visible on the player card as a bar).**
  - A habit player: 2 years at the club, or 300 logged sessions, whichever comes first.
  - A real player signed for good: 2 years at Brabo, or 100 matches for Brabo.
- **On reaching it.**
  - A testimonial: a story with weight 95, a chat send-off thread, a Legend card in the album (2b's album), and his
    name on the club's honours board in the history book.
  - No extra match (Claude's call: a testimonial match would mean new calendar slots, a new match type, and stakes
    that mean nothing).
- **A legend who leaves.** A habit who stops, or a real player who retires, keeps the legend title. A real legend's
  retirement gets a long career story (3b).

### 5. Eras (E c)

- **Habit eras.** A stretch in which the owner's habit pattern clearly changed is detected after it ends: a habit
  started or dropped for 4 or more weeks, or a unit's mean rating moving 8 or more. It's named after what defined it
  ("The Hevy era", "The 10k-steps era"), with its dates and its best players. The detection is a pure function over
  the history, and an era is only ever named after it ends.
- **Club eras.** Promotions, title runs, cup runs and long unbeaten spells, named at their end ("The Div 4 title
  era").
- **The history book** gets an Eras page: the two lists side by side, with habit eras first.

### 6. Rivalries with memory (idea 11)

`rivals.ts` gains a memory per rival: the last 5 meetings (score, scorers, a red, a late winner), the series record,
and the biggest night. Previews and post-match lines (after watching) call back the last meeting ("Last time:
2–3, Isak in the 90th"). This ties in with 3b's nemesis: a nemesis who is also a rival gets both.

### 7. Old Selves founded on the 1st (round 8)

On the 1st, the month just ended is founded as an Old Self: a news item and a chat line from the captain ("November's
lot are a proper side"). It joins a division at the season's turn as today (`store/play.ts:572`, unchanged), with no
rival treatment.

## Approaches considered

- **A notification feed instead of a chat:** rejected. The owner asked for a dressing room (idea 4), and a feed reads
  like a log.
- **The owner picks the captain:** rejected (D b; the owner avoids asks).
- **A storyteller-chosen legend:** rejected (F b, J b). The mark is visible.

## Builder check: Claude's calls (6 Dec)

- **Habit data** comes from the stores part 1's Power rules already read (logged days, sessions, Hevy sets,
  records). The builder names them in the plan.
- **Place changes.** 2a writes a news line when a reserve moves into the 4 (`players/places.ts:25-33`). Part 4's
  storyline detector reads the place lists night to night instead of subscribing to an event.
- **Chat lines** use 3a's fact schema (`world/stories.ts`), the same as 3b's press.

## Left to the builder

- The chat and storyline line banks, within the tone rules (kind about slumps, straight about results).
- Era detection thresholds, tuned on the 5 Dec backup so that a month of data yields at most one era.
- The chat page's look, within the current Football style.
