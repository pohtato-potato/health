import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { keepsakePieces } from '../src/walk/keepsake';
import { personArt } from '../src/walk/personArt';
import { OnTheRoad } from '../src/screens/walk/OnTheRoad';
import { firstMeetings, type Traveller } from '../src/walk/people';

vi.mock('../src/art/manifest', () => ({
  ART: {
    'test-keepsake': { src: 'art/x.webp', w: 10, h: 10, v: 'a' },
    'walk-person-plains': { src: 'art/p.webp', w: 10, h: 10, v: 'a' },
  },
}));

const days = ['2026-03-01', '2026-03-02', '2026-03-03'];
const who = (name: string): Traveller => ({ name, who: 'a seed-shop owner', line: 'Weighed seed.', region: 'plains' });

describe('keepsakePieces', () => {
  it('opens one piece per logged day, sealed before the reveal', () => {
    const p = keepsakePieces('2026-03-01', '2026-03-10', days, '2026-03-05');
    expect(p.total).toBe(10);
    expect(p.open.size).toBe(3);
    expect(p.whole).toBe(false);
  });
  it('is whole on the reveal day', () => {
    expect(keepsakePieces('2026-03-01', '2026-03-10', days, '2026-03-10').whole).toBe(true);
  });
  it('is deterministic', () => {
    const a = keepsakePieces('2026-03-01', '2026-03-10', days, '2026-03-05');
    const b = keepsakePieces('2026-03-01', '2026-03-10', days, '2026-03-06');
    expect([...a.open]).toEqual([...b.open]);
  });
  it('has no pieces without a reveal day', () => {
    const p = keepsakePieces('2026-03-01', undefined, days, '2026-03-05');
    expect(p.total).toBe(0);
    expect(p.open.size).toBe(0);
  });
  it('ignores logged days outside the span', () => {
    expect(keepsakePieces('2026-03-02', '2026-03-10', days, '2026-03-05').open.size).toBe(2);
  });
});

describe('personArt', () => {
  it('maps plains names to a plains painting, stably', () => {
    for (const name of ['Rekha', 'Imran', 'Sunita', 'Harpreet', 'Gopal']) {
      const id = personArt({ name, region: 'plains' });
      expect(['walk-person-plains', 'walk-person-plains2', 'walk-person-city']).toContain(id);
      expect(personArt({ name, region: 'plains' })).toBe(id);
    }
  });
  it('maps other regions to their own painting', () => {
    expect(personArt({ name: 'Anil', region: 'ghats' })).toBe('walk-person-ghats');
    expect(['walk-person-east', 'walk-person-rail']).toContain(personArt({ name: 'Bishnu', region: 'east' }));
  });
});

describe('OnTheRoad', () => {
  const sealed = { total: 10, open: new Set<number>(), whole: false };
  it('shows the sealed tile and no image with no piece open', () => {
    const html = renderToStaticMarkup(<OnTheRoad met={[]} pieces={sealed} artId="test-keepsake" />);
    expect(html).toContain('Sealed');
    expect(html).not.toContain('<img');
    expect(html).toContain('No one yet');
  });
  it('asks for a reveal day when none is set', () => {
    const html = renderToStaticMarkup(<OnTheRoad met={[]} pieces={{ total: 0, open: new Set(), whole: false }} artId="test-keepsake" />);
    expect(html).toContain('Set a reveal day to start it');
  });
  it('draws the picture under a veil once a piece is open', () => {
    const html = renderToStaticMarkup(<OnTheRoad met={[]} pieces={{ total: 10, open: new Set([2]), whole: false }} artId="test-keepsake" />);
    expect(html).toContain('<img');
    expect(html).toContain('veil');
    expect(html.match(/<i[ >]/g)?.length).toBe(10);
  });
  it('shows one card per person', () => {
    const html = renderToStaticMarkup(<OnTheRoad met={[who('Rekha'), who('Imran')]} pieces={sealed} artId="test-keepsake" />);
    expect(html.match(/class="rp"/g)?.length).toBe(2);
    expect(html).not.toContain('No one yet');
  });
});

describe('card structure and repeats', () => {
  it('puts the painting class directly in the card, before the caption', () => {
    const html = renderToStaticMarkup(<OnTheRoad met={[who('Rekha')]} pieces={{ total: 10, open: new Set(), whole: false }} artId="test-keepsake" />);
    expect(html).toMatch(/<div class="rp"><img class="painting"/);
    expect(html).toContain('class="rpi"');
  });
  it('keeps each person once, at the first meeting', () => {
    const m = [
      { date: '2026-03-01', who: who('Rekha'), region: 'plains' as const },
      { date: '2026-03-05', who: who('Imran'), region: 'plains' as const },
      { date: '2026-03-09', who: who('Rekha'), region: 'plains' as const },
    ];
    const out = firstMeetings(m);
    expect(out.map((x) => x.who.name)).toEqual(['Rekha', 'Imran']);
    expect(out[0].date).toBe('2026-03-01');
  });
});
