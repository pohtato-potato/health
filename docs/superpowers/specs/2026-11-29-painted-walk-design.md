# Painted walk and route posters: design spec

29 Nov 2026 · Branch `docs/painted-walk-spec` (cut from `main` at 55a626d) · Status: for the owner's review.

The repo is public. This spec holds no names, body numbers, foods, medicines, places or plans of the owner. The only
places in it are the walk's and the routes' own, which are already in the catalogue.

## Why

Two art boards tested where generated paintings could lift the app. The walk scene and the route posters won most
clearly, and the owner put them first: the walk, then route posters. Today the walk scene is flat layered SVG
(`src/walk/art/Layered.tsx`), and a route is shown only as a line on a faint outline (`RouteArt`, `RouteMap`). Both
look tidy but plain beside the painted versions on the boards.

## The owner's settled calls (from the two boards)

- The painted matte walk scene: love. Painted, atmospheric and a bit abstract wins; realistic and literal loses.
- Painting sits as the back layer, with the live parts kept in code on top (board 1, call A).
- One painting by day and one by night for each place (board 1, call A).
- One look per world; a mix of looks across worlds is fine (board 1, call B).
- Walk first (board 1, call W), then route posters (board 2, call R).
- Route posters: all three samples loved (ice, silk, alps), and "colour in as you walk" loved.
- Paintings behind text are fine. App size is not an issue. Batches of image generation are fine.
- No battery-saver or reduced-motion variants (standing rule).

Everything below that is not on this list is Claude's call, marked as such in `DECISIONS.md` beside the boards, and
open to the owner's veto.

## Part 1: the painted walk scene

### What changes

`WalkScene` keeps its props and its callers (Walk tab top, Postcard, Arrival, road pages, weekly story). Inside,
`Layered` gets a painted plate as its back layer, and stops drawing the layers the painting now owns.

| Layer (today, back to front) | After |
|---|---|
| Sky gradient, glow | **Painting** |
| Stars (night) | Code, kept: they twinkle |
| Moon with phase, meteors | Code, kept: tonight's real moon |
| Clouds, birds | Code, kept: the movement the owner asked for |
| Festive decor | Code, kept |
| Far land | **Painting** |
| Landmark ahead | Code, kept, re-inked to the plate (below) |
| Mist | Code, kept: drifts across the painting |
| Mid land with trees, near land | **Painting** |
| Walker light, road glow, road, today's share, stone, walker | Code, kept |

The road, the walker and today's share are what make the scene yours, so they stay sharp vector on top. The
painting is the place.

### Plates

- **One pair per region:** the nine regions in `src/ui/light.ts` (plains, desert, ravines, deccan, ghats, coast,
  east, northeast, himalaya), each by day and by night. **18 plates.**
- **Dawn and dusk** come from the day plate with a code-drawn wash over it (warm at dusk, cool pink at dawn), using
  the existing `SKY` colours in `land.ts`. Night uses the night plate. So the four hours stay, from two paintings.
- **Size:** painted at 3:2, cropped to the scene's 360 × 230 frame at 4× (1440 × 920), kept as JPEG at quality 70.
  A test on the board's matte walk painting came to about 100 KB at 1080 px; plates should land near 150 KB each,
  about 3 MB for all 18.
- **The road must line up.** Each day plate is made image-to-image from a render of today's SVG scene for that
  region, so the horizon, the hills and the open ground where the road runs sit where the code expects them. The
  night plate is then made image-to-image from the day plate, the way the stadium's dark, half and full stages were
  made, so the pair match.
- **Landmark ink.** A small manifest (`src/walk/art/plates.ts`) records, for each plate, the far-land colour picked
  from the painting. The landmark silhouette is filled with it, so a fort or a temple on the horizon reads as part of
  the painting, not a sticker. Lights in its windows still come on at dusk and night.

### Motion

Clouds, birds, mist, stars, meteors and the road glow keep their current `.ls-*` motion in `walk.css`, now moving
over a painted ground. The plate itself is still. (Claude's call: a slow pan on the plate fights the road, which
must stay put.)

### Fallback

If a plate is missing (a new region, a failed load), `Layered` draws today's SVG layers, as it does now. Nothing
breaks while plates are still being made, so they can land region by region.

## Part 2: route posters

### What they are

One painted poster for each route on the shelf: **33 ready routes** now, and one more each time a draft (frodo,
harold, piku, rann) becomes ready. The style follows the board: a travel poster, painted, with one strong scene of
the route's world (the ice, the silk road, the alps on the board), no text in the image. The route's name, era and
distance are set in the app's own type on top, so they stay readable and can change.

Each route keeps its own look (one look per world); the posters do not need to match each other, but each should
sit with the route's `ink` colour.

### Colour in as you walk

The poster starts in faded ink: drawn, but greyed out and pale. As you walk the route, colour spreads across it in
step with how far you are (`fracAtKm`). At the end it is in full colour.

- Two copies of the same image are stacked: the faded one below (CSS `filter: grayscale(1) contrast(.85)` and a
  lighter tone), the full one above with a soft-edged `mask-image` gradient that moves with the fraction.
