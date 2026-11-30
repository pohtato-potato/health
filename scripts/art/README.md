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
