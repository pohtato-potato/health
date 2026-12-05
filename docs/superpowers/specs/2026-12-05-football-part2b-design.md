# Football revamp part 2b: club running (design)

Date: 5 Dec 2026. Branch `claude/football-part2b` from main 73d54f0. Decisions in full:
`Football shared/decisions/DECISIONS.md` (rounds 1 to 12). Overview: `2026-12-05-football-revamp-overview.md`.
Knock-on sweep: `Football shared/decisions/2026-12-05-revamp-knock-on.md`. Part 2a (the squad) is built beside this
on `claude/football-part2a` and merges first.

## Intent

The Desk was a 4/10 daily routine done for its own sake; pushing buildings with dice "felt like cheating the
system". The club should run itself: staff do the work, buildings cost money and take time, and what the owner sees
is the result as story. Football stays at 10 to 20 minutes a day with almost none of it on chores. The one standing
decision left is what to build next.

## Goals

1. The Desk is gone: no dice, no jobs, no "Today's dice" in the parcel, no Desk tile on Tonight, no Desk door.
2. Buildings (the Ground's projects) are bought with money and built over days. Half-built projects keep their
   progress.
3. Staff run the automatic systems; their bonus becomes how well they do the job, and they report as story.
4. The video room writes tonight's opponent report by itself; its depth grows with the building.
5. Congress is a vote only.
6. The album fills itself from what happens to the club.
7. Research techs that pointed at the Desk, packs or Icon loans do something useful again; bounties pay research
   and money.
8. The in-match call offers options that depend on the tactic and the matchday plan.
9. International duty is a story with no logging and no pause in the league; the season gets shorter.
10. World 1 code is deleted.

## Non-goals

- The squad, scouts, the academy, sponsor talks and cutting packs (part 2a).
- Loans in, real prospects and loan mentoring (part 3, round 12 answer 7 b).
- The dressing-room chat (part 4). Until then staff report in the morning parcel and the news.
- Any change to how a match is played other than the call's options.

## Anti-goals

- A new daily chore replacing the Desk (a "manage your staff" screen, a build button that needs pressing daily).
- Money becoming a second grind: nothing asks for daily attention.
- A past result or stored match changed by the new rules.
- A save that stops opening (old World 1 backups included).

## Constraints

- Offline PWA, React 19, Dexie; seeded "honest dice": any chance shown equals the chance used (the call's options
  included).
- Part 1's rules hold: matches wait until watched; nothing shows a result before it is seen.
- Old saves keep their Desk fields; they are read once for migration and then ignored, never deleted.
- Shared files (`store/play.ts`, the Club page, the parcel, Tonight) get small edits only; 2a touches them too.
- Owner's phone: Samsung Galaxy S23, 360 px wide.

## What exists today (from the code)

- **Desk:** `desk/dice.ts` turns yesterday's scores into 6 dice; `desk/spend.ts` records spends; `desk/fold.ts`
  folds them at 4 am (`store/play.ts:1121,1204`); 2 unused dice give 1 research (cap 2 a day). Ten jobs in
  `desk/jobs`: watch, scout, study, negotiate, lobby, academy, cast, project, column, course. Save: `FbSave.desk`
  (dice, spends, clocks, courses, drafts, backs), table `deskQuestions`. Readers outside: the parcel's "Today's
  dice" (`store/around.ts:128`), Tonight's tile (`Tonight.tsx:389`), Club doors (`ClubHome.tsx:150,168`), routes,
  fog (watch/scout facts), the market and sponsors, Congress, cast perks, cup runs' Eye choices (course passes,
  `cup/store.ts:95`).
- **Projects:** 25 Ground bundles, 11 extra stages, 5 journeys (`content/projects.ts`). Progress comes from
  qualifying habit metrics counted automatically plus Desk pushes; on completion the price is debited when
  requirements and cash are ready (`tree/projects.ts`, `store/tree.ts:146`, `ground.ts:98`).
