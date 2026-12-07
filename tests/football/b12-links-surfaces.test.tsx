import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { setTargets } from '../../src/db/actions';
import { HealthDB, db, setDatabase } from '../../src/db/db';
import { clubById } from '../../src/football/data/load';
import { advance, type Bracket } from '../../src/football/pyramid/cups';
import { loadLeague } from '../../src/football/store/league';
import { foundClub } from '../../src/football/store/save';
import { OWN } from '../../src/football/store/season';
import { NoMatchTonight } from '../../src/screens/football/Tonight';
import { FullTimeView } from '../../src/screens/football/FullTime';
import { TonightLead } from '../../src/screens/football/league/Calendar';
import { FinalTable } from '../../src/screens/football/league/Table';
import { Cup } from '../../src/screens/football/league/Cups';
import { Events } from '../../src/screens/football/league/Events';
import { NewsFeed } from '../../src/screens/football/league/News';
import { RivalsView } from '../../src/screens/football/story/Rivals';
import { RivalryView } from '../../src/screens/football/story/Rivalry';
import { PlayedCard } from '../../src/screens/today/FootballCard';
import { NameLink } from '../../src/screens/football/b12/NameLink';
import { kickOffDone as kickOff } from './helpers/matchday';

/** True when an anchor or a button sits inside another anchor or button. */
export function nests(out: string): boolean {
  let depth = 0;
  for (const m of out.matchAll(/<(\/?)(a|button)\b/g)) {
    if (m[1]) depth = Math.max(0, depth - 1);
    else if (depth++ > 0) return true;
  }
  return false;
}
const hrefs = (out: string) => [...out.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);

it('the nesting check itself sees a link inside a button and a button inside a link', () => {
  expect(nests('<a href="#"><button>x</button></a>')).toBe(true);
  expect(nests('<button><a href="#">x</a></button>')).toBe(true);
  expect(nests('<a href="#">x</a><button>y</button>')).toBe(false);
});

let n = 0;
beforeEach(async () => {
  setDatabase(new HealthDB(`fb-b12links-${++n}`));
  await db.open();
  await setTargets({ kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 8000, waterMl: 0, sleepMin: 450, sessionsPerWeek: 3 }, '2026-01-01');
  await foundClub('2026-11-06', { shirt: 'H1', crest: 'a' });
});

describe('Full time', () => {
  it('opens both clubs from the score line, with no link in a link', async () => {
    await kickOff('2026-11-06');
    const m = (await db.fbMatches.where('date').equals('2026-11-06').first())!;
    const save = (await db.fbSave.get('save'))!;
    const out = html(<FullTimeView m={m} save={save} />);
    expect(hrefs(out)).toContain(`#/football/club-page?id=${encodeURIComponent(m.opp)}`);
    expect(hrefs(out)).toContain('#/football/club-page?id=bra');
    expect(nests(out)).toBe(false);
  });
  it('opens the scorer of a credited goal as a habit player', async () => {
    await kickOff('2026-11-06');
    const m = (await db.fbMatches.where('date').equals('2026-11-06').first())!;
    const save = (await db.fbSave.get('save'))!;
    const credit = { i: 0, player: 'stride', name: 'Test Scorer', line: 'Test Scorer finished it.', kind: 'goal' as const, unit: 'Attack' as never };
    const out = html(<FullTimeView m={{ ...m, credits: [credit] }} save={save} />);
    expect(hrefs(out)).toContain('#/football/player?id=stride');
    expect(nests(out)).toBe(false);
  });
});

describe('Tonight', () => {
  it('names tomorrow’s opponent as a link', async () => {
    const opp = clubById('ars');
    const save = (await db.fbSave.get('save'))!;
    const out = html(<NoMatchTonight t={{ save }} next={{ opp: opp.id, braboHome: true, label: 'League', round: undefined } as never} />);
    expect(out).toContain('at home to ');
    expect(hrefs(out)).toContain(`#/football/club-page?id=${encodeURIComponent(opp.id)}`);
    expect(nests(out)).toBe(false);
  });
});

