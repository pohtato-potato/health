# Football revamp: overview

Date: 5 Dec 2026. Decisions in full: `Football shared/decisions/DECISIONS.md` (owner's calls and Claude's calls
marked apart). Risks: `Football shared/decisions/2026-12-05-revamp-risks.md`. Knock-on effects:
`Football shared/decisions/2026-12-05-revamp-knock-on.md`.

## Intent

Football should have more life. The owner loves football and enjoys handling as many parts of it as possible, and
wants a sandbox where characters they aren't part of have their own stories. Today the game is a dense management
layer over the habits: many systems are barely used, the Desk is a 4/10 daily routine, market loans can't be
reached, and 25 of 27 matches were finished by the assistant without being watched. The revamp keeps what the
owner uses and loves (the matches, the Club, League, the morning parcel, the tree), cuts the chores, and builds a
world that lives on its own.

## Principles (from the owner's answers)

- Stories the owner watches unfold, built from their habits and from a real world. Not invented characters writing
  to the owner, and nothing that asks something of the owner every day.
- Things run on their own: staff do the work, buildings take time and money, news finds the owner.
- The owner's own players are their habits. Real players come in on loan or, from the academy, compete for places.
- Every match is watched as a full live match, played from the state at 4 am.
- Football takes 10 to 20 minutes a day, almost none of it on management chores.

## Anti-goals

- A result shown anywhere before the owner has watched that match.
- Lines written for the wrong result (the 30 Nov "Beating Newcastle again" after a loss).
- Past matches changed by new rules.
- Missing or late data quietly sinking a match.
- Daily chores that exist only to be done.

## The four parts, in order

Each part gets its own design, branch and pull request, and is checked on the owner's phone before the next starts.
One review at the end of each part (owner's standing preference).

1. **Fixes and how matches reach the owner.** Matches wait until watched; replays and the catch-up reel go; one
   rule hides results until watched; Power counts records and volume and a data gap is never punished; draws can
   happen; the known bugs. Design: `2026-12-05-football-revamp-part1-design.md`.
2. **Squad and club running.** A squad of about 24 (4 per habit unit) with a Power reserve; the picked player takes
   his unit's chances; the Desk and packs cut; scouts as staff with standing assignments, faster on strong habit
   days; one loan system (loans in, 7 days, can be the best player; reserves and youngsters loaned out; mentoring
   with a named pairing and the mentor's comments); talks in three rounds of accept, push or walk away; Congress by
   vote only; staff run the automatic systems; money pays for buildings that take time; the video room makes the
   opponent report; the academy grows on its own, with habit youngsters and signed real prospects who compete for
   first-team places; international duty as story only; the in-match call shaped by tactic and plan; projects in the
   Ground; the album fills itself; dead tree techs rewritten; World 1 code deleted.
3. **The living world.** Real managers and 3–4 key players for each of the 128 clubs, from Wikipedia, seeded once;
   every match simulated with scorers, form, injuries, sackings, deadline days; players age a year every 2 seasons;
   retirements replaced by real youth (from 15) then invented ones; managers only from a real pool; a storyteller
   that ranks what touches Brabo; a World section (Tonight, Club, World, League, Story) with a daily front page and a
   round-up every 3 days; every club's own fixtures and results; an "Around the world" parcel item and a tab badge;
   awards with habits against real players; the final day ticker; giant-killers; a nemesis; big clubs bidding for
   habits; ex-players and loaned-out players facing Brabo; old exercises' careers; a season with several storylines.
4. **Stories from the habits.** Habit storylines from real data; the dressing-room group chat (players, staff,
   mentors); captain and leaders; club legends and testimonials; eras; rivalries with memory; Old Selves founded on
   the 1st with news, joining at the season's turn.

Bug fixes apply at once. The squad and Power rule changes start with season 2 (season 1 is on day 17 of 28 on
5 Dec, so season 2 starts about 16 Dec).
