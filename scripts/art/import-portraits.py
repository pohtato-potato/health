"""Adds painted portraits to the app: one folder of slug-named images in, 512 x 640 WebP files and manifest lines out.

Each image in the folder is named for the person's slug (`mikel-arteta.png`; see slugOf in src/football/look/portraits.ts).
It is converted to RGB, cropped to 4:5 around the centre, resized to 512 x 640 with LANCZOS and saved as WebP at the
highest quality (82 down to 40, in steps of 3) that keeps it within 60 KB, into public/art/portraits/fb-portrait-<slug>.webp.
src/art/manifest.ts then gains (or refreshes) one `fb-portrait-<slug>` entry per image. Every other manifest line is kept
as it is, and no file is ever deleted, so the other art's source files are not needed. Running it again with the same
images changes nothing.

Usage: python3 scripts/art/import-portraits.py <folder of slug-named images>
"""
import hashlib
import os
import re
import sys

from PIL import Image

W, H = 512, 640
BUDGET = 60 * 1024
QUALITIES = range(82, 39, -3)
ID_RE = re.compile(r'^[a-z0-9]+(-[a-z0-9]+)*$')
EXTENSIONS = ('.png', '.jpg', '.jpeg', '.webp')
REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT_DIR = os.path.join(REPO, 'public', 'art', 'portraits')
MANIFEST = os.path.join(REPO, 'src', 'art', 'manifest.ts')
ENTRY_RE = re.compile(r"^  '([^']+)': \{.*\},$")


def crop_to_ratio(img):
    """Cuts the largest 4:5 window out of the centre; nothing is stretched."""
    if img.width * H > img.height * W:  # too wide
        w = round(img.height * W / H)
        left = (img.width - w) // 2
        return img.crop((left, 0, left + w, img.height))
    h = round(img.width * H / W)  # too tall (or exact)
    top = (img.height - h) // 2
    return img.crop((0, top, img.width, top + h))


def convert(path, out_path):
    img = crop_to_ratio(Image.open(path).convert('RGB'))
    if img.width < W:
        sys.exit('%s is too small: %d px wide after cropping to 4:5, need at least %d' % (path, img.width, W))
    img = img.resize((W, H), Image.LANCZOS)
    for q in QUALITIES:
        img.save(out_path, 'WEBP', quality=q, method=6)
        if os.path.getsize(out_path) <= BUDGET:
            return q
    print('warning: %s is %d KB at quality %d, over the %d KB aim' % (os.path.basename(out_path), os.path.getsize(out_path) // 1024, QUALITIES[-1], BUDGET // 1024))
    return QUALITIES[-1]


def main():
    if len(sys.argv) != 2 or not os.path.isdir(sys.argv[1]):
        sys.exit('usage: import-portraits.py <folder of slug-named images>')
    folder = os.path.abspath(sys.argv[1])
    names = sorted(f for f in os.listdir(folder) if f.lower().endswith(EXTENSIONS))
    slugs = {}
    for f in names:
        slug = os.path.splitext(f)[0]
        if not ID_RE.match(slug):
            sys.exit('%s: the file name must be a slug (lower-case letters, digits, single hyphens)' % f)
        if slug in slugs:
            sys.exit('%s and %s are the same slug' % (slugs[slug], f))
        slugs[slug] = f
    if not slugs:
        sys.exit('no images in %s' % folder)

    os.makedirs(OUT_DIR, exist_ok=True)
    new = {}
    for slug in sorted(slugs):
        id_ = 'fb-portrait-' + slug
        src = 'art/portraits/%s.webp' % id_
        out = os.path.join(REPO, 'public', src)
        q = convert(os.path.join(folder, slugs[slug]), out)
        with open(out, 'rb') as fh:
            v = hashlib.sha1(fh.read()).hexdigest()[:8]
        new[id_] = "  '%s': { src: '%s', w: %d, h: %d, area: 'portraits', v: '%s' }," % (id_, src, W, H, v)
        print('%s  %d KB  q%d' % (id_, os.path.getsize(out) // 1024, q))

    with open(MANIFEST, encoding='utf-8', newline='') as fh:
        text = fh.read()
    lines = text.split('\n')
    head, body, tail = [], [], []
    for ln in lines:
        m = ENTRY_RE.match(ln)
        if m:
            body.append((m.group(1), ln))
        elif body:
            tail.append(ln)
        else:
            head.append(ln)
    if not body:
        sys.exit('src/art/manifest.ts has no entries; refusing to touch it')
    for i, ln in enumerate(head):
        if ln.startswith('export type ArtArea =') and "'portraits'" not in ln:
            head[i] = ln + " | 'portraits'"
    kept = [(i, ln) for i, ln in body if i not in new]
    merged = sorted(kept + list(new.items()))
    with open(MANIFEST, 'w', encoding='utf-8', newline='') as fh:
        fh.write('\n'.join(head + [ln for _, ln in merged] + tail))
    print('imported %d portraits; manifest now has %d entries' % (len(new), len(merged)))


main()
