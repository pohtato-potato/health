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
