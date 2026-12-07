# The Storymaster: design

6 Dec 2026. Decisions behind it: `Football shared/decisions/DECISIONS.md`, "The storymaster", rounds 1 to 3.
Marked **(owner)** where the owner decided, **(Claude)** where Claude made the call.

## Why
The owner wants a living football world with stories they are not part of. The engine makes results and lines from
fixed banks, so after a few weeks it repeats itself. A storymaster (a game master) reads the world every week, sees
what is going well and what is stale, and changes the script: lore, rivalries, timed events, other clubs' results,
new characters. The owner already exports a backup weekly for the AI health coach; the same file feeds the storymaster.

## Goals
- A weekly Claude session that reads the newest backup and writes a **story pack**, which the app imports with one
  tap and applies **without review and without spoilers** (owner).
- **Full freedom** over the world around Brabo, including other clubs' matches and scores (owner).
- A **session zero**, like D&D: owner and storymaster agree tone, themes and limits, then the storymaster reads all
  history and writes the opening (owner).
- Runs **weekly and on big moments**; the app notices a big moment and offers to send the backup (owner).
- A **chronicle** in the Story tab, and the week's headline leads the World front page (owner).
- A **wishlist** for moves the app cannot do yet, which becomes the brief for the next build (owner, approach B).

## Non-goals and anti-goals
- **Never** changes Brabo United's own results; they stay earned by habits (owner).
- **Never** touches health data; a pack can only write football state, by construction (Claude).
- Packs never carry code (owner, approach B rejected C).
- Failure even if it works: the owner sees plot before it happens; a pack silently breaks the world with no way back;
  the story contradicts the stored results (a "4–0" in the news for a match stored as 1–1).

## Approaches (chosen: B)
- A. Fixed list of moves the app understands. Safe; anything new waits for a build.
- **B. A + a wishlist + a hidden notebook travelling in the pack and the backup.** Safe, and the world grows where the
  story wants. Chosen by the owner.
- C. Packs that define their own event types as scripts. Most freedom; a security risk and the easiest way to break
  the world. Rejected.

## How it works

### The storymaster's workspace (Claude)
`Downloads\claude code\Storymaster\`, opened as a Claude Code session: `CLAUDE.md` (role and rules), `session-zero.md`,
`pack-format.md`, `check_pack.py` (the same checks the app runs), `rules.md` (written in session zero),
`notebook/` (its private plans), `packs/` (the packs it writes). It reads backups in place from `Download dump`;
nothing from them is copied or committed.

### The story pack (Claude)
One JSON file, `{app:'health', kind:'storypack', version:1, chapter, writtenAt, basedOn, notebook, lore, events,
chronicle, front, chat, wishlist}`. Full field list in `Storymaster/pack-format.md`. Moves in version 1, each one a
thing the engine already does, so nothing new has to be simulated:

| Move | What it does | Hooks into |
|---|---|---|
| `score` | Fixes the score of a future match between two other clubs | `otherResult()` in play.ts, after the score, before `worldMatch()` (scorers stay consistent) |
| `injury` | A named player of another club misses N days | the medDays/physio path |
| `sack`, `hire` | A manager leaves or arrives at another club | `managerCheck()` in world/market.ts, as Story rows |
| `transfer`, `loan` | Moves a player between two other clubs, on or off window days | world/market.ts, world/loans.ts |
| `form` | Nudges another club's strength for N days (a takeover, a crisis) | the rating used by `xiStrength` |
| `rival` | Starts or deepens a rivalry, Brabo's or two other clubs' | rivals.ts |
| `storyline` | Opens, advances or closes a storyline | `save.part4.lines` |
| `news` | A story on a date (front page, round-up, press) | fbNews / fbStories |
| `chat` | A dressing-room line on a date, spoken by a habit-player | fbChat |
| `lore` | A fact about a club or person the generators may quote | new `save.master.lore` |

Every move carries `on` (a date). Moves for a future date wait in a queue and apply in `foldNight` on that day, before
`playDay`. Rules the app enforces (Claude): no move may name a Brabo match or change Brabo's own squad (offers, news,
rivalries and the world around Brabo are fine); `score` only for matches not yet played; ids must exist in the world.

### Import, safety and undo (owner: a + a; details Claude)
- Settings → **Import a story pack**. The app checks the whole pack first; a pack with any format error is refused
  whole, with the reason (so the owner can ask the storymaster to fix it). A move that fails later (its match was
  already played, its player moved) is skipped and logged in the pack record, which goes back in the next backup for
  the storymaster to read.
- Before applying, the app saves a snapshot of every football table and the save. **Undo the last chapter** in Settings
  for 7 days restores that snapshot; days played since are replayed by `playDue` from the same seeds and the owner's
  habit data, without the pack. Health tables are never part of the snapshot, and Brabo's own played matches
  (fbMatches) are kept as they are, so an undo never changes a result the owner watched (Claude).
- New state: `save.master` `{chapter, notebook, lore, queue, wishlist, log, bigMoment, packs}` inside fbSave, so it is
  in every backup already; one new table `fbSnapshots` for undo (excluded from backups).

### Big moments (owner: a)
`foldNight` marks a big moment: a title or promotion or relegation clinched, a manager of the top five divisions
sacked, Brabo 10 unbeaten or losing 5 in a row, a cup final played. Football home then shows one card: "Big moment:
send this to the storymaster", which shares the backup file. It goes once the owner shares or dismisses it.

### Chronicle and front page (owner: a + b)
`/football/story/chronicle`: chapters newest first, each a title and opening paragraph; big events as their own page.
In the week a chapter lands, its headline is the World front page's lead. No spoilers: only what has happened is shown;
queued moves and the notebook never render.

### Session zero (owner)
A conversation in the Storymaster workspace (`session-zero.md`): tone, themes, lines and veils, real people, the
owner's week in the story, pace, surprises, recurring cast, the chronicle's voice, wishes. Answers go to `rules.md`.
Then it reads all history and writes chapter 1, "The story so far". Session zero can run before the app can import;
its pack waits in `packs/` until the import ships.

## Constraints
- Text 14px and up; the chronicle follows board 12's look once picked.
- Backups stay out of every repo; tests use round made-up numbers.
- One branch from main for the app side; one whole-branch review at the end.

## Left to the builder
Exact field validation messages, where the import button sits in Settings, the chronicle page's layout within the
Story tab's style, the snapshot's storage format.
