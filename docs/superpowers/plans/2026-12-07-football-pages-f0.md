# Football pages F0: foundations

**Goal:** the shared parts every board-12 page needs, with no page redesigned yet. F1 to F4 get their own plans once these
interfaces exist.

**Spec:** the approved football pages spec, 7 Dec 2026 (kept outside the repo); section numbers below are its own.

**Start:** after `claude/storymaster` is merged. Branch `claude/football-pages-f0` from `origin/main`, with 94ce8ad and
this plan's commit cherry-picked in. Task 6 needs the storymaster code; tasks 1 to 5 do not.

## Global constraints
- Public repo: no personal data in code, tests or commits. Tests use round made-up numbers.
- Text 14 px and up, targets 44 px and up, no sideways scroll at 340 px. No text on a face. No eyebrow labels, no
  side-stripe borders. No reduced-motion variant.
- New CSS only in `src/styles/fb-b12.css`, every class prefixed `b12-`. A rule on a figure sets
  `font-family: var(--figure)`.
- Never show an unwatched Brabo result.
- Tests first. Done: `TZ=UTC npm test`, `npm run typecheck` and `npm run build` clean; committed; not pushed. Commits end
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review focus
1. A club colour pair on which text falls under 4.5:1 (task 1 tests all clubs).
2. A name inside a button becoming a link inside a button (task 3).
3. An eleven with an odd shape: no keeper, six defenders, fewer than eleven (task 2).
4. A `fill` reaching Brabo's squad, results or odds, or an old backup or pack failing to load (task 6).
5. A manager or sacked person's link opening "Player not found" (task 3).

## Task 1: colours and small parts
Create `src/football/look/colours.ts`, `src/screens/football/b12/Parts.tsx`, `src/styles/fb-b12.css` (imported where the
other football styles are). Test `tests/football/b12-colours.test.ts`, `b12-parts.test.tsx`.

- `kitOf(id: string): { k: string; t: string; i: string }`: main, trim, and text colour. Brabo (`OWN` or `'brabo'`)
  `#ff8a1f`, `#7b4fd6`. Others `clubById(id).colours[0]`, `[1]`; a missing or malformed colour gives `#3a3f5c`, `#ffffff`.
  An unknown id does not throw. `i` is `#ffffff` or `#000000`, whichever contrasts more with `k`.
- `contrast(a, b): number` (WCAG). Test: at least 4.5 for `k` and `i` on every club in `WORLD_CLUBS`.
- `kitVars(id)`: style object `--k`, `--t`, `--i`.
- `markBand(n)`: `gr` from 9, `gd` from 7, `ok` from 6, else `pr`. `ratingBand(n)`: `gr` from 82, `gd` from 78, else `ok`.
  Colours gr `#3fbf7f`, gd `#9ed36a`, ok `#f2c46d`, pr `#e5484d`.
- Components, values from board 12's CSS: `CrestPlate({ id, size: 30|46|58|84 })` using `clubCrestHtml`; `Shirt({ id,
  num?, size, colour? })`; `ResultChip({ r })` (W `#3fbf7f`, D `#9aa0b4`, L `#e5484d`, text `#0d0f20` on all, the letter
  shown and the word as its label); `BandKey({ kind: 'mark' | 'rating' })`; `NameSlab({ id, first?, last, children })`.
- `Arrive({ children })`: children rise 10 px and fade once on mount, 0.45 s `cubic-bezier(.16,1,.3,1)`, 60 ms apart,
  index capped at 8. Must end visible if the animation never runs.

## Task 2: shirt numbers, the pitch and club patterns
Create `src/football/look/numbers.ts`, `lineup.ts`, `patterns.ts`, `src/screens/football/b12/Pitch.tsx`. Tests for each.

- `shirtNumbers(people: Pick<Person, 'id' | 'position'>[]): Map<string, number>`: all of one club's players, sorted GK,
  DF, MF, FW then id in natural order (`p:ars:2` before `p:ars:10`). The first keeper gets 1; everyone else takes 2 up,
  a second keeper included. Input order, the current eleven and form must not change the result. A signing or a sale may
  move numbers; that is accepted, as nothing is stored.
- `lineup(xi): { id: string; x: number; y: number }[]` on a 68 × 105 pitch, own goal at the bottom: GK y 94, DF 74,
  MF 46, FW 20; a line of n sits at `x = 68 × (j + 1) / (n + 1)`. No position counts as MF. A line of more than five
  splits into two rows, 12 apart. Never throws on any size from 0 to 11.
