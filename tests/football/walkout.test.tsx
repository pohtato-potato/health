import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ALBUM, ALBUM_CARDS } from '../../src/football/content/album';
import { LOANS } from '../../src/football/content/loans';
import { INK, heroOf, walkWords } from '../../src/football/tree/walkout';
import type { PackItem } from '../../src/football/tree/types';
import { Walkout } from '../../src/screens/football/tree/Walkout';
import * as Packs from '../../src/screens/football/tree/PackScreens';
import { readFileSync } from 'node:fs';

const card = (r: string) => ALBUM_CARDS.find((c) => c.rarity === r)!;
const alb = (r: string): PackItem => ({ kind: 'album', id: card(r).id });
const loan = (tier: string): PackItem => ({ kind: 'loan', id: LOANS.find((l) => l.tier === tier)!.id });
const boost: PackItem = { kind: 'research', n: 5 };

describe('heroOf', () => {
  it('a legend beats an icon loan', () => expect(heroOf([boost, loan('icon'), alb('legend')])).toBe(2));
  it('an icon loan beats a prism card', () => expect(heroOf([alb('prism'), loan('icon'), alb('gold')])).toBe(1));
  it('a tie goes to the first', () => expect(heroOf([boost, alb('gold'), alb('gold')])).toBe(1));
  it('all bronze: the first album card', () => expect(heroOf([boost, alb('bronze'), alb('bronze')])).toBe(1));
});

describe('walkWords', () => {
  it('an album card: its set title and its rarity in capitals', () => {
    const c = card('prism');
    const w = walkWords({ kind: 'album', id: c.id });
    expect(w).toEqual({ set: ALBUM.find((s) => s.cards.some((x) => x.id === c.id))!.title, rarity: 'PRISM', tier: 'prism' });
  });
  it('a loan: On loan and its tier', () => expect(walkWords(loan('icon'))).toEqual({ set: 'On loan', rarity: 'ICON', tier: 'icon' }));
  it('prism has no fixed ink; the others do', () => {
    expect(INK.prism).toBe('');
    expect(INK.icon).toBe('#ffcf5a');
  });
});

describe('Walkout', () => {
  const items = [alb('bronze'), alb('prism'), loan('gold'), { kind: 'research', n: 5 } as PackItem, alb('silver')];
  it('in the end state: the tunnel, the rarity letter by letter, the rest and Done', () => {
    const out = html(<Walkout items={items} onDone={() => {}} ended />);
    expect(out).toContain('fb-tunnel-out');
    expect(out).toContain('fb-pack-wrap');
    expect(out).toContain('fb-back-beams');
    expect(out).toContain('cp-done');
    for (const [i, ch] of [...'PRISM'].entries()) expect(out).toContain(`--i:${i}">${ch}</i>`);
    expect(out).toContain('Done');
    expect(out).toContain('kb-gold');
    expect((out.match(/cp-wk-wr/g) ?? []).length).toBe(4);
    expect(out).not.toContain('cp-wk-fixed');
  });
  it('a fixed-ink tier lights the mouth with its ink', () => {
    const out = html(<Walkout items={[alb('gold')]} onDone={() => {}} ended />);
    expect(out).toContain('cp-wk-fixed');
    expect(out).toContain('--cp-ink:#ffd66b');
    expect(out).not.toContain('cp-wk-wr');
  });
  it('while it runs: only the first beat, the skip note, no Done', () => {
    const out = html(<Walkout items={items} onDone={() => {}} />);
    expect(out).toContain('cp-run');
    expect(out).toContain('cp-s1');
    expect(out).not.toContain('cp-s1b');
    expect(out).not.toContain('Done');
  });
});

describe('Reveal is gone', () => {
  it('no "Next · n of" text anywhere in the pack screens', () => {
    expect(readFileSync('src/screens/football/tree/PackScreens.tsx', 'utf8')).not.toMatch(/Next · |function Reveal/);
    expect('Reveal' in Packs).toBe(false);
  });
});