- **Money:** `FbSave.budget` in €m; income at the season's close (TV, gate, prizes, sponsors) plus signings and
  sales; spending is construction, loans, buybacks, wages. The owner holds about €32.75m with little to buy.
- **Staff:** 18, each hired automatically by a tech, paid each season; unpaid staff go on leave
  (`content/staff.ts`). Buffs are one-line rules read across the code.
- **Research:** W/D/L 2/2/3, logged days, board goals, bounties, duplicates, unused dice, tour, museum, duty.
  Bounties and the season track pay packs and Icon-loan odds (`content/season.ts`).
- **Congress:** clubs lean by owner, region and opinion; lobbying with Desk dice pledges votes
  (`congress/congress.ts`, `desk/jobs/lobby.ts`).
- **Album:** cards come from packs plus logged weeks, finals, promotion and testimonials; sets give trims and
  museum pieces (`content/album.ts`, `tree/packs.ts`).
- **Opponent report:** the Programme tech enables a morning line; the analyst adds the weakest unit
  (`opponent.ts:47`, `store/globe.ts:283`); style and weak side come from Watch and scout facts (`fog/fog.ts:64`).
- **The call:** a fixed menu of Take, Shoot, Keep, 1 to 3 per match, in close late attacking moments; the
  assistant takes the best shown odds (`engine.ts:515-584`, `Live.tsx:354`).
- **Duty:** breaks insert 3 days before league days 10 and 20 (World 2); fixtures pause; called players log their
  habit on 2 of 3 days for a trait or +2 (`calendar.ts`, `globe/duty.ts`, `store/play.ts:484,534`).
- **World 1:** twins under `cups.ts`/`pyramid/cups.ts`, `oldSelves.ts`/`pyramid/oldSelves.ts`,
  `world.ts`/`pyramid/world.ts`, `promotion.ts`/`pyramid/movement.ts`, `newSeason`/`newSeason2`, both calendars,
  `LeagueHome`/`League2`. Only `world: 2` selects World 2. The owner's 5 Dec save is World 2.

## Approaches considered

- **A. Remove the Desk and hang each system off the 4 am fold (chosen).** Each automatic system becomes a small
  function the night calls (`buildTick`, `videoReport`, `staffReport`), reading staff and buildings for its depth.
  Small, testable, and it keeps the 4 am as the one place the club moves.
- **B. Keep the Desk engine and auto-spend the dice.** Least code removed, but keeps the dice concept alive under
  the hood and every Desk reader with it; the owner asked for it gone.
- **C. A new "club manager" simulation layer.** Most flexible, but a second engine for little gain before part 3's
  world arrives.

## The design

### 1. The Desk goes

- At the first 4 am on the new build, the night stops rolling dice and folding spends. The Desk screen, its routes,
  the "Today's dice" parcel item, Tonight's Desk tile and the Club page's Desk door are removed.
- Jobs and where they go: watch → the video room report (§4); lobby → gone (Congress votes only, §5); cast → story
  only (bonds grow from events, W a); project → the Ground's build (§2); column → gone (news only); course → gone.
  Scout, study, negotiate and academy belong to 2a; 2b removes their Desk wiring only after 2a has replaced them
  (2a merges first).
