import { renderToStaticMarkup as html } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { lineup } from '../../src/football/look/lineup';
import { Pitch, layoutPitch, surnameOf, type Box, type PitchPlayer } from '../../src/screens/football/b12/Pitch';
import type { Position } from '../../src/football/world/types';

const NAMES = ['Baumgartner', 'Klostermann', 'Raum', 'Henrichs', 'Orban', 'Seiwald', 'Reitz', 'Nkunku', 'Bakayoko', 'Nusa', 'Gulacsi', 'Openda', 'Sesko'];
const shape = (f: string): Position[] => {
  const [d, m, a] = f.split('-').map(Number);
  return ['GK', ...Array<Position>(d).fill('DF'), ...Array<Position>(m).fill('MF'), ...Array<Position>(a).fill('FW')];
};
const eleven = (f: string, names = NAMES): PitchPlayer[] => {
  const pos = shape(f);
  return lineup(pos.map((position, i) => ({ id: `p${i}`, position }))).map((p, i) => ({ ...p, num: i + 1, name: `Given ${names[i % names.length]}` }));
};
const hit = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const boxes = (ps: PitchPlayer[]) => layoutPitch(ps).flatMap((l) => [l.shirt, l.plate]);

describe('surnameOf', () => {
  it('keeps the last word, and a lower-case particle before it', () => {
    expect(surnameOf('Mikel Arteta')).toBe('Arteta');
    expect(surnameOf('Virgil van Dijk')).toBe('van Dijk');
    expect(surnameOf('Raum')).toBe('Raum');
    expect(surnameOf('')).toBe('');
  });
  it('ends a long one in an ellipsis so it fits its plate', () => {
    expect(surnameOf('Trent Alexander-Arnold')).toBe('Alexander…');
    expect(surnameOf('Christoph Baumgartner')).toHaveLength(10);
  });
});

describe('the name plates', () => {
  it.each(['4-4-2', '4-3-3', '3-5-2', '5-4-1', '5-3-2', '4-5-1', '3-4-3', '5-5-0', '4-1-5'])('%s: no two shirts or plates overlap, with the longest names', (f) => {
    const b = boxes(eleven(f));
    for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) expect(hit(b[i], b[j]), `${f}: box ${i} meets box ${j}`).toBe(false);
  });

  it('five in a line alternate their plate height', () => {
    const placed = layoutPitch(eleven('5-4-1')).filter((l) => l.player.y === 74).sort((a, b) => a.player.x - b.player.x);
    expect(placed).toHaveLength(5);
    expect(placed.map((l) => l.plate.y)).toEqual([placed[0].plate.y, placed[1].plate.y, placed[0].plate.y, placed[1].plate.y, placed[0].plate.y]);
    expect(placed[1].plate.y).toBeGreaterThan(placed[0].plate.y);
  });

  it('stays on the pitch', () => {
    for (const b of boxes(eleven('5-4-1'))) {
      expect(b.x).toBeGreaterThanOrEqual(-1);
      expect(b.x + b.w).toBeLessThanOrEqual(69);
      expect(b.y + b.h).toBeLessThanOrEqual(107);
    }
  });

  it('a split line keeps its two rows clear of each other', () => {
    const six = lineup(Array.from({ length: 6 }, (_, i) => ({ id: `d${i}`, position: 'DF' as Position }))).map((p, i) => ({ ...p, num: i + 2, name: `X ${NAMES[i]}` }));
    const b = boxes(six);
    for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) expect(hit(b[i], b[j]), `box ${i} meets box ${j}`).toBe(false);
  });
});

describe('Pitch', () => {
  it('draws the ground at 68 x 105 and nothing else when no one is given', () => {
    const out = html(<Pitch club="bar" />);
    expect(out).toContain('viewBox="-1 -2 70 109"');
    expect(out).toContain('A football pitch');
    expect(out).not.toContain('b12-pname');
    expect(out).not.toContain('b12-zone');
    expect(out).not.toContain('figcaption');
  });

  it('shows each shirt number and surname at 3.2 units, which is over 14 px on a 308 px pitch (340 px page)', () => {
    const out = html(<Pitch club="bar" players={eleven('4-4-2')} />);
    expect(out).toContain('>Baumgartn…<');
    expect(out.match(/class="b12-pname"/g)).toHaveLength(11);
    expect(out).toContain('font-size="3.2"');
    expect(3.2 * (308 / 68)).toBeGreaterThanOrEqual(14);
    expect(out).toContain('Given Baumgartner, number 1');
  });

  it('rings the star in gold and says so in words', () => {
    const ps = eleven('4-4-2');
    ps[3].star = true;
    const out = html(<Pitch club="bar" players={ps} />);
    expect(out.match(/class="b12-star"/g)).toHaveLength(1);
    expect(out).toContain('the one to watch');
  });

  it('lights one band and labels it in words', () => {
    for (const [z, word] of [['GK', 'the goalkeeper'], ['DF', 'defence'], ['MF', 'midfield'], ['FW', 'attack']] as const) {
      const out = html(<Pitch club="bar" zone={z} />);
      expect(out.match(/class="b12-zone"/g)).toHaveLength(1);
      expect(out).toContain(`The lit band is ${word}.`);
      expect(out).toContain(`${word} lit`);
    }
  });

  it('takes any number of players without throwing', () => {
    for (let n = 0; n <= 11; n++) {
      const ps = lineup(Array.from({ length: n }, (_, i) => ({ id: `q${i}`, position: (['GK', 'DF', 'MF', 'FW'] as const)[i % 4] }))).map((p, i) => ({ ...p, num: i + 1, name: 'A Player' }));
      expect(() => html(<Pitch club="nobody" players={ps} />)).not.toThrow();
    }
  });
});
