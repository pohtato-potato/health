# Story pack format, version 1

One JSON file per chapter: `packs/story-pack-YYYY-MM-DD.json`. Check it with `python -I check_pack.py <file>
[backup.json]` before telling the owner (with a backup, it also checks that matches are still unplayed).
The app runs the same checks on import and refuses a pack with any format error. Design: `Football shared/
2026-12-06-storymaster-design.md`. Until the app's import ships, packs wait in `packs/`.

```json
{
  "app": "health", "kind": "storypack", "version": 1,
  "chapter": 1,
  "writtenAt": "2026-12-07",
  "basedOn": "<the backup's exportedAt>",
  "notebook": "Private plans. Never shown in the app; travels back in the next backup.",
  "chronicle": { "title": "The story so far", "opening": "One or two paragraphs.",
                 "pages": [ { "on": "2026-12-12", "title": "…", "text": "…" } ] },
  "front":    { "on": "2026-12-07", "headline": "…", "text": "…", "clubs": ["sev"] },
  "lore":     [ { "id": "lore-antwerp-debt", "clubs": ["rafc"], "people": [], "text": "…" } ],
  "events":   [ { "id": "e1", "on": "2026-12-09", "move": { "type": "score", "home": "sev", "away": "rafc", "comp": "league", "score": [0, 3] } } ],
  "wishlist": [ { "want": "A winter cup for the top four", "why": "…" } ]
}
```

- Dates are real `YYYY-MM-DD` dates, the app's day (the day starts at 4 am). Every `on` must be after the backup's last
  played day; the app refuses the whole pack otherwise. A move that fails later (its match already played, its player
  moved) is skipped and logged.
- Limits: names and ids up to 200 characters, texts up to 2,000, the notebook up to 20,000; at most 200 events;
  `clubs` and `people` are lists of strings. A pack outside them is refused whole.
- Refusal messages give the place and the field, never the value, so the owner sees no plot. Fix by position.
- Club ids are the ids in `world.json` (`sev`, `rafc`, `rbl`, `ct-por`…); Brabo is `brabo` (the app's own id, `bra`, also works). People are named exactly
  as in the world (`"Joey Veerman"`).
- `chronicle.pages` are big-event pages shown on their own date. `front` leads the World front page on its date.

## Moves (`events[].move`)

| type | fields | notes |
|---|---|---|
| `score` | `home`, `away`, `comp` (`league`, `cup`, `friendly`), `score` [h, a] | other clubs only; a future match that exists; `cup` also covers play-offs |
| `injury` | `person`, `club`, `days` (1–200), `what` | not a Brabo player, nor one of Brabo's out on loan; counts matches missed in v1 |
| `sack` | `club`, `why` | not Brabo |
| `hire` | `club`, `person`, `from` (club id or `"free"`) | new names allowed as invented managers |
| `transfer` | `person`, `from`, `to`, `fee` (millions) | between other clubs |
| `loan` | `person`, `from`, `to`, `until` (date) | between other clubs |
| `form` | `club`, `delta` (−10 to +10), `days` (1–120), `why` | a takeover, a crisis, a new manager bounce; never counts in Brabo's own matches |
| `rival` | `a`, `b`, `why` | may include `brabo` |
| `storyline` | `id`, `action` (`open`, `advance`, `close`), `title`, `text`, `clubs`, `people` | |
| `news` | `where` (`front`, `roundup`, `press`, `club`), `headline`, `text`, `clubs`, `people` | |
| `chat` | `speaker` (a habit-player's name as in the dressing room), `text` | one line on that date |
| `fill` | `field`, `subject`, `value`, optional `detail` | puts words on a page; see Fills below |

Never: a move that names a Brabo match, changes Brabo's squad, or touches anything outside football. Anything not in
this table goes in `wishlist`.

## What the app does with each move in version 1 (so plans match reality)
- `rival`, `storyline` and `lore` are kept in the story's own record and shown in the chronicle and news; the engine's
  own rivalry table, season storylines and line generators do not read them yet (on the wishlist).
- `hire.from` is recorded but not acted on; `chat.speaker` is not checked against the dressing room.
- Injuries and transfers at the club Brabo play next are allowed: they change the team Brabo face, as in real football.

## Undo
The owner can undo the last chapter for 7 days. Undo removes what the chapter has not played yet (queued moves, its
pages, headlines, form, rivalries, storylines, lore) and puts the notebook and wishlist back. What already happened
stays. Read the backup's `master.log` and `master.chapter` to see what is in.

## Fills (`fill` moves)
A `fill` only puts words on a page. It never touches results, squads, ratings, odds, talks or any health table. `value` is
always a string; numbers are whole numbers written as plain digits ("9", not "09", "9.0" or " 9"). Dates and months must be
real ones. `subject` is up to 200 characters; `value` and `detail` up to 2,000. `detail` is allowed on `award` and `past`
only. Any other field, or a bad value, refuses the whole pack (the message names the place and the rule, never the text).

| field | subject | value | detail |
|---|---|---|---|
| `award` | `month:YYYY-MM:<kind>` or `season:N:<kind>` (N 1 to 999); kind `player`, `boot`, `young`, `manager`, `goal` | the winner's name (anyone, Brabo's players included) | why, one line |
| `quote` | a manager's name | the quote | not allowed |
| `number` | a real player's name | 1 to 99 | not allowed |
| `assists` | a real player's name | 0 to 99 | not allowed |
| `past` | a real player's or manager's name | an earlier club | the years |
| `trip` | `s1`, `s2` or `s3` | the return date, YYYY-MM-DD | not allowed |
| `stars` | a find's person name | 1 to 5 | not allowed |
| `line` | a club id (not Brabo) | the words | not allowed |

- `goal` is a pack-only award kind; the app's own awards do not use it.
- Names match exactly. On its day, a person who is not found (a `quote` needs a manager; `number`, `assists` and `stars`
  a player; `past` a player or manager) is skipped and logged. A `quote`, `number`, `assists`, `past` or `stars` subject
  that is one of Brabo's habit players (or a former one) is skipped and logged; a `line` for Brabo is refused by the
  check and skipped by the app. The log says why, never the words.
- A fill is keyed by field and subject (for `award`, the whole subject string). A newer fill for the same key replaces
  the older; `past` appends, at most 20 per person (the oldest drop). The app keeps at most 500 fills.
- Pages show a fill only once its day is played. Undo drops a chapter's fills that are still queued; those already
  applied stay, like any other move. The backup's `master.fills` carries them.
