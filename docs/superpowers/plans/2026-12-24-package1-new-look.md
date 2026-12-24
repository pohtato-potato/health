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

## Decisions

### Owner's calls (from the briefs)
- Glow light, always moving; DM Sans; blue and green for good; five sleep words; hold to tick.
- What board 5 leaves off Today stays off; Due now is right as built; the older parts are redrawn.

### Claude's calls (change any of them)
- Off Today: the painting scene, the "Next" moment card with its one-tap protein add, the voice line and drawer,
  the food search box (search is in Add food) and the up-next log buckets.
- Due now lists health imports waiting for review, but not the data checkup.
- The five words are stored as the 1 to 5 the app already keeps. No stored data shape changed.
- Morning log, Dawn, Close the day and Good night are redrawn to board 5. Pop-ups show one at a time, and one
  with Undo goes first.
- Still in the old sheet style: Add food, Create a food, Quick kcal, From the label, Checklist edit.
- The board's "Rest day today" switch and watch scores are left out: nothing stores them, and no data shape
  changes without the owner's word.
- Components no longer used by Today were left in place, with their tests.