- Colour spreads along the poster's reading direction, bottom to top for a portrait poster, so the route feels like
  it is being climbed. (Claude's call; the alternative is colour blooming out from the start place.)
- Named places on the route (`places` with `label`) each give a small, brief brightening when you pass them, so the
  poster marks the moments, not only a smooth wipe.
- On finishing, the last of the colour fills in on the finish screen, and the poster joins the walked shelf in full.

### Where posters appear

| Place | Today | After |
|---|---|---|
| Route page (`RoutePage`) | Map card at the top | Poster at the top, coloured to your progress; map card below it |
| Shelf (`Shelf`, `RouteCards`) | Map thumbnail | Poster thumbnail, coloured to your progress (grey for not started) |
| Route sheet on the shelf | Map card | Poster |
| Join moment (`JoinMoment`) | Map at 0 km | Faded poster, with the first touch of colour drawn in |
| Finish moment (`FinishMoment`) | Full map | Poster filling in to full colour |
| News banner thumbnail | Map thumb | Kept as the map thumb (too small for a painting) |

The map stays everywhere it helps you see where you are. The poster is the picture; the map is the record.

### Size and crop

Posters are painted at 3:4 portrait (1086 × 1448 on the board) and kept as JPEG at quality 70, about 200 KB each,
so about 7 MB for 37. The shelf thumbnail is landscape (168 × 132), so every poster is painted with its main subject
in the middle band, and the thumbnail crops to that band. The prompt says so, and the check below looks for it.

## How the art is made and checked

- **Tool:** the Codex image tool, as on both boards, run in batches of five in parallel. The prompt states the
  single job and tells it to read no skills or project files, which cut run time on the boards.
- **Sources stay out of the repo.** Prompts, reference renders and full-size PNGs live in a private art folder on
  the owner's Mac. Only the finished JPEGs go into the repo, under `public/art/walk/` and `public/art/routes/`.
  The prompts describe the routes' and regions' own scenery only.
- **Conversion** uses macOS `sips` (already on the Mac), so no new package: a small script resizes, crops and
  saves each finished PNG as JPEG.
- **Checks before a plate or poster goes in:**
  1. No text, letters, numbers or watermarks in the image.
  2. For real places, nothing wrong for the place or era: no snow peaks on the Deccan, no palm trees along Hadrian's
     Wall, no modern buildings on an ancient road. Claude checks each against the route's own pages and sources.
  3. No people in close-up (the cast stays abstract, from board 1), and no religious-coded motif as the focus.
  4. Walk plates: the road's ground is clear and matches the SVG road's place, checked by overlaying the code road.
  5. Posters: the main subject survives the thumbnail crop.
  6. Read at 360 × 745 on the phone, by day and night.
- **Owner review:** each batch goes on a pinboard before it ships, rated the usual way. A plate or poster rated
  "no" is redrawn; "meh" is redrawn once.

## Offline

The app is a PWA and must work with no signal. The service worker's precache pattern in `vite.config.ts` is
`**/*.{js,css,html,svg,png,woff2}`; add `jpg`. All plates and posters are then precached on install, about 10 MB in
all, which the owner has said is fine. Each file is well under Workbox's 2 MB per-file limit. A new app version only
downloads plates and posters that changed.

## Build order

1. **Plumbing, no art yet:** plate manifest, the painted back layer in `Layered` with the SVG fallback, the dawn and
   dusk wash, landmark re-inking, `jpg` in the precache. Tests that a region with no plate draws as today.
2. **First two regions** (plains and ravines, the first two on the road from Delhi), day and night, through the board. This settles
   the prompt and the road alignment before the other seven.
3. **The other seven regions,** in one batch, through the board.
4. **Poster component:** faded and coloured layers, the moving mask, place brightenings, the thumbnail crop, with a
   fallback to today's map art when a poster is missing.
5. **Posters for the ready routes,** in batches of about ten, through the board, then wired into the shelf, route
   page, sheet, join and finish.

Each step is its own small branch and can ship alone.

## Testing

- Unit: plate lookup by region and hour, the SVG fallback when a plate is missing, colour fraction at 0 km, halfway,
  at a named place and at the end.
- Visual: the walk scene in every region at all four hours, and the poster at 0 %, 50 % and 100 %, all at
  360 × 745, using the existing `?hour=` dev switch.
- Offline: build, install, go offline, and open the walk and a route page.

## Out of scope

Painted art for stretches and stops, the theme skies (the monsoon sky was loved), Tonight, cards, the album, week
covers and the other loved pieces from the boards. They follow in their own specs, in the order the owner sets.

## The owner's answers (29 Nov 2026)

1. Colour spreads bottom to top across the poster, as written above.
2. Poster above or below the map on the route page: decided later, at the poster step.
3. One painting pair per named stretch: decided later, most likely no. Region plates stand.

## After boards 3 and 4 (29 Nov 2026)

- All 18 region plates are painted and approved, close to the drawing (owner's call). Build step 2 and 3 art is done;
  the plates go in at build step 1 rather than later.
- Dawn and dusk stay a code colour wash over the day plate (owner's call).
- The walker changes to the **lantern walker** (owner's call): a slim figure seen from behind with a small satchel
  by day; at night the satchel becomes a lantern with a warm glow. It keeps today's leg and arm swing and the bob.