- `Pitch({ players?: { id, x, y, num, name, star? }[], club, zone?: Position })`: port `pitch()` and the marks from the
  board-12 builder; names at 14 px on screen at 340 px wide, surnames only, on dark plates that do not overlap with five
  in a line (alternate the plate's height). `zone` lights one band and is labelled in words.
- `PATTERNS: Record<string, 'plain' | 'stripes' | 'hoops' | 'halves' | 'sash' | 'sleeves' | 'band'>` for every club in
  divisions 1 to 8, from the clubs' traditional home shirts; `patternOf(id)` falls back to `plain`;
  `patternCss(id)` gives a background from `--k` and `--t`. Hand-written file, not `world.json` (which is generated).
  Report every club you were unsure of.

## Task 3: links
Create `src/screens/football/b12/NameLink.tsx`, `src/football/look/linkText.ts`. Modify `world/WdPerson.tsx` (stop
refusing managers and sacked people: a plain page until F2), then the name surfaces. Tests `b12-links.test.tsx`.

- `hrefFor({ kind: 'club' | 'person' | 'habit', id })`: `#/football/club-page?id=`, `#/football/world/person?id=`,
  `#/football/player?id=`; ids encoded; `'brabo'` becomes `OWN`.
- `NameLink({ kind, id, children, className? })`: a plain anchor that keeps the text's own colour, underlined.
- `linkText(text, subjects: { kind, id, name }[]): ReactNode[]`: longest names first, whole words, each subject's first
  match only, never inside another match. Names with accents, hyphens and apostrophes work.
- Surfaces: a search of `src/screens` comes first; the report lists every place found and what was done. Rules: a row or
  button already opening that page stays; a name inside a button that does something else moves out of it; staff and
  invented speakers stay plain; nothing under `match/` (the live match) changes.
- Not in this task: the twelve pages F1 to F4 rebuild.

## Task 4: portraits
Create `src/football/look/portraits.ts`, `src/screens/football/b12/Portrait.tsx`; art in `public/art/portraits/`. Test.

- `slugOf(name)`: lower-case ASCII with hyphens; ø o, ł l, đ d, ı i, ß ss, æ ae, œ oe, ð d, þ th. `Mikel Arteta` gives
  `mikel-arteta`, `Martin Ødegaard` `martin-odegaard`.
- Art id `fb-portrait-<slug>` in the existing art manifest (`src/art/manifest`): follow how its entries are made.
- `Portrait({ name, club, manager?, num?, className })`: the painting through `Painting`, lazily; with none, a manager's
  club crest (84) or a player's shirt, on the club's colour. Never a broken image.
- Ship the two already painted of people still in the list, as 512 × 640 WebP. The rest arrive in their own commits.

## Task 5: DESIGN.md
A "Football pages (board 12)" section: the colour key and that it holds on these pages only, the parts above, crest
plates, links, the arrival and its place beside the Three Moments Rule. Last, after tasks 1 to 4.

## Task 6: the storymaster's open fields (spec 2.11)
Modify `src/football/master/pack.ts`, `apply.ts`, `state.ts`, `importPack.ts`; create `src/football/master/fills.ts`.
Tests `tests/football/master-fill.test.ts`. The pack-format document and `check_pack.py` live outside the repo: the
orchestrator updates them to match.

- Move: `{ type: 'fill'; field: FillField; subject: string; value: string; detail?: string }`, `FillField = 'award' |
  'quote' | 'number' | 'assists' | 'past' | 'trip' | 'stars' | 'line'`.

| field | subject | value | detail |
|---|---|---|---|
| `award` | `month:YYYY-MM:<kind>` or `season:N:<kind>`, kind `player`, `boot`, `young`, `manager`, `goal` | winner's name | why, one line |
| `quote` | manager's name | the quote | |
| `number` | real player's name | 1 to 99 | |
| `assists` | real player's name | 0 to 99 | |
| `past` | real player's or manager's name | earlier club | years |
| `trip` | `s1`, `s2`, `s3` | return date, YYYY-MM-DD | |
| `stars` | a find's person name | 1 to 5 | |
| `line` | club id | the words | |

- `subject` up to 200 characters, `value` and `detail` up to 2,000. Any other field, or a bad value, refuses the pack.
- `OPTIONAL` must gain `detail`. Refusals never quote the pack.
- Applying it on its day writes `MasterState.fills: { field, subject, value, detail?, on, chapter }[]` (optional in old
  saves; read as empty). Same field and subject: the newer replaces; `past` appends. At most 500, oldest dropped.
- `fillFor(save, field, subject)`, `fillsFor(...)`: the only way pages read them. A fill never reaches `fbPeople`,
  `fbMatches`, ratings, odds or talks. Subjects that name a Brabo habit player, or are Brabo, are skipped and logged.
- Undo drops the chapter's queued fills; fills already applied stay, as with other moves.
- Tests: each field good and bad; an old save and an old pack load; a fill changes nothing but `master`.

## Order
Tasks 1 and 4 (`slugOf` and art only) can run together; then 2 and 3; then the rest of 4, with 6; then 5.
