---
name: Health
description: A one-person tracker for food, steps, sleep, training and body, with a football club that plays on the day's habits. Art-led: the painting leads each page and the status lives in the picture.
colors:
  ground: "#0e1020"
  ground-deep: "#080a17"
  surface: "#171b36"
  text: "#ede6da"
  quiet: "#aeabbd"
  dim: "#8e8ba6"
  kcal: "#e98a5b"
  protein: "#b7a6f0"
  steps: "#8fc9b0"
  sleep: "#8fb6c9"
  gold: "#f2c46d"
  axis-pace: "#8fdcb6"
  axis-power: "#ff9a76"
  axis-fuel: "#c2b2ff"
  axis-rest: "#93c3dc"
  axis-routine: "#f4aedb"
  axis-shape: "#d9e8f3"
  result-win: "#ff9a4d"
  result-draw: "#c4c1cf"
  result-loss: "#e79a9a"
  workout-h1: "#c2408f"
  workout-h2: "#4150d4"
  workout-g1: "#17847e"
  workout-g2: "#b8862b"
  workout-h1-text: "#cc5ea2"
  workout-h2-text: "#7580e0"
  workout-g1-text: "#2d9792"
  workout-g2-text: "#b8862b"
  tier-first-light: "#8e8ba6"
  tier-clean: "#6fe0b0"
  tier-even: "#7fc4f0"
  tier-plated: "#d9e2ec"
  crest-ground-top: "#0d1426"
  crest-ground-bottom: "#070a13"
typography:
  figure:
    fontFamily: "Big Shoulders Display, Barlow Condensed, system-ui, sans-serif"
    fontWeight: 800
    fontFeature: "tabular-nums lining-nums"
    letterSpacing: "0.01em"
  title:
    fontFamily: "Fraunces Variable, Georgia, serif"
    fontWeight: 400
  body:
    fontFamily: "Atkinson Hyperlegible Next, Atkinson Hyperlegible, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
  label:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 700
rounded:
  frame: "20px"
  field-foot: "26px"
  call-frame: "22px"
  slab: "16px"
  crest-plate: "14px"
  crest-plate-small: "10px"
  pill: "999px"
spacing:
  page-x: "22px"
  page-x-football: "16px"
  gap: "14px"
---

# Health: the design system

Written from the shipped art-led redesign (branch `feat/art-redesign`, 3 Dec 2026), not from the plan. Where a page and this file disagree, check the code, then fix whichever is wrong. It replaces the November rule book (aurora-led heroes, drawn stadium and poster heroes, filled colour panels everywhere).

## Overview

**Creative North Star: "The painting leads."**

One person, on a phone in dark mode, with low vision. Each main page opens on its painting, edge to edge, running up behind the status bar and fading at its foot into one plain dark ground. The page's key status sits in the picture, not in a card under it: the rings and numbers on Today, the crests and the chance on Tonight, the colour of the next workout on Train. Below the painting the page is plain: Fraunces section titles, Big Shoulders figures in their inks, Atkinson text. There are no card boxes unless the section is a control or a grouped record. Art appears again only where a section has a picture of its own, and then it is framed.

Key characteristics:
- One ground (`#0e1020`) under everything; no purple aurora behind pages that were redesigned.
- Status lives in the picture: Today's painting gains colour per closed ring; Tonight's away end glows with the chance; Train's field is the workout's colour.
- Big figures carry the answer; words are short and 14 px or more.
- Colour is never the only cue: each colour sits beside a word or a number.
- Energy goes into three moments only (a ring closing, the live match, a goal). Everything else is still.

## Colors

One dark ground, one cream text, and inks that each keep one meaning on every screen.

### Neutrals
- **Ground** (`#0e1020`, `--ink`): the page. `--surface #171b36` for controls and grouped records.
- **Text** `#ede6da`; **quiet** `#aeabbd`; **dim** `#8e8ba6`. Small text sits on text or quiet, not dim.

### Metric inks (never change meaning, on any theme)
| Ink | Value | Means |
|---|---|---|
| Calories | `#e98a5b` | food, the calorie ring |
| Protein | `#b7a6f0` | protein ring and figures |
| Steps | `#8fc9b0` | steps, walking |
| Sleep | `#8fb6c9` | sleep |

A figure takes its metric's ink. Protein and sleep have no page of their own.

### Axis inks (`AXIS_INK`, `src/ui/inks.ts`)
Pace `#8fdcb6`, Power `#ff9a76`, Fuel `#c2b2ff`, Rest `#93c3dc`, Routine `#f4aedb`, Shape `#d9e8f3`. Every axis figure and word wears its axis ink wherever it appears (Tonight's six tiles, the call's three slabs). A value on a 1–20 or 0–100 scale uses the five-step value scale (`VALUE_INK`: gold, green, blue, coral, slate), always beside the number.

