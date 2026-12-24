# Package 1: new look, Today and logging (short plan)

Design: board5 (read only). Briefs: ship/rules.md, ship/1-Today.md, DECISIONS.md.

## Shared look (first commit, `src/look/`)
- `Light.tsx` + `light.ts`: the Glow shader, always moving, still under reduced motion.
- `Dial.tsx`: the glowing rings, with an SVG drawing underneath when WebGL is missing.
- `Page.tsx`: `LookPage` (light, page top, the light follows the section in view) and `Field` (a section with its own colour and a sticky name).
- `look.css`: colours, DM Sans, buttons, tiles, the hold bar, the tab bar.
- `ui/Sheet`: `page` draws a sheet as a full page, so every existing `openSheet` call keeps working.

Train, You and Walk use it by wrapping a page in `LookPage` and `Field`.

## Then, one commit each
Today, steps ring, Food, More logs, Drinks, Night out, Free meal, Waist, Morning log and Dawn, Close the day and Good night.

## Invariants
- No stored data shape changes. Pages call the same `db/actions` as before.
- `src/football` and `src/screens/football` are not edited. A test proves `liveNightFor` gives the same numbers.
- Real app values (targets, DRINKS, FREE_MEAL_SIZES, OUT_SIZES), not the board's samples.
