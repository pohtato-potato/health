import '../football/helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Offer } from '../../src/football/money';
import type { FbSave } from '../../src/football/store/tables';
import { OfferLetter } from '../../src/screens/football/club/Money';
import { Signing } from '../../src/screens/football/moments/Signing';
import { AdBoards, adBoardNames } from '../../src/screens/football/AdBoards';

const base: Offer = { brand: 'Nike', what: 'Sport', risk: 'stable', slot: 'shirt', perSeason: 2, seasons: 2, line: 'A line.' };

describe('Task 6 painted sponsors', () => {
  it('the offer letter puts a painted logo on a dark ink plate when the brand has one', () => {
    const out = html(<OfferLetter o={base} i={0} />);
    expect(out).toContain('class="of19-logo"');
    expect(out).toContain('fb-logo-real-nike.webp');
  });
  it('a brand with no painting keeps the letter as it was', () => {
    const out = html(<OfferLetter o={{ ...base, brand: 'Veltins' }} i={0} />);
    expect(out).not.toContain('of19-logo');
  });
  it('the signing moment shows the painted logo, and the drawn mark for a brand without one', () => {
    const s = (brand: string) => ({ season: 1, signed: { brand, slot: 'ground', seasons: 2, perSeason: 2, advance: 0.5, since: 1, risk: 'stable' } }) as unknown as FbSave;
    expect(html(<Signing save={s('Nike')} onKeep={() => {}} />)).toContain('fb-logo-real-nike.webp');
    const v = html(<Signing save={s('Veltins')} onKeep={() => {}} />);
    expect(v).toContain('fb-sponsor-logo');
    expect(v).not.toContain('fb-logo-');
  });
  it('the board names: own sponsor first, then live deals by what they pay, at most three, expired ones left out', () => {
    const d = (brand: string, perSeason: number, since = 1, seasons: 1 | 2 | 3 = 2) => ({ ...base, brand, perSeason, since, seasons });
    const save = { season: 2, ownSponsor: { name: 'Frituur Jef', slot: 'ground' }, sponsors: [d('A', 1), d('B', 5), d('C', 3), d('D', 9, 1, 1), d('E', 2)] } as unknown as FbSave;
    expect(adBoardNames(save)).toEqual([{ name: 'Frituur Jef', own: true }, { name: 'B', own: false }, { name: 'C', own: false }]);
    expect(adBoardNames({ season: 1 } as unknown as FbSave)).toEqual([]);
  });
  it('one board per name across the foot of the crop, own sponsor first, no empty boards', () => {
    const out = html(<AdBoards names={[{ name: 'Aaa Bbbbbb', own: true }, { name: 'Bbb', own: false }, { name: 'Ccc', own: false }]} />);
    expect(out).toMatch(/class="adb-row" style="--n:3"/);
    expect(out.match(/class="adb-plate/g)).toHaveLength(3);
    expect(out).toMatch(/class="adb-plate adb-own" style="--len:6"><b>Aaa Bbbbbb<\/b>/);
  });
  it('the band: the painting, each name as text, and nothing without deals', () => {
    const out = html(<AdBoards names={[{ name: 'Frituur Jef', own: true }, { name: 'Nike', own: false }]} />);
    expect(out).toContain('fb-ad-boards.webp');
    expect(out).toContain('Frituur Jef');
    expect(out).toContain('adb-own');
    expect(out).toContain('Nike');
    expect(html(<AdBoards names={[]} />)).toBe('');
  });
});