### Result inks (`RESULT_INK`, mirrored as `--res-*`)
Win is Brabo orange `#ff9a4d` (the home shirt, `BRABO_INK`), draw is pearl `#c4c1cf`, loss is rose `#e79a9a`. Each result also carries its word (Won, Drew, Lost). On the chance bar the loss part takes the opponent's own first non-grey club colour, brightened (`rivalInk`), because the words and percentages carry the meaning.

### Workout fills (`--wk-*`, mirrored in `WORKOUT_INK`)
Fill colours for colour fields. Home sessions take night hues, gym sessions earth hues. None reuses a metric ink. The app's session ids are A, B, G1 and G2; **A and B are shown as H1 and H2** (`WORKOUT_NAME`; `workoutKey` accepts both).

| Workout (id) | Fill | Text on the fill | Text on the dark page |
|---|---|---|---|
| H1 (A) | `#c2408f` magenta | `#ffffff` | `#cc5ea2` |
| H2 (B) | `#4150d4` ultramarine | `#ffffff` | `#7580e0` |
| G1 | `#17847e` teal | `#ffffff` | `#2d9792` |
| G2 | `#b8862b` ochre | `#0e1020` | `#b8862b` |

Text on a fill uses the `-on` colour; a workout's colour used as text on the page uses the `-text` variant. All pairs are at least 4.5:1 (guarded in `tests/design-tokens.test.ts`, which also checks that `src/styles/tokens.css` mirrors `src/ui/inks.ts`).

### Card tiers
Quiet inks, always beside the tier's word: First light `#8e8ba6`, Clean `#6fe0b0`, Even `#7fc4f0`, Plated `#d9e2ec`.

### Gold
`#f2c46d` is for **records and the perfect day only**. A "try more" hint is cream; a "top of the table" tag is Brabo orange.

### Crest ground
`--crest-ground`: `linear-gradient(#0d1426, #070a13)`, the near-black plate for any crest off a painting (see Crests).

### Named rules
**The Contrast Rule.** Text is at least 4.5:1, measured on the painting at its darkest crop for text over a painting, and on the page for text on the page. Where a painting cannot guarantee it, the text gets a scrim or a dark plate behind it.
**The Never-Alone Rule.** Colour is a second cue. A ring, bar, chip or figure in an ink also has its name or its number.
**The One-Meaning Rule.** An ink keeps its meaning across the app (apricot is calories, orange is Brabo and a win, gold is a record). A hue may differ between Football's door families and the rest of the app, never on one page.

## Typography

**Figures:** Big Shoulders Display (700–800), through `--figure` and the `.fig` class.
**Titles:** Fraunces, through `--serif`.
**Text:** Atkinson Hyperlegible Next, through `--sans`.
All three are self-hosted (`@fontsource` packages, imported in `src/main.tsx`); no CDN. Each face is one token, so a swap is a one-line change.

**Character:** tall condensed figures read from far off and suit a port-city club; Fraunces is the quiet voice for titles; Atkinson is the legible text.

