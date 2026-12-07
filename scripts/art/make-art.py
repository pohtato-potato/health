"""Turns the painted art on the list into the WebP files the app ships, and writes src/art/manifest.ts.

Each row of the list names one image. It is converted to RGB (a `crest` keeps its alpha, see key_background; a `sprite` keeps its alpha and size untouched), resized to its kind's width with LANCZOS (never
enlarged) and saved as WebP at quality 72 into public/art/<area>/<id>.webp. Any other .webp under public/art is
deleted, so the folder always matches the list.

Usage: python3 scripts/art/make-art.py <app-art.tsv> <art root>
It can run from any folder; outputs always go into this repo. See scripts/art/README.md.
"""
import hashlib
import os
import re
import sys

import numpy as np
from PIL import Image, ImageDraw

# sprite: a painted cut-out, kept at its own size with its own alpha (width 0 = never resized, never keyed)
KINDS = {'portrait': 720, 'plate': 1440, 'card': 480, 'crest': 256, 'sprite': 0}
AREAS = ['walk', 'route', 'tonight', 'match', 'cards', 'parcel', 'today', 'train', 'you', 'moments', 'setup', 'portraits', 'rooms']
ID_RE = re.compile(r'^[a-z0-9]+(-[a-z0-9]+)*$')
QUALITY = 72
# crest keying: pixels within KEY_LO of the corner colour are fully transparent, up to KEY_HI they ramp to opaque
KEY_LO, KEY_HI = 14.0, 44.0
REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PUBLIC = os.path.join(REPO, 'public')
SRC_ART = os.path.join(REPO, 'src', 'art')


def fail(row, message):
    sys.exit('row %d: %s' % (row, message))


def read_rows(list_path, art_root):
    rows, seen = [], set()
    with open(list_path, encoding='utf-8') as f:
        for n, line in enumerate(f, 1):
            line = line.rstrip('\r\n')
            if not line.strip() or line.lstrip().startswith('#'):
                continue
            parts = line.split('\t')
            if len(parts) != 4:
                fail(n, 'expected 4 tab-separated columns (id, area, kind, source)')
            id_, area, kind, source = parts
            if not ID_RE.match(id_):
                fail(n, 'malformed id %r' % id_)
            if area not in AREAS:
                fail(n, 'unknown area %r' % area)
            if kind not in KINDS:
                fail(n, 'unknown kind %r' % kind)
            if id_ in seen:
                fail(n, 'duplicate id %r' % id_)
            seen.add(id_)
            path = os.path.join(art_root, source)
            if not os.path.isfile(path):
                fail(n, 'missing source %s' % path)
            rows.append((id_, area, kind, path))
    return rows


def key_background(img):
    """Cuts a crest's square background to transparent. The background is the area connected to the picture's edge
    whose colour is near the median corner colour, so the crest's own dark fills (a navy shield) stay opaque."""
    rgb = np.asarray(img.convert('RGB'), dtype=np.float32)
    h, w = rgb.shape[:2]
    k = max(4, min(h, w) // 40)
    corners = np.concatenate([c.reshape(-1, 3) for c in (rgb[:k, :k], rgb[:k, -k:], rgb[-k:, :k], rgb[-k:, -k:])])
    bg = np.median(corners, axis=0)
    dist = np.sqrt(((rgb - bg) ** 2).sum(axis=2))
    # flood-fill the near-background pixels from every edge pixel
    near = Image.fromarray(np.where(dist < KEY_HI, 255, 0).astype(np.uint8)).copy()  # copy: fromarray is read-only
    for x in range(w):
        for y in (0, h - 1):
            if near.getpixel((x, y)) == 255:
                ImageDraw.floodfill(near, (x, y), 128)
    for y in range(h):
        for x in (0, w - 1):
            if near.getpixel((x, y)) == 255:
                ImageDraw.floodfill(near, (x, y), 128)
    outside = np.asarray(near) == 128
    ramp = np.clip((dist - KEY_LO) / (KEY_HI - KEY_LO), 0.0, 1.0)
    alpha = np.where(outside, ramp, 1.0)
    # take the background's share out of the soft edge so no dark fringe shows on a light surface
    a = np.maximum(alpha, 1e-3)[..., None]
    clean = np.where(alpha[..., None] < 1.0, (rgb - (1 - a) * bg) / a, rgb)
    out = np.dstack([np.clip(clean, 0, 255), alpha * 255]).round().astype(np.uint8)
    return Image.fromarray(out, 'RGBA')


def convert(path, width, out_path, key=False):
    if key:
        img = key_background(Image.open(path))
    elif width == 0:
        img = Image.open(path).convert('RGBA')
    else:
        img = Image.open(path).convert('RGB')
    if width and img.width > width:
        img = img.resize((width, round(img.height * width / img.width)), Image.LANCZOS)
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    img.save(out_path, 'WEBP', quality=QUALITY, method=6)
    return img.width, img.height


def main():
    list_path, art_root = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])
    rows = sorted(read_rows(list_path, art_root))
    entries = {}
    for id_, area, kind, path in rows:
        src = 'art/%s/%s.webp' % (area, id_)
        out = os.path.join(PUBLIC, src)
        w, h = convert(path, KINDS[kind], out, key=(kind == 'crest'))
        with open(out, 'rb') as f:
            v = hashlib.sha1(f.read()).hexdigest()[:8]
        entries[id_] = (src, w, h, area, v)

    # portraits and rooms come from import-portraits.py and import-rooms.py, not from the list: carry them over untouched
    if os.path.isfile(os.path.join(SRC_ART, 'manifest.ts')):
        with open(os.path.join(SRC_ART, 'manifest.ts'), encoding='utf-8') as f:
            for m in re.finditer(r"^  '([^']+)': \{ src: '([^']+)', w: (\d+), h: (\d+), area: '(portraits|rooms)', v: '([0-9a-f]+)' \},$", f.read(), re.M):
                entries.setdefault(m.group(1), (m.group(2), int(m.group(3)), int(m.group(4)), m.group(5), m.group(6)))

    keep = {os.path.normpath(os.path.join(PUBLIC, e[0])) for e in entries.values()}
    for root, _, files in os.walk(os.path.join(PUBLIC, 'art')):
        for name in files:
            full = os.path.normpath(os.path.join(root, name))
            if name.endswith('.webp') and full not in keep:
                os.remove(full)

    lines = [
        '// Generated by scripts/art/make-art.py. Do not edit by hand.',
        "export type ArtArea = %s" % ' | '.join("'%s'" % a for a in AREAS),
        'export interface ArtEntry { src: string; w: number; h: number; area: ArtArea; v: string }',
        'export const ART: Readonly<Record<string, ArtEntry>> = {',
    ]
    for id_ in sorted(entries):
        src, w, h, area, v = entries[id_]
        lines.append("  '%s': { src: '%s', w: %d, h: %d, area: '%s', v: '%s' }," % (id_, src, w, h, area, v))
    lines.append('}')
    os.makedirs(SRC_ART, exist_ok=True)
    with open(os.path.join(SRC_ART, 'manifest.ts'), 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines) + '\n')
    print('wrote %d images and src/art/manifest.ts' % len(entries))


main()