describe('the league pages', () => {
  it('the calendar lead links the opponent', () => {
    const out = html(<TonightLead us="<svg></svg>" name={<NameLink kind="club" id="ars">Northgate</NameLink>} line="Day 3" />);
    expect(out).toContain('>Northgate</a>');
    expect(nests(out)).toBe(false);
  });
  it('event nights link both clubs of each night', async () => {
    const l = (await loadLeague())!;
    const base = l.matches[0] ?? ({ id: 'x', home: OWN, away: 'ars', opp: 'ars', score: [1, 0], result: 'W', date: '2026-12-11', comp: 'event', season: 1, day: 1 } as never);
    const ms = [{ ...base, id: 'wc1', date: '2026-12-11', comp: 'friendly' as const, round: 'World Cup, day 1 of 7' }];
    const out = html(<Events event={{ id: 'worldcup', days: 7 }} matches={ms} />);
    expect(hrefs(out).filter((h) => h.startsWith('#/football/club-page'))).toHaveLength(2);
    expect(nests(out)).toBe(false);
  });
  it('a cup links its winner, its road and its giant-killings, never inside a link', async () => {
    const l = (await loadLeague())!;
    let b: Bracket = l.season.bigcup;
    for (let i = 0; i < b.rounds.length; i++) {
      const res: Record<string, { score: [number, number] }> = {};
      for (const t of b.rounds[i].ties) if (t.away) res[`${t.home}-${t.away}`] = { score: [1, 0] };
      b = advance(b, i, res);
    }
    const out = html(<Cup b={b} tierOf={l.season.tierOf} />);
    expect(b.winner).toBeTruthy();
    expect(hrefs(out)).toContain(`#/football/club-page?id=${encodeURIComponent(b.winner!)}`);
    expect(nests(out)).toBe(false);
  });
  it('a news story opens its club, and stays plain with none', () => {
    const club = clubById('ars');
    const news = [
      { id: '1', date: '2026-11-06', kind: 'world' as const, text: `${club.name} won again.`, clubId: club.id },
      { id: '2', date: '2026-11-06', kind: 'world' as const, text: `${club.name} lost.` },
    ];
    const out = html(<NewsFeed news={news} today="2026-11-06" />);
    expect(hrefs(out)).toEqual([`#/football/club-page?id=${club.id}`]);
    expect(nests(out)).toBe(false);
  });
});

describe('Story', () => {
  it('the rivals page links the legend rival in its line, and its panels stay one button each', () => {
    const out = html(<RivalsView rivals={[]} matches={[]} />);
    expect(hrefs(out).filter((h) => h.startsWith('#/football/club-page'))).toHaveLength(1);
    expect(out).toContain('is always one.');
    expect(nests(out)).toBe(false);
  });
  it('the rivalry page opens the rival club', () => {
    const out = html(<RivalryView r={{ clubId: 'zur', how: 'cup', since: '2026-10-08' }} matches={[]} />);
    expect(hrefs(out)).toContain('#/football/club-page?id=zur');
    expect(nests(out)).toBe(false);
  });
});

describe('Today', () => {
  it('a played day links its clubs once the result is watched, and never before', async () => {
    await kickOff('2026-11-06');
    const m = (await db.fbMatches.where('date').equals('2026-11-06').first())!;
    const seen = html(<PlayedCard ms={[{ ...m, watched: true }]} date={m.date} />);
    expect(hrefs(seen)).toContain(`#/football/club-page?id=${encodeURIComponent(m.opp)}`);
    expect(nests(seen)).toBe(false);
    const unseen = html(<PlayedCard ms={[{ ...m, watched: false }]} date={m.date} />);
    expect(hrefs(unseen)).toEqual([]);
    expect(unseen).not.toMatch(/\d–\d/);
  });
});

describe('the final table', () => {
  it('links the champions and every club in its rows, with no link in a link', () => {
    const ids = ['ars', 'bay', 'zur'];
    const rows = ids.map((id, i) => ({ id, p: 8, w: 3 - i, d: 0, l: i, gf: 9 - i, ga: 4 + i, pts: 9 - 3 * i, form: [] })) as never;
    const out = html(<FinalTable tier={6} rows={rows} division="Division Six" own="<svg></svg>" ended="15 Nov" />);
    for (const id of ids) expect(hrefs(out)).toContain(`#/football/club-page?id=${id}`);
    expect(hrefs(out).filter((h) => h.startsWith("#/football/club-page"))).toHaveLength(4);
    expect(nests(out)).toBe(false);
  });
});