### Hierarchy (as shipped)
- **Figure** (800, tabular lining numerals, 0.01em): scores, the chance, ring numbers, plate weights, counts, minutes, expected points. Today's four numbers are 40 px (34 px under 360 px wide); the call's slabs 44 px ("Safe" 32 px); the goal's score 112 px; the score bug 30 px (44 px when big).
- **Title** (Fraunces 400): page and section titles (Today's heading 34 px), workout names (H1…), the call's question (600, 23 px). Train's field shows the next workout's name at 112 px, 46 px when long.
- **Body** (Atkinson 400, **15 px**): everything else.
- **Label** (Atkinson 700, 14 px): small labels, chips, buttons.
- **Minimum 14 px** for any text, except the tab labels, which keep the app's own size (`--text-body: 15px`, `--text-min: 14px`).

### Named rules
**The Figure Guard Rule.** A page rule must not override `.fig`. Older rules set a family on a bare `b` (such as `.td-num b`) and outrank the single-class `.fig` rule, which once turned figures back into Fraunces. Any rule that targets a figure sets `font-family: var(--figure)`, or a later, more specific `.fig` rule restores it (the last rule in `today-art.css` does this for the page). `tests/today-art.test.tsx` and `tests/train-art.test.tsx` fail on a `.fig` rule with another family.
**The Small Line Rule.** A small line sits under its title, never above it.

## Layout

A phone column, 22 px side padding (Football pages 16 px), 14 px gaps. The four tabs (Today, Train, Walk, You) sit in a tab bar; Football has its own four words across the top (Tonight, Club, League, Story). Nothing fixed to the bottom may cover content; every target is at least 44 px; no sideways scroll. Check at 360 × 745 and 340 × 700 with realistic data.

### Scene (the lead painting)
`Scene` (`src/ui/Scene.tsx`, `src/styles/scene.css`): the page's painting, edge to edge, pulled up behind the status bar by the page's own top padding. Props: `painting` (an id from the art manifest), `focal` (object-position), `height`, `grade` (a static CSS filter), `scrim`.
- A fade into the page ground at the foot is always on (the bottom 45%, to `--ink`).
- `scrim` adds a darker gradient only where text sits.
- Text over a painting lives in `.scene-body`, with its own dark fade or text-shadow.
- A missing or failed image leaves the plain ground, never a broken icon.
- Today's Scene is the Walk painting for where you are, by day or night. Today's grade for 0 to 4 closed rings: `saturate(.45) brightness(.88)`, then .6, .75, .9, and 1.1 at four; the perfect day's moment goes to `saturate(1.15) brightness(1.08) sepia(.32)` and settles to the four-closed grade (`sceneGrade.ts`).
- Tonight's hero is the opponent's ground painting (480–560 px tall) behind the sub-tabs, with a shade behind the sub-tabs, both crests in its night sky, and the chance as one big figure.
- Train has no painting: its field is the next workout's colour (see Components).

### Frame (a picture of its own)
`Frame`: rounded 20 px, with a dark fade (`rgba(6,5,14,.9)`) only behind the caption, and an optional crest. Use it for last night's full-time painting, Tonight's ground strip, an On this day postcard, the six axis tiles, trophy tiles and the academy picture. A failed image leaves an empty frame with a hairline.

### Rhythm
Below the Scene the page is one plain ground. Sections have a Fraunces title; space separates them, not boxes. Exercise rows and other things you tap repeatedly stay plain, with no art inside them.

## Elevation & Depth

Flat. Depth comes from the painting and its fade, not from shadows. Text over a painting uses a soft dark text-shadow or a scrim. Glows appear only inside a moment (a ring's flare, the goal's light).

## Shapes

Rounded 20 px frames; the colour field's foot 26 px; call frame 22 px; slabs 16 px; pills 999 px. Crest plates 14 px (10 px for the small plate in a row). Crests are the club's own drawings; Brabo's is the drawn orange hand. Icons are drawn in one line weight (stroke 1.6 on a 24 px grid), never typed characters.

## Components

### Crests
**The Plate Rule.** A crest sits in a painting's night sky, or on `.crest-ground` (the near-black plate), and **never on the page's purple or any other colour**. `.crest-ground` is 14 px radius, 8 px padding; `.crest-ground.sm` is the small plate for list rows, tables and scorelines (3 px padding, 10 px radius). This covers the league table, club pages, fixtures, abilities plates, Today's strip, full time after a played night, and Brabo's drawn hand too, so every crest in a row reads the same. Check any crest change against four hard cases: Barca, Madrid, Porto, Man City. Guarded by `tests/football/crest-ground.test.tsx`.

### Today
Scene with the heading over the sky, the app's nested rings (calories outside, sleep inside, about 196 px, 168 px under 360 px) with "N of 4 closed", and the four numbers as a 2 × 2 grid on the painting's foot (name, "closed" when closed, a figure in its metric ink, "of target"). Then, in order: Next (one line, one button in the ink of the ring it serves); Last night (a Frame of the full-time painting, both crests, the score in figures, one line, a Won/Drew/Lost chip; a home match before the move to the new ground has no painting, so it shows a compact plate on the crest ground); a thin Tonight strip; meals; an On this day postcard; four log tiles; Up next as a slab in the next workout's colour; Tonight's chances (win/draw/loss and tonight's shape, in result and axis inks) above the checklist; the hold-to-tick checklist; Close the day.

### Train
The next workout's colour fills the top (`.tr-wfield`, bleeding past the page padding, foot rounded 26 px) with the name huge in Fraunces, its muscles, and the other three workouts as small covers (done ones dimmed with the day). Text on it uses the `-on` colour. The colour carries through the plan band, the Start button, the Up next slab on Today and each past session's cover. Plate groups are quiet labels; exercise rows stay plain with weights as figures; recent sessions are a cover in the workout colour, the day, then minutes, sets and kg as figures, with a gold "N records" chip (gold because they are records). Cards are small covers in tier colours.

### Tonight
The hero as above. Then expected points as one figure in Brabo orange; "Your shape" as six axis-painting tiles each with its figure in its axis ink (an unlogged axis says "not logged"); the plan; the scout as one paragraph; their abilities as dark plates under their crest; academy trials in a Frame; "Around tonight" tiles with trophy paintings on cup tiles. Plain ground, no aurora.

### The live match (`mx-` classes, `match-art.css`)
**On screen: the score bug, the chance and the crowd. Nothing else.** No odds, move lists or "moved the odds" chips.
- **Score bug:** both crests on a dark plate in the corner, the score, the minute. It never moves; on a goal the scorer's digit drops in heavily. Names live in its aria label only.
- **The chance:** the app's `ChanceStage` staging and timings are unchanged (three passes with eight players, camera push, cut to the goalmouth, the ball; about 8 s a chance, 2 to 2.5 minutes a match). The chance's shape is **bounded to each plate's measured goal frame** (`GOAL` in `Swoop.tsx`, in the 90 × 160 overlay: swoop `cx 45, cy 70.5, rx 24, ry 10.5`; their `cx 45, cy 94, rx 30, ry 24`; pitch `cx 45.6, cy 134.6, rx 14.2, ry 5.9`). Any new plate is measured the same way before it ships.
- **The crowd:** light rising from the foot of the picture with the run of play.
- **Ground:** plain dark, never the aurora, so crests never sit on purple.

### The call
The frozen picture framed (22 px), the question set into it in Fraunces on a dark fade, then three slabs below in their axis colours, each leading with its chance in big figures ("7%", "1%", "Safe") and then one line saying what it does. A small "Your call" tag sits above.

### Half-time and full time
The studio painting clear in the top half, the score on a dark plate, the words on their own scrim. Full time after a played night puts the crests on the plate.

### Football pages (board 12)
The Football pages rebuilt from board 12 (the World front page, round-up and clubs; a player, a manager and the awards; a club's page; scouts, talks, the dressing room, history and the Chronicle) share one set of parts and a colour key of their own. Pages outside this build keep the colours above. New CSS lives in `fb-b12*.css`, every class prefixed `b12-`; a rule on a figure sets `font-family: var(--figure)`. Parts are in `src/screens/football/b12/`, their rules in `src/football/look/`.

- **Colour key (these pages only).** Win `#3fbf7f`, draw `#9aa0b4`, loss `#e5484d`, always with the letter and dark text `#0d0f20` (`ResultChip`). Match marks: 9 and up, 7 to 9, 6 to 7, under 6. Player ratings out of 100: 82 and up, 78 to 81, under 78; a habit player's rating stays out of 20, labelled, with no band. A key (`BandKey`) sits under each. Gold also means an honour here; elsewhere gold is for records only. A colour never stands alone.
- **Club colours** (`kitOf`): main, trim and a text colour. Text is white or black, whichever contrasts more; where white falls under 4.5:1 but at most 14% black brings it there, the colour is darkened and takes white. Every club is at least 4.5:1 (a test runs them all). Names sit on a solid slab in the club's colour, never on a face or a painting.
- **Parts.** `CrestPlate` (30, 46, 58, 84 px: the crest centred on its round night plate; Brabo's is the owner's own crest, read without the caller passing it), `Shirt` with its fixed number, `Pitch` (68 x 105, names 3.2 units: 14.5 px on a 340 px page), `NameSlab`, `Portrait` (the painting, else a manager's crest or a player's shirt), `ResultChip`, `BandKey`.
- **Links.** `NameLink` and `linkText` make a name open its page; a plain left click goes through the router so the next page starts at the top. A name moves out of a button rather than into one; staff, invented speakers and the live match stay plain.
- **Arrival.** `Arrive` rises each part 10 px and fades it once, 60 ms apart, capped at eight steps. It is the one entrance on these pages and sits beside the Three Moments Rule as an arrival, not ambient motion; it ends visible if it never runs.
- **Text and targets.** 14 px and up, 44 px targets, no sideways scroll at 340 px. A score is joined with word joiners so it never breaks across lines.
- **A club's page.** The club bar with its last three, the manager and his line, the likely eleven on the pitch, the one to watch, a former Brabo player, then the squad by line three across; what the page held before follows below.

### Doors, panels and actions (pages not yet redesigned)
Club, League, Story, Walk, You and any page not yet redesigned still use the shared kit (`src/styles/kit.css`, `src/ui/kit/Kit.tsx`): `Panel`, `Door` and `Doors` in family colours (`src/ui/kit/families.ts`, `FamilyDoors`), `Action` (the one glowing action a page), `HelpButton` (a "?" that opens the rules), `Empty`, `PageHead`. Door families: Football has People pink, The place coral, Money gold, Plans lavender, The world blue and The record green; the rest of the app has Food, Training, The walk, Looking back, Earned, Body and Settings. A family door is filled with its colour with its name in it; anything waiting gets a count chip with words; a locked door is dimmed with a dashed edge and says why. Orange stays for the one action. Guarded by `tests/football/door-families.test.ts` and `tests/door-families-app.test.ts`. When those pages are redesigned on Scene and the plain ground, retire this section.

## Motion

**The Three Moments Rule.** Only three things move: a ring closing, the live match, and a goal. There is no ambient motion. **There is no reduced-motion variant and no battery-saver mode** (owner's standing call, PRODUCT.md, 25 Oct 2026); motion stays as designed. The haptic stays as the app has it.

| Moment | What happens | Time |
|---|---|---|
| One ring closes | The phone buzzes; the arc runs to full and flares; the ring's ink floods the whole screen from the rings and drains; a ripple with sparks runs across; the painting steps up one grade; one line ("Protein closed") | about 2 s (`RingMomentFx`, `td-step 2.2s`) |
| A perfect day | The same flood; all four rings turn gold in turn; the star chain draws; a gold wash, gold light and a warm gold grade on the painting, settling to the small gold day glow; "A perfect day" in gold | about 3 to 3.6 s (`td-gold 3.6s`) |
| The live match | `ChanceStage` staging as above; the score bug stays still | 8 s a chance |
| A goal, "from the dark" | Near-black; warm light rises from the away end; a thin ring of light opens and the crest rises through it; the minute and scorer line; the score lands with one heavy beat the whole screen feels (and the haptic); the celebration painting rises behind with a slow push in | about 4 s (`GOAL_MS` in `GoalDark.tsx`: light 150, ring 450, crest 700, line 1300, beat 2000, paint 2400, end 4000 ms) |
| Their goal | The same staging in rose (`--res-loss`) with their crest | about 4 s |

**No bursts, confetti or comic shapes** in a goal: they read as cheap. New motion animates transform, opacity and filter only.

## Robustness rules

**The Clock Rule.** Elapsed time in the painted chance is never negative: it is clamped to 0 where it is made (`Math.max(0, ...)`), and `buildUp` and `along` clamp their index on any input. A negative clock once threw and blanked the whole app.
**The Boundary Rule.** Every route has an error boundary (`RouteBoundary`, `src/ui/ErrorBoundary.tsx`) with a plain fallback: "This screen hit a problem", Try again, Back to Today. The painted chance has its own boundary that falls back to the plain `Pitch` and resets at each phase. A match can always be skipped and finished. Guarded by `tests/swoop-clock.test.ts` and `tests/error-boundary.test.tsx`.
**The Missing-Art Rule.** A missing or failed painting leaves the plain ground.

## Do's and Don'ts

### Do
- **Do** lead each redesigned page with a Scene or a colour field, and put its key status in the picture.
- **Do** use the tokens and the inks in `src/ui/inks.ts`, not literal hex.
- **Do** keep a word or number beside every colour.
- **Do** put crests on the plate or in the sky.
- **Do** check at 375 px with realistic data and run the collision check (no overlapping text).

### Don't
- **Don't** put a crest on the purple or on any page colour.
- **Don't** use gold for anything but records and the perfect day.
- **Don't** add ambient motion, a reduced-motion or battery-saver variant, bursts, confetti or comic shapes.
- **Don't** put art inside rows you tap, or card boxes round plain sections.
- **Don't** let a page rule override `.fig`.
- **Don't** put odds, move lists or chips on the live match screen.
- **Don't** use type under 14 px (tab labels excepted) or a typed character as an icon.

### What the app never does
No notifications, streaks, shaming, betting or alcohol mechanics, or religious framing. Nothing rewards eating less. No game trigger reads the time a log was made. The public repo holds no personal data: no names, body numbers, weights or loads, plans or medical details; sample data stays generic.

## Known gaps

- Club, League, Story, Walk and You got only the foundations (type, crest plates, colour roles). Their own page designs follow in a later round on this language.
- The replay of a stored match still uses the older broadcast screen (radar and chips); an unknown match id shows a blank page.
- At 360 px, long club names in the league table are cut with an ellipsis, and the crest plate takes 6 px more than before.
- The away-end glow on Tonight is not yet matched to each painted ground.
- `src/styles/motion.css` and older page styles still hold earlier motion (sheet springs, coins, tab-bar bounce, a looping match-night tab glow). It sits outside the three moments and is not a model for new work; trim it when those pages are redesigned.
