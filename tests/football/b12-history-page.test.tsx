import { renderToStaticMarkup as html } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { emptyMaster, type MasterState } from '../../src/football/master/state';
import type { Era } from '../../src/football/story4/types';
import { ChronicleView } from '../../src/screens/football/story/Chronicle';
import { HistoryView } from '../../src/screens/football/story/History';

const era = (id: string, kind: Era['kind'], name: string, best: string[] = []): Era => ({ id, kind, name, from: '2026-09-07', to: '2026-10-05', best });
const board = [
  { id: 'club:title:b', season: 2, text: 'Division Four champions', on: '2026-12-01' },
  { id: 'club:promotion:a', season: 1, text: 'Promoted to Division Five', on: '2026-10-01' },
];
const honours = [{ id: 'h1', name: 'Squats', real: false, on: '2026-11-02', why: 'sessions' }, { id: 'h2', name: 'Pip', real: false, on: '2026-12-01', why: 'years' }];

describe('the history book', () => {
  it('shows the board first, then legends as plaques, then the eras', () => {
    const out = html(<HistoryView honours={honours} habit={[era('e1', 'habit', 'The walking era')]} club={[era('e2', 'club', 'The Mechelen years')]} names={(i) => i} board={board} />);
    expect(out.indexOf('Honours')).toBeLessThan(out.indexOf('Legends'));
    expect(out.indexOf('Legends')).toBeLessThan(out.indexOf('Eras'));
    expect(out).toContain('Season 2');
    expect(out).toContain('Division Four champions');
    expect(out.indexOf('Division Four champions')).toBeLessThan(out.indexOf('Promoted to Division Five'));
    expect(out).toContain('300 sessions');
    expect(out).toContain('two years at the club');
  });
  it('names season 0 as the founding weeks, never "Season 0"', () => {
    const out = html(<HistoryView honours={[]} habit={[]} club={[]} names={(i) => i} board={[{ id: 'club:unbeaten:x', season: 0, text: '4 matches unbeaten', on: '2026-09-20' }, ...board]} />);
    expect(out).toContain('The founding weeks');
    expect(out).not.toContain('Season 0');
    expect(out).toContain('Season 2');
  });
  it('says the board is empty in one line, and still shows the legends and eras', () => {
    const out = html(<HistoryView honours={honours} habit={[]} club={[]} names={(i) => i} />);
    expect(out).toContain('The first line is still to be written.');
    expect(out).toContain('Squats');
    expect(out).toContain('No eras yet.');
  });
  it('leaves Legends out with none, and has no painting anywhere', () => {
    const out = html(<HistoryView honours={[]} habit={[]} club={[]} names={(i) => i} board={board} />);
    expect(out).not.toContain('Legends');
    expect(out).not.toMatch(/<img/);
  });
  it('gives a legend a shirt with his number, and a link, only when he is on the habit roster', () => {
    const roster = new Map([['h1', 4]]);
    const out = html(<HistoryView honours={honours} habit={[]} club={[]} names={(i) => i} roster={roster} />);
    expect(out).toContain('href="#/football/player?id=h1"');
    expect(out).not.toContain('id=h2');
    expect(out).toMatch(/<text[^>]*>4<\/text>/);
  });
  it('keeps every text 14 px or more and puts no link inside a link', () => {
    const out = html(<HistoryView honours={honours} habit={[]} club={[]} names={(i) => i} roster={new Map([['h1', 4]])} board={board} />);
    expect(out).not.toMatch(/font-size:\s*(\d|1[0-3])px/);
    expect(out).not.toMatch(/<a[^>]*>[^<]*<a/);
  });
});

describe('the Chronicle', () => {
  const master = (o: Partial<MasterState> = {}): MasterState => ({
    ...emptyMaster(), notebook: 'SECRET-NOTEBOOK', wishlist: [{ want: 'SECRET-WISH', chapter: 1 }],
    queue: [{ id: 'q', on: '2026-12-20', move: { type: 'chat', speaker: 'SECRET-QUEUE', text: 'SECRET-QUEUE' } }],
    chapters: [{ chapter: 1, importedOn: '2026-12-01', title: 'First days', opening: 'It began.', pages: [{ on: '2026-12-03', title: 'Early page', text: 'Early text.' }, { on: '2026-12-30', title: 'Future page', text: 'Future text.' }] }],
    ...o,
  });
  it('is its own page: chapter, title, opening, then dated pages, newest first', () => {
    const m = master({ chapters: [{ chapter: 1, importedOn: '2026-12-01', title: 'First days', opening: 'It began.', pages: [
      { on: '2026-12-03', title: 'Early page', text: 'Early text.' }, { on: '2026-12-05', title: 'Later page', text: 'Later text.' }] }] });
    const out = html(<ChronicleView master={m} lastPlayed="2026-12-12" />);
    expect(out).toContain('Chapter 1');
    expect(out.indexOf('First days</h2>')).toBeLessThan(out.indexOf('>Chapter 1<'));
    expect(out.indexOf('First days')).toBeLessThan(out.indexOf('It began.'));
    expect(out.indexOf('It began.')).toBeLessThan(out.indexOf('Later page'));
    expect(out.indexOf('Later page')).toBeLessThan(out.indexOf('Early page'));
    expect(out).toContain('5 Dec');
  });
  it('shows only what shows today, and nothing of the queue, notebook or wishlist', () => {
    const out = html(<ChronicleView master={master()} lastPlayed="2026-12-12" />);
    expect(out).toContain('Early page');
    expect(out).not.toContain('Future');
    expect(out).not.toContain('SECRET');
  });
  it('says so when there is nothing yet', () => {
    expect(html(<ChronicleView master={undefined} lastPlayed="2026-12-12" />)).toContain('The storymaster has not written a chapter yet.');
  });
});