- The parcel's dice slot becomes **"The video room"**: tonight's opponent report (§4).
- Research's "2 unused dice give 1" source goes; bounties and the season track pay more research instead (§6).
- Cup runs' Eye choices read past course passes; with no new courses, passes already earned stay and every Eye
  choice the owner had unlocked stays unlocked (*Claude's call*).
- *Owner's call (round 12, 8 a):* half-built projects keep their progress.

### 2. Buildings: money and time

- **Owner's call (AC a):** buildings cost money and take time; the decision is what to build next.
- The Ground page lists what can be built next (tech-gated as today), each with a price and a build time in days.
  The owner picks one; the price is paid when building starts; it then finishes on its own. One building at a time,
  with a queue of up to 3 (*Claude's call*: a single "what next" decision, never a daily task).
- Build time is the project's size today, turned into days: each habit requirement unit becomes a day of work, so
  big projects stay big (*Claude's call*; exact table in the plan).
- **Owner's call (5 Dec, A b):** habits speed the work. Each 4 am a building in progress gets 1 day of work, or 2
  after a strong habit day: yesterday's score of 5 or 6 by the existing `dieFromScore`, the same rule as 2a's
  scouts. A strong day never makes a building finish before its price is paid.
- Half-built projects: their progress so far counts as days already done.
- Money: income stays at the season's close; a mid-season build is paid from what's in the bank. If the bank is
  short, the building waits in the queue with "Waiting for €Xm", and starts when the money arrives
  (*Claude's call*).
- When a building finishes: a news line and a parcel scene ("The video room opens"), plus whatever it gives today.

### 3. Staff run the systems

- **Owner's call (AB a):** staff run the automatic systems and their bonuses become how well they do the job.
- Staff are still hired by techs and paid each season (unchanged). Each system has its staff member, whose presence
  or level sets the system's depth:
  - Analyst → the video report (§4): names the opponent's weakest unit.
  - Physio, club doctor → injuries: unchanged rules, now reported ("The physio has Rest back a day early").
  - Head of data → expected points on Tonight (unchanged).
  - Commercial manager → sponsor money (unchanged; sponsor talks are 2a's).
  - Kit man, groundsman, set-piece coach, nutritionist, strength coach, hydrotherapist, press officer, tour manager,
    curator: unchanged effects, plus one line of story when their effect fires.
  - Head scout, youth director, sleep coach: 2a's (scouting and the academy). Loan manager: part 3.
- Staff speak through the morning parcel's "New at the club" item and the news, at most one staff line a day,
  ranked by what touched the last match (*Claude's call*; part 4's chat takes these over).
- Cast perks that were Desk head starts become story beats with no effect on play (W a).

### 4. The video room writes the report

- **Owner's call (Y):** the video room makes tonight's opponent report by itself, depth by the room's level; other
  buildings work the same way.
- Depth (*Claude's call*):
  - No video room: the Programme line (style), as today.
  - Video room built: style plus their weak side (what Watch used to find).
  - With the analyst: plus their weakest unit.
  - Performance centre: plus their danger man's unit and when they score (early or late).
- The report shows on Tonight (above the plan, where the scouted line sits today) and as the parcel's "The video
  room" item. It feeds the same "scouted" facts the plan reads now, so a plan that matches the report keeps its
  existing bonus.
- What it finds is written into the club's fog facts (style, weak side), the same facts Watch wrote, so club pages
  and cup runs see it too and it stays known. Facts the Desk already found carry forward unchanged. 2a's standing
  scouts reveal the rest of a club (players, ratings); the two never write the same fact (*Claude's call*, builder
  check).
- Training ground and recovery pool keep their current effects; the medical centre (physio room) shortens knocks as
  today. Each reports through §3.

### 5. Congress votes only

- **Owner's call (V a):** no lobbying; clubs vote their interest and opinion of Brabo; the owner votes.
- Lobbying and pledges are removed. The vote, the ballot and the result's twist stay. The owner's vote still counts
  as one.

### 6. The album, the tree, bounties

- **Owner's call (AD a):** the album fills itself from the world.
- With packs cut (2a), a card is earned by an event: a logged week (as today), a final, promotion, a testimonial (as
  today), plus new sources available now: a win over a higher division, a record result, a clean sheet run of 3, a
  derby win, a player's 50th appearance, an award. Part 3 adds world events. Duplicates still give research.
- **Claude's calls (round 11, not objected to):** dead techs rewritten to improve the automatic systems; bounties
  pay research and money.
  - Testimonials: a club legend's testimonial brings an album card (was a pack).
  - Abroad loans: +1 depth to the video report for continental opponents (was +1% Icon odds). Rewritten again in
    part 3 if loans come back.
  - Global scouting, foreign scouts: 2a's (scouting).
  - Loan manager tech: unchanged until part 3.
  - Season track and bounties: packs are 2a's to cut, and 2a converts every pack reward (bounties, the track,
    the boon). 2b does not touch pack sources, so nothing is paid twice. An event that gives a single card today
    keeps giving it; 2b only adds the new card events above, none of which gives a pack today (*Claude's call*,
    builder check).

### 7. The in-match call

- **Owner's call (E b):** the call's options depend on the tactic and the matchday plan. The owner may not use it
  much.
- Still 1 to 3 calls a match at the same moments. Two options always, a third from the tactic (*Claude's call*):
  - Press: "Win it high" (a quick shot with a turnover chance), "Shoot", "Keep".
  - Hold: "Work it" (a better chance next attack), "Shoot", "Keep".
  - Counter: "Break" (a fast chance, better against a pressing side), "Shoot", "Keep".
- What the percentage means (*Claude's call*, builder check): every option shows one number, the chance it ends
  in a goal from this moment. "Win it high", "Break" and "Shoot" shoot now. "Work it" shoots at the next attack
  with a better chance, shown as that chance. "Keep" shows the chance of stopping their next attack, as today, and
  is never compared with the others. The assistant takes the highest goal chance, as it takes the best shown odds
  today.
- The plan shapes the odds: an option that goes through the width the plan chose, against a weak side the video
  room found, gets a better chance. This is the fix for "risky options rarely above 27%, so I always pick safe".
- Honest dice: every option's shown chance is the chance used; the assistant still takes the best shown odds.

### 8. International duty as story

- **Owner's calls (F b, J a, Z):** duty is a story with no logging; called-up players don't miss league matches;
  international matches are folded in alongside normal matchdays; no separate breaks; the season gets shorter.
- Today the 28-day season holds its day counter for 3 real days before league days 10 and 20, so a season takes 34
  real days. With no breaks it takes 28 real days: the same 22 league matchdays and cup days, 6 days sooner. This
  starts with the season after the build lands (*Claude's call*: a season under way keeps its calendar so its table
  is not reshuffled; a break already open finishes).
- On the old break dates, the called-up players' countries play; each player gets a match line in the news
  ("Ødegaard's Norway… " style for habit players: "Romanian deadlift played 90 minutes for Romania").
- **Owner's call (5 Dec, B b):** a called-up player whose habit was strong that week comes back with a small trait or
  +1, automatically, with no logging. "Strong that week" uses 2a's good-week rule: his habit's unit scored 4 or more
  on at least 5 of the 7 days before the old break date (*Claude's call*). The reward is drawn with the seeded dice
  the old duty reward used, and is reported in the news line.
- Duty save fields are kept and no longer written.

### 9. World 1 deleted

- The owner's save is World 2. A save that is not World 2 (a pre-15 Nov backup) is converted where it stands
  (*Claude's call*, builder check): its stored matches stay as the founding season's history, any match it left
  waiting is dropped unplayed, missed fixtures are not played, and the World 2 redraw seats the club as on 15 Nov.
  No World 1 simulation survives. A test restores a World 1-shaped save and checks it opens as World 2 with its
  history, budget, squad and tree.
- Then the World 1 twins and their tests go: `cups.ts`, `oldSelves.ts`, `world.ts`, `promotion.ts`, `newSeason`,
  the World 1 calendar, `LeagueHome` (World 1 parts), `world1-replay.test.ts` and other World 1-only tests.
  Shared helpers move to their World 2 homes.

## Owner's answers (5 Dec)

"Approve, A b, B b". A b is in §2 (strong habit days add a day of work); B b is in §8 (a strong week brings a small
trait or +1). Schema: 2b's migration is "2a's version + 1", held in one constant so the rebase is a one-line change.

## Left to the builder

The build-time table, the exact story lines, which file holds each new function, the card-event thresholds, and
the screen layout of the build queue (following the Ground page's existing style).
