# Art pipeline

`make-art.py` turns painted source images into the WebP files the app ships and writes the typed manifest.

- It reads a list, `app-art.tsv`: tab-separated `id  area  kind  source`. Lines starting `#` are comments.
- `kind` is `portrait` (720 wide), `plate` (1440), `card` (480), `crest` (256) or `sprite` (a cut-out kept at its own size and alpha, no keying). Images are never enlarged.
- `source` is a path relative to the art root. Files are saved to `public/art/<area>/<id>.webp` (quality 72).
- It deletes any other `.webp` under `public/art/` and rewrites `src/art/manifest.ts` (generated, do not edit).
- It exits non-zero, naming the row, for a bad id, unknown area or kind, duplicate id or missing source.
- The list stays outside the repo (the repo is public, and the list names private source folders).

    python3 scripts/art/make-art.py <list.tsv> <art root>

Repainting under the same id is fine: the manifest's content hash changes the URL, so phones fetch the new copy.

## Portraits

`import-portraits.py` adds people's paintings without the list or any other art's sources.

    python3 scripts/art/import-portraits.py <folder of slug-named images>

- Each file is named for the person's slug (`mikel-arteta.png`, see `slugOf` in `src/football/look/portraits.ts`).
- Each becomes `public/art/portraits/fb-portrait-<slug>.webp`, 512 x 640 (cropped to 4:5 around the centre), at the highest quality up to 82 that fits 60 KB.
- `src/art/manifest.ts` gains or refreshes one `fb-portrait-<slug>` entry (area `portraits`) each. Every other line stays as it is; nothing is deleted. Running it twice changes nothing.
- `make-art.py` carries the portrait entries and files through a rebuild.
- Portraits are never warmed or preloaded (`Portrait` does not), and `.webp` stays out of the install precache.

## Rooms

`import-rooms.py` adds the three room paintings of the Football pages (press room, dressing room, trophy cabinet).

    python3 scripts/art/import-rooms.py <folder holding press-room, dressing-room, trophy-cabinet>

- They become `public/art/rooms/fb-room-press.webp`, `fb-room-dressing.webp` and `fb-room-trophy.webp`, 720 wide.
- `src/art/manifest.ts` gains or refreshes those entries (area `rooms`); every other line stays. `make-art.py` carries them through a rebuild.
