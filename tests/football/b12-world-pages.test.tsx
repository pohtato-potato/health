import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { clubById, registerClubs } from '../../src/football/data/load';
import { kitOf } from '../../src/football/look/colours';
import { joinScore } from '../../src/football/look/score';
import type { Highlight } from '../../src/football/look/worldHighlights';
import { tabAfterKey } from '../../src/football/look/worldClubs';
import type { Tile } from '../../src/football/look/worldTiles';
import type { PrintedItem } from '../../src/football/world/desk';
import { OWN } from '../../src/football/store/season';
import { WdClubsView } from '../../src/screens/football/world/WdClubs';
import { WdHomeView } from '../../src/screens/football/world/WdHome';
import { WdRoundupView } from '../../src/screens/football/world/WdRoundup';

const css = readFileSync('src/styles/fb-b12-world.css', 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
const rule = (sel: string) => bare.match(new RegExp(`(?:^|\\})\\s*${sel.replace(/[.[\]()]/g, '\\$&')}\\s*\\{([^}]*)\\}`))?.[1] ?? '';

/** True when an anchor or a button sits inside another anchor or button. */
const nests = (out: string): boolean => {
  let depth = 0;
  for (const m of out.matchAll(/<(\/?)(a|button)\b/g)) {
    if (m[1]) depth = Math.max(0, depth - 1);
    else if (depth++ > 0) return true;
  }
  return false;
};

const date = '2030-03-12';
const item = (over: Partial<PrintedItem> & { id: string }): PrintedItem => ({ text: 'A line.', group: 'results', ...over });
const sevWin: Tile = { id: 'm1', home: 'sev', away: 'rafc', score: [4, 0], goals: [] };
const leadResult = item({
  id: 'r1', text: 'Sevilla beat Royal Antwerp 4–0 at home, and go second.', date,
  facts: { kind: 'result', matchId: 'm1', home: 'sev', away: 'rafc', score: [4, 0], upset: false },
  who: [{ kind: 'club', id: 'sev', name: 'Sevilla' }, { kind: 'club', id: 'rafc', name: 'Royal Antwerp' }],
});

describe('the front page', () => {
  it('a quiet day is the painting and the line, with the doors and the squads line kept', () => {
    const out = html(<WdHomeView front={null} taken="2030-02-20" />);
    expect(out).toContain('A quiet day around the world.');
    expect(out).toContain('fb-room-press');
    expect(out).not.toContain('b12-bug');
    expect(out).toContain('Explore World');
    expect(out).toContain('Real squads as of the snapshot taken on 20 Feb 2030');
  });

  it('a match lead puts the score bug on the painting, above the plate that holds the headline', () => {
    const out = html(<WdHomeView front={{ date, items: [leadResult] }} lead={{ tile: sevWin, crests: [] }} />);
    const figure = out.slice(out.indexOf('b12-tvfig'), out.indexOf('b12-lower'));
    expect(figure).toContain('b12-bug');
    expect(figure).toContain('4 – 0');
    expect(figure).toContain('FT');
    expect(figure).toContain(clubById('sev').short);
    expect(figure).toContain(clubById('rafc').short);
    expect(out.indexOf('b12-lower')).toBeLessThan(out.indexOf(`${joinScore(4, 0)} at home`));
    expect(out).toContain('aria-label="Sevilla 4, Royal Antwerp 0, full time"');
  });

  it('a lead that is not a match has no bug; it shows its clubs\' crests when it names any, and none when it names none', () => {
    const master = item({ id: 'x', text: 'The press say the cup is coming.', facts: { kind: 'master', headline: 'h', text: 't' } });
    const named = html(<WdHomeView front={{ date, items: [master] }} lead={{ crests: ['sev', 'rafc'] }} />);
    expect(named).not.toContain('b12-bug"');
    expect(named.match(/b12-p46/g)).toHaveLength(2);
    expect(named).toContain('b12-leadc');
    const bare = html(<WdHomeView front={{ date, items: [master] }} lead={{ crests: [] }} />);
    expect(bare).not.toContain('b12-leadc');
    expect(bare).not.toContain('crest-ground');
    expect(bare).toContain('The press say the cup is coming.');
  });

  it('the score bug stays on one line: nothing wraps, a long short name is cut, nothing under 14 px', () => {
    registerClubs([{ ...clubById('sev'), id: 'zz-long', name: 'A Club With A Very Long Name', short: 'LONGSHORTNAME' }]);
    const out = html(<WdHomeView front={{ date, items: [leadResult] }} lead={{ tile: { ...sevWin, home: 'zz-long' }, crests: [] }} />);
    expect(out).toContain('LONGSHORTNAME');
    expect(rule('.b12-bug')).toMatch(/flex-wrap:\s*nowrap/);
    expect(rule('.b12-bug')).toMatch(/overflow:\s*hidden/);
    expect(rule('.b12-bug-h b, .b12-bug-a b')).toMatch(/white-space:\s*nowrap/);
    expect(rule('.b12-bug-h b, .b12-bug-a b')).toMatch(/text-overflow:\s*ellipsis/);
    expect(rule('.b12-bug-h b, .b12-bug-a b')).toMatch(/min-width:\s*0/);
    expect(rule('.b12-bug-h, .b12-bug-a')).toMatch(/min-width:\s*0/);
    // the bug sits in the painting's frame, and the headline's plate is a sibling after it, not under it
    expect(rule('.b12-bug')).toMatch(/position:\s*absolute/);
    expect(rule('.b12-tvfig')).toMatch(/position:\s*relative/);
  });

  it('the bug text uses the colour made for each club\'s shirt', () => {
    expect(rule('.b12-bug-h, .b12-bug-a')).toMatch(/color:\s*var\(--i\)/);
    const out = html(<WdHomeView front={{ date, items: [leadResult] }} lead={{ tile: sevWin, crests: [] }} />);
    expect(out).toContain(`--i:${kitOf('sev').i}`);
    expect(out).toContain(`--i:${kitOf('rafc').i}`);
  });

  it('who moved lists clubs by division with "4th to 2nd", and is left out when nobody moved', () => {
    const moved = [{ tier: 8, name: 'Division Eight', rows: [
      { id: 'sev', name: 'Sevilla', from: 4, to: 2, words: '4th to 2nd', up: true },
      { id: 'rafc', name: 'Royal Antwerp', from: 9, to: 10, words: '9th to 10th', up: false },
    ] }];
    const out = html(<WdHomeView front={{ date, items: [leadResult] }} moved={moved} />);
    expect(out).toContain('Who moved');
    expect(out).toContain('Division Eight');
    expect(out).toContain('4th to 2nd');
    expect(out).toContain('9th to 10th');
    expect(out).toContain('Up, ');
    expect(out).toContain('Down, ');
    expect(out).toContain('href="#/football/club-page?id=sev"');
    expect(html(<WdHomeView front={{ date, items: [leadResult] }} moved={[]} />)).not.toContain('Who moved');
  });

  it('the other stories are horizontal cards on their club\'s colour, crest plate left, text right', () => {
    const moveCard = item({ id: 'c1', text: 'Alex Vale joined Northbridge.', group: 'moves', facts: { kind: 'transfer', personId: 'v', from: null, to: 'rafc', deadline: false, size: 'big' }, who: [{ kind: 'person', id: 'v', name: 'Alex Vale' }] });
    const out = html(<WdHomeView front={{ date, items: [leadResult, moveCard] }} />);
    const card = out.slice(out.indexOf('b12-card'));
    expect(card.indexOf('crest-ground')).toBeLessThan(card.indexOf('Alex Vale'));
    expect(card).toContain(`--k:${kitOf('rafc').k}`);
    expect(card).toContain('href="#/football/world/person?id=v"');
    expect(rule('.b12-card')).toMatch(/display:\s*flex/);
    expect(rule('.b12-card')).toMatch(/background:\s*var\(--k\)/);
    expect(rule('.b12-card')).toMatch(/color:\s*var\(--i\)/);
    expect(rule('.b12-card p')).toMatch(/font-size:\s*15px/);
  });

  it('a story about no club still prints, on the neutral colour without a crest', () => {
    const out = html(<WdHomeView front={{ date, items: [leadResult, item({ id: 'n', text: 'A veteran retired.' })] }} />);
    const card = out.slice(out.indexOf('b12-card'));
    expect(card).toContain('A veteran retired.');
    expect(card).not.toContain('crest-ground');
  });

  it('shows Brabo\'s next match with both crests and the line', () => {
    const out = html(<WdHomeView front={null} next={{ home: 'rbl', away: OWN, names: ['RB Leipzig', 'Brabo United'], line: 'Day 17 · away · last time 2–0 to us' }} />);
    expect(out).toContain('Day 17 · away · last time 2–0 to us');
    expect(out.match(/crest-ground/g)).toHaveLength(2);
    expect(out).toContain('href="#/football/club-page?id=rbl"');
    expect(out).toContain('href="#/football/club-page?id=bra"');
  });

  it('every part arrives once: the page is one Arrive, steps 60 ms apart', () => {
    const out = html(<WdHomeView front={{ date, items: [leadResult, item({ id: 'k' })] }} lead={{ tile: sevWin, crests: [] }} moved={[{ tier: 8, name: 'D', rows: [{ id: 'sev', name: 'S', from: 2, to: 1, words: '2nd to 1st', up: true }] }]} />);
    expect([...out.matchAll(/animation-delay:(\d+)ms/g)].map((m) => Number(m[1]))).toEqual([0, 60, 120, 180]);
    expect(out.startsWith('<div class="b12-rise"')).toBe(true);
  });

  it('puts no link inside a button or a link inside a link', () => {
    expect(nests(html(<WdHomeView front={{ date, items: [leadResult, item({ id: 'k', who: leadResult.who })] }} lead={{ tile: sevWin, crests: [] }} next={{ home: 'rbl', away: OWN, names: ['RB Leipzig', 'Brabo United'], line: 'x' }} />))).toBe(false);
  });
});

const goal = (minute: number, side: 0 | 1, name: string, over: object = {}) => ({ minute, side, name, link: { kind: 'person' as const, id: name.toLowerCase() }, ...over });
const tile = (goals: Tile['goals'], score: [number, number] = [3, 1]): Tile => ({ id: 'm', home: 'sev', away: 'rafc', score, goals });

describe('the round-up', () => {
  it('with no issue says so', () => {
    expect(html(<WdRoundupView issues={[]} />)).toContain('No round-up yet.');
  });

  it('highlights are words, not +4: the hat-trick, then the biggest home win, then the biggest away win', () => {
    const match = { id: 'm', date, comp: 'league', home: 'sev', away: 'rafc', score: [4, 0] as [number, number], goals: [] };
    const list: Highlight[] = [
      { kind: 'hat-trick', match, name: 'Joey Vale', link: { kind: 'person', id: 'v' }, goals: 3, club: 'sev' },
      { kind: 'home-win', match, by: 4, club: 'sev' },
      { kind: 'away-win', match: { ...match, home: 'rafc', away: 'sev', score: [0, 5] }, by: 5, club: 'sev' },
    ];
    const out = html(<WdRoundupView issues={[{ date, items: [] }]} highlights={{ [date]: list }} />);
    expect(out).toContain('Joey Vale</a>, three goals');
    expect(out).toContain('A hat-trick for Sevilla');
    expect(out).toContain('Biggest home win, by 4 goals');
    expect(out).toContain('Biggest away win, by 5 goals');
    expect(out).not.toMatch(/\+4|\+5/);
    expect(out.indexOf('three goals')).toBeLessThan(out.indexOf('Biggest home win'));
    expect(out.indexOf('Biggest home win')).toBeLessThan(out.indexOf('Biggest away win'));
  });

  it('leaves out a highlight that does not exist', () => {
    const match = { id: 'm', date, comp: 'league', home: 'sev', away: 'rafc', score: [3, 0] as [number, number], goals: [] };
    const out = html(<WdRoundupView issues={[{ date, items: [] }]} highlights={{ [date]: [{ kind: 'home-win', match, by: 3, club: 'sev' }] }} />);
    expect(out).toContain('Biggest home win, by 3 goals');
    expect(out).not.toContain('Biggest away win');
    expect(out).not.toContain('hat-trick');
  });

  it('a result tile has two colour halves, the score between, scorers under their own side and a pip per goal', () => {
    const out = html(<WdRoundupView issues={[{ date, items: [item({ id: 'r1', date })] }]} tiles={{ r1: tile([goal(12, 0, 'Vale'), goal(31, 0, 'Moss'), goal(55, 0, 'Vale'), goal(70, 1, 'Dean')]) }} />);
    expect(out).toContain('b12-tsplit');
    expect(out).toContain(`--k:${kitOf('sev').k}`);
    expect(out).toContain(`--k:${kitOf('rafc').k}`);
    expect(out).toMatch(/b12-tsc"><b>3<\/b><i>FT<\/i><b>1<\/b>/);
    const [home, away] = out.split('class="b12-tsl"')[1].split('<ul class="b12-sc">').slice(1);
    expect(home).toContain('Vale</a><span class="b12-mins"> 12′ 55′');
    expect(home).toContain('Moss');
    expect(home).not.toContain('Dean');
    expect(away).toContain('Dean');
    expect(out.match(/b12-pip /g)).toHaveLength(4);
    expect(out).toContain('0′');
    expect(out).toContain('90′');
  });

  it('an own goal is listed under the side it counted for, and says so', () => {
    const out = html(<WdRoundupView issues={[{ date, items: [item({ id: 'r1', date })] }]} tiles={{ r1: tile([goal(20, 1, 'Moss', { own: true }), goal(40, 0, 'Vale')], [1, 1]) }} />);
    const [home, away] = out.split('class="b12-tsl"')[1].split('<ul class="b12-sc">').slice(1);
    expect(away).toContain('Moss');
    expect(away).toContain('(own goal)');
    expect(home).not.toContain('(own goal)');
  });

  it('a side that scored nothing says "No goals" when the other side has scorers on record', () => {
    const out = html(<WdRoundupView issues={[{ date, items: [item({ id: 'r1', date })] }]} tiles={{ r1: tile([goal(40, 0, 'Vale')], [1, 0]) }} />);
    // The quiet side gives up its column; its "no goals" stays for a screen reader only.
    expect(out).toMatch(/<span class="b12-vh">Royal Antwerp scored no goals\.<\/span>/);
    expect(out).not.toContain('>No goals<');
    expect(html(<WdRoundupView issues={[{ date, items: [item({ id: 'r1', date })] }]} tiles={{ r1: tile([goal(40, 0, 'Vale'), goal(50, 1, 'Dean')], [1, 1]) }} />)).not.toContain('scored no goals');
  });

  it('a tile with no scorers on record shows the score and no 90-minute line', () => {
    const out = html(<WdRoundupView issues={[{ date, items: [item({ id: 'r1', date })] }]} tiles={{ r1: tile([]) }} />);
    expect(out).toMatch(/b12-tsc"><b>3<\/b>/);
    expect(out).not.toContain('b12-90');
    expect(out).not.toContain('b12-sc');
  });

  it('pips at the same minute sit at different heights, so none hides another', () => {
    const out = html(<WdRoundupView issues={[{ date, items: [item({ id: 'r1', date })] }]} tiles={{ r1: tile([goal(30, 0, 'Vale'), goal(30, 0, 'Moss'), goal(31, 0, 'Reed')], [3, 0]) }} />);
    const bottoms = [...out.matchAll(/class="b12-pip b12-pip-h"[^>]*?bottom:(\d+)px/g)].map((m) => Number(m[1]));
    expect(bottoms).toHaveLength(3);
    expect(new Set(bottoms).size).toBe(3);
  });

  it('keeps moves and other cards below the tiles, and folds all but the newest issue', () => {
    const issues = [
      { date, items: [item({ id: 'r1', date }), item({ id: 'm1', group: 'moves' as const, text: 'Alex Vale joined Northbridge.' })] },
      { date: '2030-03-09', items: [] },
    ];
    const out = html(<WdRoundupView issues={issues} tiles={{ r1: tile([]) }} />);
    expect(out.indexOf('Results that mattered')).toBeLessThan(out.indexOf('Moves'));
    expect(out.indexOf('b12-tile')).toBeLessThan(out.indexOf('Alex Vale joined Northbridge.'));
    expect(out.match(/<details open=""/g)).toHaveLength(1);
    expect(out.match(/<details/g)).toHaveLength(2);
    expect(out).toContain('10 to 12 Mar');
  });

  it('a club half is one link to the club\'s page, its plate and name inside', () => {
    const out = html(<WdRoundupView issues={[{ date, items: [item({ id: 'r1', date })] }]} tiles={{ r1: tile([]) }} />);
    expect(out).toMatch(/<a class="b12-link b12-tha"[^>]*href="#\/football\/club-page\?id=sev"[^>]*><span class="b12-plate/);
    expect(nests(out)).toBe(false);
  });

  it('an issue with nothing in it says it was quiet', () => {
    expect(html(<WdRoundupView issues={[{ date, items: [] }]} />)).toContain('A quiet three days around the world.');
  });
});

const divisions = [
  { tier: 2, name: 'Division Two', clubs: [{ id: 'bvb', name: 'Dortmund' }, { id: 'tot', name: 'Spurs' }] },
  { tier: 3, name: 'Division Three', clubs: [{ id: OWN, name: 'Brabo United' }, { id: 'new', name: 'Newcastle' }, { id: 'rbl', name: 'RB Leipzig' }] },
];

describe('Clubs', () => {
  it('opens on Brabo\'s division, as a real tab list with one selected tab and a panel it labels', () => {
    const out = html(<WdClubsView divisions={divisions} played={['new']} braboTier={3} />);
    expect(out).toContain('role="tablist"');
    expect(out.match(/role="tab"/g)).toHaveLength(2);
    expect(out).toMatch(/id="b12-div-3"[^>]*aria-selected="true"[^>]*tabindex="0"/);
    expect(out).toMatch(/id="b12-div-2"[^>]*aria-selected="false"[^>]*tabindex="-1"/);
    expect(out).toContain('role="tabpanel"');
    expect(out).toContain('aria-labelledby="b12-div-3"');
    expect(out).toContain('Division Three');
    expect(out).not.toContain('Dortmund');
  });

  it('the tabs are 44 px tall and keys move between them', () => {
    expect(rule('.b12-tab')).toMatch(/min-height:\s*44px/);
    expect(tabAfterKey('ArrowRight', 0, 3)).toBe(1);
    expect(tabAfterKey('ArrowRight', 2, 3)).toBe(0);
    expect(tabAfterKey('ArrowLeft', 0, 3)).toBe(2);
    expect(tabAfterKey('Home', 2, 3)).toBe(0);
    expect(tabAfterKey('End', 0, 3)).toBe(2);
    expect(tabAfterKey('a', 0, 3)).toBeUndefined();
    expect(tabAfterKey('ArrowRight', 0, 0)).toBeUndefined();
  });

  it('the clubs Brabo has played are in full colour and the rest are pale and say so; Brabo\'s has the gold edge and comes first', () => {
    const out = html(<WdClubsView divisions={divisions} played={['new']} braboTier={3} />);
    const stickers = out.split('<li><a ').slice(1);
    expect(stickers[0]).toContain('Brabo United');
    expect(stickers[0]).toContain('b12-you');
    expect(stickers[0]).not.toContain('not played');
    expect(stickers[1]).toContain('Newcastle');
    expect(stickers[1]).not.toContain('b12-pale');
    expect(stickers[1]).not.toContain('not played');
    expect(stickers[2]).toContain('RB Leipzig');
    expect(stickers[2]).toContain('b12-pale');
    expect(stickers[2]).toContain('not played');
    expect(out).toContain('3 clubs · you have played 1');
    expect(rule('.b12-you')).toMatch(/#f2c46d/);
  });

  it('a sticker is one link to the club page, stays out of nested links, and takes its club\'s own colours and pattern', () => {
    const out = html(<WdClubsView divisions={divisions} played={[]} braboTier={3} />);
    expect(out).toContain('href="#/football/club-page?id=new&amp;from=world"');
    expect(out).toContain('href="#/football/club-page?id=bra&amp;from=world"');
    expect(nests(out)).toBe(false);
    expect(out).toContain(`--k:${kitOf('new').k}`);
    expect(out).toMatch(/b12-stk-bg" style="background:[^"]*var\(--k\)/);
  });

  it('three across, the name on a solid plate so a stripe never runs behind text', () => {
    expect(rule('.b12-stickers')).toMatch(/grid-template-columns:\s*repeat\(3,/);
    expect(rule('.b12-stk-n')).toMatch(/background:\s*rgba\(10, 10, 20, 0\.94\)/);
    expect(rule('.b12-stk-bg')).toMatch(/z-index:\s*-1/);
  });

  it('with no played list nothing is marked pale; with no season it says so', () => {
    expect(html(<WdClubsView divisions={divisions} braboTier={3} />)).not.toContain('not played');
    expect(html(<WdClubsView divisions={[{ tier: 2, name: 'Division Two', clubs: [{ id: 'oakfield', name: 'Oakfield' }] }]} />)).toContain('href="#/football/club-page?id=oakfield');
    expect(html(<WdClubsView divisions={[]} />)).toContain('No season yet.');
  });
});

describe('fb-b12-world.css', () => {
  it('every class is b12- prefixed', () => {
    const classes = new Set([...bare.matchAll(/\.(-?[a-zA-Z_][\w-]*)/g)].map((m) => m[1]).filter((c) => !/^\d/.test(c)));
    for (const c of classes) expect(c.startsWith('b12-'), c).toBe(true);
  });
  it('nothing is under 14 px, and the figures are set in the figure face', () => {
    for (const m of bare.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)) expect(Number(m[1])).toBeGreaterThanOrEqual(14);
    for (const sel of ['.b12-bug-s', '.b12-bug-ft', '.b12-tsc b', '.b12-lh', '.b12-h', '.b12-blk b', '.b12-tha b', '.b12-tab', '.b12-sum']) {
      expect(rule(sel), sel).toMatch(/font-family:\s*var\(--figure\)/);
    }
  });
  it('text on a club colour uses the colour made for it', () => {
    for (const sel of ['.b12-card', '.b12-blk', '.b12-th']) expect(rule(sel), sel).toMatch(/color:\s*var\(--i\)/);
  });
  it('has no reduced-motion variant and no stripe at the side of anything', () => {
    expect(bare).not.toContain('prefers-reduced-motion');
    expect(bare).not.toMatch(/border-(left|right):\s*\d+px solid/);
  });
  it('a body line is 15 px', () => {
    for (const sel of ['.b12-card p', '.b12-blk > div > span', '.b12-sc', '.b12-mvr']) expect(rule(sel), sel).toMatch(/font-size:\s*15px/);
  });
});
