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

- Dates are `YYYY-MM-DD`, the app's day (the day starts at 4 am). `on` must be today or later; a move whose day has
  already been played is skipped and logged.
- Club ids are the ids in `world.json` (`sev`, `rafc`, `rbl`, `ct-por`…); Brabo is `brabo`. People are named exactly
  as in the world (`"Joey Veerman"`).
- `chronicle.pages` are big-event pages shown on their own date. `front` leads the World front page on its date.

## Moves (`events[].move`)

| type | fields | notes |
|---|---|---|
| `score` | `home`, `away`, `comp` (`league`, `cup`, `friendly`), `score` [h, a] | other clubs only; a future match that exists |
| `injury` | `person`, `club`, `days` (1–200), `what` | not a Brabo player |
| `sack` | `club`, `why` | not Brabo |
| `hire` | `club`, `person`, `from` (club id or `"free"`) | new names allowed as invented managers |
| `transfer` | `person`, `from`, `to`, `fee` (millions) | between other clubs |
| `loan` | `person`, `from`, `to`, `until` (date) | between other clubs |
| `form` | `club`, `delta` (−10 to +10), `days` (1–120), `why` | a takeover, a crisis, a new manager bounce |
| `rival` | `a`, `b`, `why` | may include `brabo` |
| `storyline` | `id`, `action` (`open`, `advance`, `close`), `title`, `text`, `clubs`, `people` | |
| `news` | `where` (`front`, `roundup`, `press`, `club`), `headline`, `text`, `clubs`, `people` | |
| `chat` | `speaker` (a habit-player's name as in the dressing room), `text` | one line on that date |

Never: a move that names a Brabo match, changes Brabo's squad, or touches anything outside football. Anything not in
this table goes in `wishlist`.
