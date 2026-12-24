# Walk as a map (redesign package 2)

Design: board 5 (`walk.js`, `walk.css`). No stored data shapes change. Distance stays
`kmFromSteps(sum of saved steps)`; the map only reads.

## Where things live (all Walk's own files)

- `src/walk/map/model.ts`: pure. Day-by-day kilometres, places, cities, wording, framing.
- `src/walk/map/draw.ts`: the map itself (SVG, gestures, labels). Draws without React so panning stays smooth.
- `src/screens/walk/map/`: React pieces (map, levels, day slider, card) and `walk-map.css`. Colours are
  `--wk-*` variables, to swap for the shared ones later.

## Steps (one commit each)

1. Map with Near you, This road, All India; drag, pinch, zoom buttons, keys, tap a place or state.
2. Day-by-day trail, missed days, tomorrow and Sunday, slider and Play.
3. Walk tab, full map, Every place, One place, Other walks, Reaching a place. Proof test for distance,
   reached stops and chosen walk.
4. Old addresses, and removal of people met, keepsakes and the sky line from the pages.

## Kept although the board doesn't draw it (nothing useful lost)

- Where you are and status (the only place to change "where now").
- Road news banner, stretch pages, a walk's own page (set down, pick up, target, story), join, finish,
  chapter films, the football habit line.
