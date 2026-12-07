"""Adds the three room paintings of the Football pages: press room, dressing room and trophy cabinet.

Give it a folder holding press-room.png, dressing-room.png and trophy-cabinet.png (any of them; .jpg and .webp work too).
Each is converted to RGB, resized to 720 wide with LANCZOS (never enlarged), saved as WebP at quality 72 into
public/art/rooms/fb-room-<name>.webp, and src/art/manifest.ts gains or refreshes its `fb-room-<name>` entry. Every other
manifest line stays as it is and no file is deleted. Running it twice changes nothing.

Usage: python3 scripts/art/import-rooms.py <folder>
"""
import hashlib
import os
import re
import sys

from PIL import Image

ROOMS = {'press-room': 'fb-room-press', 'dressing-room': 'fb-room-dressing', 'trophy-cabinet': 'fb-room-trophy'}
WIDTH = 720
QUALITY = 72
EXTENSIONS = ('.png', '.jpg', '.jpeg', '.webp')
REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
MANIFEST = os.path.join(REPO, 'src', 'art', 'manifest.ts')
ENTRY_RE = re.compile(r"^  '([^']+)': \{.*\},$")


def main():
    if len(sys.argv) != 2 or not os.path.isdir(sys.argv[1]):
        sys.exit('usage: import-rooms.py <folder holding press-room, dressing-room, trophy-cabinet>')
    folder = os.path.abspath(sys.argv[1])
    new = {}
    for name, id_ in sorted(ROOMS.items()):
        path = next((os.path.join(folder, name + e) for e in EXTENSIONS if os.path.isfile(os.path.join(folder, name + e))), None)
        if path is None:
            continue
        img = Image.open(path).convert('RGB')
        if img.width > WIDTH:
            img = img.resize((WIDTH, round(img.height * WIDTH / img.width)), Image.LANCZOS)
        src = 'art/rooms/%s.webp' % id_
        out = os.path.join(REPO, 'public', src)
        os.makedirs(os.path.dirname(out), exist_ok=True)
        img.save(out, 'WEBP', quality=QUALITY, method=6)
        with open(out, 'rb') as fh:
            v = hashlib.sha1(fh.read()).hexdigest()[:8]
        new[id_] = "  '%s': { src: '%s', w: %d, h: %d, area: 'rooms', v: '%s' }," % (id_, src, img.width, img.height, v)
        print('%s  %d KB' % (id_, os.path.getsize(out) // 1024))
    if not new:
        sys.exit('none of %s found in %s' % (', '.join(sorted(ROOMS)), folder))

    with open(MANIFEST, encoding='utf-8', newline='') as fh:
        lines = fh.read().split('\n')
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
        if ln.startswith('export type ArtArea =') and "'rooms'" not in ln:
            head[i] = ln + " | 'rooms'"
    merged = sorted([(i, ln) for i, ln in body if i not in new] + list(new.items()))
    with open(MANIFEST, 'w', encoding='utf-8', newline='') as fh:
        fh.write('\n'.join(head + [ln for _, ln in merged] + tail))
    print('imported %d rooms; manifest now has %d entries' % (len(new), len(merged)))


main()
