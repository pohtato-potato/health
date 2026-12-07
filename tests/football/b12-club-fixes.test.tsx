import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { readFileSync } from 'node:fs';
import type { ReactElement } from 'react';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db, HealthDB, setDatabase } from '../../src/db/db';
import { clubById, registerClubs, type ClubDef } from '../../src/football/data/load';
import { WORLD_CLUBS } from '../../src/football/data/world';
import { contrast, kitOf } from '../../src/football/look/colours';
import { joinScore, joinScores } from '../../src/football/look/score';
import { scorerLines, type Tile } from '../../src/football/look/worldTiles';
import { topMoves, type Mover } from '../../src/football/look/worldMoved';
import { nextRoundupDate } from '../../src/football/look/worldRoundup';
import { OWN } from '../../src/football/store/season';
import type { AwardIssue } from '../../src/football/store/tables';
import { loadOwnCrest } from '../../src/football/look/ownCrest';
import { NameLink, openOnClick } from '../../src/screens/football/b12/NameLink';
import { CrestPlate } from '../../src/screens/football/b12/Parts';
import { Pitch } from '../../src/screens/football/b12/Pitch';
import { Hero } from '../../src/screens/football/b12/people/Hero';
import type { PersonData } from '../../src/screens/football/b12/people/types';
import { ResultTile } from '../../src/screens/football/b12/world/RoundupParts';
import { WdAwardsView } from '../../src/screens/football/world/WdAwards';
import { Sticker } from '../../src/screens/football/world/WdClubs';
import { WdPersonView } from '../../src/screens/football/world/WdPerson';
import { WdRoundupView } from '../../src/screens/football/world/WdRoundup';

const go = vi.fn();
vi.mock('../../src/router', async (importOriginal) => ({ ...await importOriginal<typeof import('../../src/router')>(), go: (...a: unknown[]) => go(...a) }));

