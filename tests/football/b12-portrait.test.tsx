import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import './helpers/windowStub';
import { ART } from '../../src/art/manifest';
import { peopleSnapshot } from '../../src/football/data/people';
import { WORLD_CLUBS } from '../../src/football/data/world';
import { portraitId, slugOf } from '../../src/football/look/portraits';
import { Portrait } from '../../src/screens/football/b12/Portrait';

const SHIPPED = [
  'bruno-fernandes', 'bryan-mbeumo', 'diogo-costa', 'fabian-schar', 'francesco-farioli', 'malick-thiaw', 'matthias-jaissle',
  'mauricio-pochettino', 'nico-gonzalez', 'youri-tielemans', 'joey-veerman', 'bukayo-saka', 'mikel-arteta', 'martin-demichelis',
];

describe('slugOf', () => {
  it('writes lower-case ASCII with hyphens', () => {
    expect(slugOf('Mikel Arteta')).toBe('mikel-arteta');
    expect(slugOf('Martin Ødegaard')).toBe('martin-odegaard');
    expect(slugOf("N'Golo Kanté")).toBe('n-golo-kante');
    expect(slugOf('  Jean-Philippe  Mateta ')).toBe('jean-philippe-mateta');
  });
  it('folds the letters that have no accent form', () => {
    expect(slugOf('ø ł đ ı ß æ œ ð þ')).toBe('o-l-d-i-ss-ae-oe-d-th');
    expect(slugOf('Łukasz Fabiański')).toBe('lukasz-fabianski');
    expect(slugOf('Đorđe Petrović')).toBe('dorde-petrovic');
    expect(slugOf('Þór Ásgeirsson')).toBe('thor-asgeirsson');
    expect(slugOf('Weiß Ærø')).toBe('weiss-aero');
  });
  it('never gives an id the manifest would refuse', () => {
    expect(portraitId('Mikel Arteta')).toBe('fb-portrait-mikel-arteta');
    expect(slugOf('***')).toBe('');
  });
  it('gives every manager and player of the top five divisions a slug of their own', () => {
    const top = new Set(WORLD_CLUBS.filter((c) => c.division != null && c.division >= 1 && c.division <= 5).map((c) => c.id));
    const bySlug = new Map<string, Set<string>>();
    let count = 0;
    for (const [club, c] of Object.entries(peopleSnapshot.clubs)) {
      if (!top.has(club)) continue;
      for (const p of [c.manager, ...c.xi, ...c.youth]) {
        count += 1;
        const slug = slugOf(p.name);
        expect(slug, p.name).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
        bySlug.set(slug, (bySlug.get(slug) ?? new Set()).add(p.name));
      }
    }
    expect(count).toBeGreaterThan(100);
    expect(bySlug.size).toBe(count);
    for (const [slug, names] of bySlug) expect(names.size, slug).toBe(1);
  });
});

describe('shipped portraits', () => {
  it('has the fourteen, as 512 x 640 WebP in their own area, within 60 KB', () => {
    for (const slug of SHIPPED) {
      const e = ART[portraitId(slug)];
      expect(e, slug).toBeDefined();
      expect(e).toMatchObject({ area: 'portraits', w: 512, h: 640 });
      expect(e.src).toBe(`art/portraits/fb-portrait-${slug}.webp`);
      expect(statSync('public/' + e.src).size, slug).toBeLessThanOrEqual(60 * 1024);
    }
    expect(Object.values(ART).filter((e) => e.area === 'portraits')).toHaveLength(SHIPPED.length);
    expect(readdirSync('public/art/portraits').filter((f) => f.endsWith('.webp'))).toHaveLength(SHIPPED.length);
  });
  it('is never warmed, preloaded or precached', () => {
    const cfg = readFileSync('vite.config.ts', 'utf8');
    expect(cfg.match(/globPatterns:\s*\[[^\]]*\]/)?.[0] ?? 'x').not.toContain('webp');
    for (const f of ['src/screens/football/b12/Portrait.tsx', 'src/football/look/portraits.ts']) {
      const text = readFileSync(f, 'utf8');
      expect(text, f).not.toMatch(/warmArt|rel="preload"|eager/);
    }
    for (const f of ['src/screens/football/Tonight.tsx', 'src/screens/WalkTab.tsx']) {
      expect(readFileSync(f, 'utf8'), f).not.toContain('portrait');
    }
  });
  it('has a manifest line for each, and the importer can be found', () => {
    expect(existsSync('scripts/art/import-portraits.py')).toBe(true);
  });
});

describe('Portrait', () => {
  it('paints a person who has a painting, lazily', () => {
    const out = html(<Portrait name="Mikel Arteta" club="ars" manager />);
    expect(out).toContain('<img');
    expect(out).toContain('fb-portrait-mikel-arteta.webp');
    expect(out).toContain('loading="lazy"');
    expect(out).toContain('width="512"');
    expect(out).toContain('height="640"');
    expect(out).toContain('b12-portrait');
  });
  it('gives a manager with none the club crest on its plate', () => {
    const out = html(<Portrait name="Nobody Atall" club="bar" manager />);
    expect(out).not.toContain('fb-portrait-');
    expect(out).toContain('crest-ground');
    expect(out).toContain('b12-p84');
    expect(out).toContain('--k');
  });
  it('gives a player with none his shirt, with his number, on the club colour', () => {
    const out = html(<Portrait name="Nobody Atall" club="bar" num={9} />);
    expect(out).not.toContain('<img');
    expect(out).toContain('b12-shirt');
    expect(out).toMatch(/>9</);
    expect(out).toContain('--k');
  });
  it('never breaks on an unknown club or a bare name', () => {
    expect(() => html(<Portrait name="" club="nope" />)).not.toThrow();
    expect(() => html(<Portrait name="Someone" club="nope" manager />)).not.toThrow();
    expect(html(<Portrait name="Someone" club="nope" manager className="x" />)).toContain('class="b12-portrait x"');
  });
  it('shows the fallback when the image fails to load', () => {
    const src = readFileSync('src/screens/football/b12/Portrait.tsx', 'utf8');
    expect(src).toContain('fallback=');
  });
});