const text = (out: string) => out.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const bareCss = (file: string) => readFileSync(`src/styles/${file}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rule = (css: string, sel: string) => css.match(new RegExp(`(?:^|\\})\\s*${sel.replace(/[.[\]()>:]/g, '\\$&')}\\s*\\{([^}]*)\\}`))?.[1] ?? '';

const def = (id: string, colours: string[]): ClubDef => ({
  id, name: id, short: id.toUpperCase(), nickname: id, city: '', country: 'EN', founded: 1900, ground: '', colours, crest: '', tier: 1,
  rating: 70, elite: false, style: 'press', kind: 'quirky', lore: '', sponsor: '', kitMaker: '', sponsorReal: false, kitReal: false,
  known: [], shrinks: {}, presses: {},
});

describe('1. a name link goes there and starts at the top', () => {
  const click = (href: string, over: Record<string, unknown> = {}) => {
    const e = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false,
      preventDefault: vi.fn(), currentTarget: { getAttribute: () => href, target: '' }, ...over };
    openOnClick(e as never);
    return e;
  };
  beforeEach(() => go.mockClear());

  it('a plain left click goes through the router, which scrolls to the top, and keeps the href', () => {
    const e = click('#/football/world/person?id=p%3Aars%3A2');
    expect(e.preventDefault).toHaveBeenCalled();
    expect(go).toHaveBeenCalledWith('/football/world/person', { id: 'p:ars:2' });
    const el = NameLink({ kind: 'club', id: 'ars', children: 'X' }) as ReactElement<{ href: string; onClick: unknown }>;
    expect(el.props.href).toBe('#/football/club-page?id=ars');
    expect(el.props.onClick).toBe(openOnClick);
  });
  it('keeps every parameter of the address', () => {
    click('#/football/club-page?id=bra&from=world');
    expect(go).toHaveBeenCalledWith('/football/club-page', { id: 'bra', from: 'world' });
  });
  it('leaves modified and middle clicks to the browser', () => {
    for (const over of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }, { defaultPrevented: true }]) {
      const e = click('#/football/club-page?id=ars', over);
      expect(e.preventDefault).not.toHaveBeenCalled();
    }
    expect(go).not.toHaveBeenCalled();
  });
  it('leaves an address that is not an in-app page alone', () => {
    const e = click('https://example.com/');
    expect(e.preventDefault).not.toHaveBeenCalled();
    expect(go).not.toHaveBeenCalled();
  });
  it('a sticker behaves the same', () => {
    const el = Sticker({ club: { id: 'ars', name: 'Northgate' }, pale: false }) as ReactElement<{ children: ReactElement<{ onClick: unknown }> }>;
    expect(el.props.children.props.onClick).toBe(openOnClick);
  });
});

describe('2. text on a club colour', () => {
  const channels = (hex: string) => [16, 8, 0].map((s) => (parseInt(hex.slice(1), 16) >> s) & 255);

  it('a mid red that white cannot quite carry is darkened a little and takes white', () => {
    registerClubs([def('b12-red', ['#e03c31', '#ffffff'])]);
    const kit = kitOf('b12-red');
    expect(kit.i).toBe('#ffffff');
    expect(kit.k).not.toBe('#e03c31');
    expect(contrast(kit.k, '#ffffff')).toBeGreaterThanOrEqual(4.5);
    channels('#e03c31').forEach((c, j) => expect(channels(kit.k)[j]).toBeGreaterThanOrEqual(Math.floor(c * 0.86)));
  });
  it('a colour white already carries is left alone', () => {
    registerClubs([def('b12-navy', ['#10204a', '#ffffff'])]);
    expect(kitOf('b12-navy')).toMatchObject({ k: '#10204a', i: '#ffffff' });
  });
  it('a colour that 14% black cannot save keeps its colour and the better of white and black', () => {
    registerClubs([def('b12-lime', ['#a0e000', '#000000']), def('b12-orange', ['#ff8a1f', '#7b4fd6'])]);
    expect(kitOf('b12-lime')).toMatchObject({ k: '#a0e000', i: '#000000' });
    expect(kitOf(OWN)).toMatchObject({ k: '#ff8a1f', i: '#000000' });
  });
  it('PSV and Werder read in white; every club is at least 4.5 and darkened by no more than 14%', () => {
    for (const id of ['ct-psv', 'svw']) expect(kitOf(id).i, id).toBe('#ffffff');
    for (const c of WORLD_CLUBS) {
      const { k, i } = kitOf(c.id);
      expect(contrast(k, i), c.id).toBeGreaterThanOrEqual(4.5);
      const was = c.colours[0];
      if (k.toLowerCase() === was.toLowerCase()) continue;
      expect(i, c.id).toBe('#ffffff');
      expect(contrast(was, '#ffffff'), c.id).toBeLessThan(4.5);
      channels(was).forEach((v, j) => expect(channels(k)[j], c.id).toBeGreaterThanOrEqual(Math.floor(v * 0.86)));
    }
  });
});

describe('3. Brabo\'s crest on a plate is the owner\'s own', () => {
  it('draws the crest it is given: the hand, with no stray BU; the shield only when that is the crest', () => {
    const hand = html(<CrestPlate id={OWN} size={46} own={{ step: 1, opt: 'b' }} />);
    expect(hand).toContain('fb-crest');
    expect(hand).not.toContain('BU');
    const shield = html(<CrestPlate id="brabo" size={46} own={{ step: 1, opt: 'a' }} />);
    expect(shield).toContain('>BU<');
  });
  it('while the crest is still unknown the plate is empty, not the default shield', () => {
    const out = html(<CrestPlate id={OWN} size={46} />);
    expect(out).toContain('b12-plate');
    expect(out).not.toContain('BU');
    expect(out).not.toContain('<svg');
  });
  it('another club is unchanged', () => {
    expect(html(<CrestPlate id="ars" size={46} />)).toContain('<svg');
  });
  it('reads the owner\'s crest from the save, and says nothing without one', async () => {
    setDatabase(new HealthDB('fb-own-crest'));
    expect(await loadOwnCrest()).toBeUndefined();
    await db.fbSave.put({ id: 'save', crest: { step: 2, opt: 'c' } } as never);
    expect(await loadOwnCrest()).toEqual({ step: 2, opt: 'c' });
  });
});

describe('4. no part is stretched by a parent\'s element selector', () => {
  const files = ['fb-b12.css', 'fb-b12-people.css', 'fb-b12-world.css'].map(bareCss).join('\n');
  it('the club row in a slab sets its text by class, so the crest plate keeps its round shape', () => {
    expect(files).not.toMatch(/\.b12-slab-m\s*>\s*span/);
    expect(files).toMatch(/\.b12-slab-line\s*\{[^}]*flex:/);
    const out = html(<Hero data={heroData()} />);
    expect(out).toContain('class="b12-slab-line"');
  });
  it('no rule ends in a bare span where a crest plate (a span) can sit', () => {
    const ends = [...files.matchAll(/([^{}]+)\{/g)].flatMap((m) => m[1].split(',').map((s) => s.trim())).filter((s) => /(^|[\s>+~])span$/.test(s));
    const allowed = [
      '.b12-slab > span', '.b12-pp-name .b12-slab > span', '.b12-pp-rate span', '.b12-pp-role span', '.b12-pp-tile span', '.b12-pp-bar > div > span',
      '.b12-pp-row > span', '.b12-pp-tl li > span', '.b12-aw-cab figcaption span', '.b12-aw-ru li > div > span', '.b12-aw-count span', '.b12-albh span',
      '.b12-key > span', '.b12-blk > div > span', '.b12-vs > div > span',
    ];
    expect(ends.filter((s) => !allowed.includes(s))).toEqual([]);
  });
  it('the plate does not shrink or grow whatever its row says', () => {
    expect(rule(bareCss('fb-b12.css'), '.b12-plate.crest-ground')).toMatch(/flex:\s*none/);
  });
});

describe('5. the manager page has no season record', () => {
  it('a player keeps it, a manager does not', () => {
    expect(html(<WdPersonView data={heroData()} />)).toContain('Season record');
    const manager = heroData(true);
    expect(html(<WdPersonView data={manager} />)).not.toContain('Season record');
  });
});

describe('6. awards: a former habit player wears his new club', () => {
  const row = (id: string, value: number, habit = false, name = `Name ${id}`) => ({ id, name, habit, value });
  const issue = (awards: AwardIssue['awards']): AwardIssue => ({ date: '2030-03-01', season: 2, period: 'month', awards });
  const walk = [{ award: 'boot' as const, ranked: [row('walk', 9, true, 'Morning Walk'), row('e', 8, false, 'Eli Voss')] }];
  it('his card shows that club\'s crest, colour and name; the Brabo shirt only while he is at Brabo', () => {
    const away = html(<WdAwardsView issues={[issue(walk)]} extras={{ clubOf: { walk: 'ars', e: 'ars' } }} />);
    const card = away.slice(away.indexOf('Morning'), away.indexOf('Morning') + 900);
    expect(away).toContain('--k:' + kitOf('ars').k);
    expect(text(away)).toContain(clubById('ars').name);
    expect(away).not.toContain('Brabo United');
    expect(away).not.toContain('fill="#ff8a1f"');
    expect(away).toContain('href="#/football/player?id=walk"');
    expect(card).toBeTruthy();
    const home = html(<WdAwardsView issues={[issue(walk)]} extras={{ clubOf: { e: 'ars' } }} />);
    expect(text(home)).toContain('Brabo United');
    expect(home).toContain('fill="#ff8a1f"');
  });
  it('the race bar wears his new club, and the race figures are upright', () => {
    const race = [{ id: 'walk', name: 'Morning Walk', goals: 4, club: 'ars', habit: true, share: 1 }];
    const out = html(<WdAwardsView issues={[]} extras={{ race, today: '2030-03-10' }} />);
    expect(out).toContain('--k:' + kitOf('ars').k);
    expect(rule(bareCss('fb-b12-people.css'), '.b12-aw-race i')).toMatch(/font-style:\s*normal/);
  });
  it('says there are no awards once, not twice', () => {
    const out = text(html(<WdAwardsView issues={[]} extras={{ today: '2030-03-10', race: [{ id: 'a', name: 'Ann', goals: 2, club: 'ars', habit: false, share: 1 }] }} />));
    expect(out).toContain('The first awards are given on the 1st.');
    expect(out).not.toContain('No awards yet');
  });
});

describe('7. a score never breaks across lines', () => {
  it('joins the digits to the dash with word joiners', () => {
    expect(joinScore(0, 4)).toBe('0⁠–⁠4');
    expect(joinScores('Sevilla won 4–0 at home, then 10-2 and 3 – 1')).toBe('Sevilla won 4⁠–⁠0 at home, then 10⁠-⁠2 and 3⁠ – ⁠1');
    expect(joinScores('No score here – none.')).toBe('No score here – none.');
    expect(joinScores('')).toBe('');
    expect(joinScores('Signed on 2030-03-10.')).toBe('Signed on 2030-03-10.');
  });
  it('the round-up sentence, a headline and the pages that print one use it', () => {
    const tile: Tile = { id: 'm', home: 'sev', away: 'rafc', score: [0, 4], goals: [] };
    const out = html(<WdRoundupView issues={[{ date: '2030-03-12', items: [{ id: 'r', text: 'Royal Antwerp won 4–0 away.', group: 'results', date: '2030-03-12', facts: { kind: 'result', matchId: 'm', home: 'sev', away: 'rafc', score: [0, 4], upset: false } }] }]} tiles={{ r: tile }}
      highlights={{ '2030-03-12': [{ kind: 'away-win', match: { id: 'm', date: '2030-03-12', comp: 'league', home: 'sev', away: 'rafc', score: [0, 4], goals: [] }, by: 4, club: 'rafc' }] }} />);
    expect(out).toContain('0⁠–⁠4');
    expect(out).not.toMatch(/\d–\d/);
  });
});

describe('8. clubs: stickers', () => {
  const css = bareCss('fb-b12-world.css');
  it('the caption plate is nearly solid, so stripes do not show through the name', () => {
    expect(rule(css, '.b12-stk-n')).toMatch(/rgba\(10,\s*10,\s*20,\s*0?\.94\)/);
  });
  it('every sticker has a shirt\'s collar and cuffs in the trim colour, clear of the crest and the name', () => {
    expect(rule(css, '.b12-stk-bg::before')).toMatch(/var\(--t\)/);
    expect(rule(css, '.b12-stk-bg::after')).toMatch(/var\(--t\)/);
    expect(rule(css, '.b12-stk-bg::before')).toMatch(/border-radius/);
  });
});

describe('9. round-up tiles', () => {
  const tile = (goals: Tile['goals'], score: [number, number]): Tile => ({ id: 'm', home: 'sev', away: 'rafc', score, goals });
  const full = { minute: 75, side: 0 as const, name: 'Niclas Fullkrug', link: { kind: 'person' as const, id: 'p1' } };
  it('a scorer is his surname, with his full name as the label, and his minutes in the same row', () => {
    const out = html(<ResultTile tile={tile([full, { ...full, minute: 89 }], [2, 0])} />);
    expect(out).toContain('aria-label="Niclas Fullkrug"');
    expect(out).toMatch(/<li[^>]*><a [^>]*>Fullkrug<\/a><span class="b12-mins">[^<]*75′ 89′<\/span><\/li>/);
    expect(out).not.toContain('>Niclas Fullkrug<');
  });
  it('when one side has no goals the other side takes the full width, and "No goals" is out of sight', () => {
    const out = html(<ResultTile tile={tile([full, { ...full, minute: 89 }, { ...full, minute: 12, name: 'Ada Stone', link: { kind: 'person', id: 'p2' } }], [3, 0])} />);
    expect(out).toContain('b12-sc-wide');
    expect(out.match(/<ul class="b12-sc/g)).toHaveLength(1);
    const visible = text(out.replace(/<[^>]*b12-vh[^>]*>[^<]*<\/[a-z]+>/g, ''));
    expect(visible).not.toContain('No goals');
    expect(out).toContain('b12-vh');
    const both = html(<ResultTile tile={tile([full, { ...full, minute: 5, side: 1, name: 'Ada Stone', link: { kind: 'person', id: 'p2' } }], [1, 1])} />);
    expect(both.match(/<ul class="b12-sc/g)).toHaveLength(2);
    expect(both).not.toContain('b12-sc-wide');
  });
  it('a row is 44 px with no extra gap, and keeps name and minutes together', () => {
    const css = bareCss('fb-b12-world.css');
    expect(rule(css, '.b12-sc li')).toMatch(/min-height:\s*44px/);
    expect(rule(css, '.b12-mins')).toMatch(/white-space:\s*nowrap/);
    expect(rule(css, '.b12-sc-wide')).toMatch(/grid-template-columns:\s*repeat\(2/);
    expect(rule(css, '.b12-tsl')).not.toMatch(/\bgap:\s+(?!0|4px)/);
  });
  it('scorerLines still gives a name once with all his minutes', () => {
    expect(scorerLines([{ ...full }, { ...full, minute: 89 }], 0)[0].minutes).toEqual([75, 89]);
  });
});

describe('10. before the first round-up', () => {
  it('the three-day rule gives the first issue on the third day, then every third', () => {
    expect(nextRoundupDate('2030-12-06', '2030-12-06')).toBe('2030-12-08');
    expect(nextRoundupDate('2030-12-06', '2030-12-07')).toBe('2030-12-08');
    expect(nextRoundupDate('2030-12-06', '2030-12-08')).toBe('2030-12-08');
    expect(nextRoundupDate('2030-12-06', '2030-12-09')).toBe('2030-12-11');
    expect(nextRoundupDate('2030-12-06', '2030-12-01')).toBe('2030-12-08');
    expect(nextRoundupDate('2030-12-29', '2030-12-30')).toBe('2030-12-31');
    expect(nextRoundupDate('2030-12-29', '2031-01-01')).toBe('2031-01-03');
  });
  it('an empty page shows the press room and the date', () => {
    const out = html(<WdRoundupView issues={[]} first="2030-12-08" />);
    expect(out).toContain('fb-room-press');
    expect(text(out)).toContain('The first round-up comes on 8 Dec.');
    expect(text(out)).not.toContain('No round-up yet');
  });
  it('without a date it still has the painting and says so plainly', () => {
    const out = html(<WdRoundupView issues={[]} />);
    expect(out).toContain('fb-room-press');
    expect(text(out)).toContain('No round-up yet.');
  });
});

describe('11. who moved', () => {
  const m = (id: string, from: number, to: number): Mover => ({ id, from, to });
  const moves = [m('a', 1, 5), m('b', 4, 2), m('c', 3, 1), m('d', 6, 5), m(OWN, 7, 6)];
  it('at most three, Brabo first when it moved, then the biggest moves', () => {
    expect(topMoves(moves, OWN).map((x) => x.id)).toEqual([OWN, 'a', 'b']);
  });
  it('without Brabo it is the three biggest, in the order given', () => {
    expect(topMoves(moves.slice(0, 4), OWN).map((x) => x.id)).toEqual(['a', 'b', 'c']);
    expect(topMoves([], OWN)).toEqual([]);
    expect(topMoves(moves, undefined, 2).map((x) => x.id)).toEqual(['a', 'b']);
  });
});

describe('12. the pitch caption', () => {
  it('is kept for a screen reader, and the pitch still names its lit band', () => {
    const out = html(<Pitch club="ars" zone="MF" />);
    expect(out).toContain('class="b12-pitchcap b12-sr"');
    expect(out).toContain('The lit band is midfield.');
    expect(out).toContain('midfield lit');
  });
});

function heroData(manager = false): PersonData {
  const person = {
    id: 'p1', kind: manager ? 'manager' : 'player', clubId: 'ars', name: 'Ada Stone', born: '2000-01-01', nation: 'EN', position: manager ? undefined : 'MF',
    rating: 80, potential: 80, form: [7, 8], season: { goals: 1, yellows: 0, reds: 0, apps: 2 }, total: { goals: 3, apps: 9 },
    clubs: [{ clubId: 'ars', from: '2030-01-01' }], retired: null,
  } as PersonData['person'];
  return {
    person, clubs: new Map([['ars', 'Northgate']]), seasons: [{ id: 1, goals: 2, rating: 80 }], today: '2030-03-10', club: { id: 'ars', name: 'Northgate' },
    age: 30, country: 'England', isManager: manager, tiles: [], form: [], stints: [], past: [],
    ...(manager ? { manager: { full: true, timeline: [], club: { id: 'ars', name: 'Northgate' } } } : {}),
  };
}
