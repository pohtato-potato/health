import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { HealthDB, db, setDatabase } from '../../src/db/db';
import { parcelTiles, TILE, TILE_ORDER } from '../../src/football/parcel';
import { parcelChat } from '../../src/football/store/around';
import { loadChat } from '../../src/football/store/story4';
import type { StoredMatch } from '../../src/football/store/tables';
import type { ChatLine, Era } from '../../src/football/story4/types';
import { ChatView } from '../../src/screens/football/story/Chat';
import { HistoryView } from '../../src/screens/football/story/History';

const line = (id: string, date: string, o: Partial<ChatLine> = {}): ChatLine => ({
  id, date, season: 1, speaker: { role: 'habit', name: 'Squats' }, text: `Line ${id}.`, lineId: id, spoils: null, thread: id, ...o,
});
const match = (id: string, watched: boolean): StoredMatch => ({
  id, date: '2026-12-05', season: 1, day: 1, comp: 'league', round: 'Matchday 3', home: 'bra', away: 'zur', opp: 'zur', braboHome: true, values: {} as never, flags: {},
  events: { seed: 1, chances: [], score: [1, 0], xg: [1, 1], moments: [] }, score: [1, 0], result: 'W', watched, rotation: false, auto: false,
});

let n = 0;
beforeEach(async () => {
  setDatabase(new HealthDB(`fb-part4-screens-${++n}`));
  await db.open();
});

describe('the dressing room', () => {
  it('shows visible lines, newest day first, and hides a spoiling one until watched', async () => {
    await db.fbMatches.bulkPut([match('m-open', false), match('m-seen', true)]);
    await db.fbChat.bulkPut([
      line('a', '2026-12-04', { speaker: { role: 'staff', name: 'Mira', club: 'head scout' } }),
      line('b', '2026-12-05', { spoils: 'm-open', text: 'Hidden result.' }),
      line('c', '2026-12-05', { spoils: 'm-seen', text: 'Seen result.', speaker: { role: 'former', name: 'Pip', club: 'Mechelen' } }),
    ]);
    const out = html(<ChatView lines={await loadChat()} />);
    expect(out).toContain('Seen result.');
    expect(out).toContain('Line a.');
    expect(out).toContain('Pip (Mechelen)');
    expect(out).not.toContain('Hidden result.');
    expect(out.indexOf('Sat 5 Dec')).toBeLessThan(out.indexOf('Fri 4 Dec'));
  });
  it('has a quiet empty state', () => {
    expect(html(<ChatView lines={[]} />)).toContain('Quiet in the dressing room.');
  });
});

describe('the parcel tile', () => {
  it('sits after squad, with its own title', () => {
    expect(TILE.chat.title).toBe('From the dressing room');
    expect(TILE_ORDER.indexOf('chat')).toBe(TILE_ORDER.indexOf('squad') + 1);
    expect(parcelTiles({ result: true, chat: true })).toEqual(['result', 'chat']);
    expect(parcelTiles({ result: true })).toEqual(['result']);
  });
  it('takes the latest 2 visible lines of yesterday, none on a quiet day', async () => {
    await db.fbMatches.put(match('m-open', false));
    await db.fbChat.bulkPut([
      line('a', '2026-12-05'), line('b', '2026-12-05'), line('c', '2026-12-05'),
      line('d', '2026-12-05', { spoils: 'm-open' }), line('e', '2026-12-03'),
    ]);
    const got = await parcelChat('2026-12-06');
    expect(got).toHaveLength(2);
    expect(got.every((l) => l.date === '2026-12-05' && l.id !== 'd')).toBe(true);
    expect(await parcelChat('2026-12-09')).toEqual([]);
  });
});

describe('the history book', () => {
  const era = (id: string, kind: Era['kind'], name: string): Era => ({ id, kind, name, from: '2026-09-07', to: '2026-10-05', best: ['p1'] });
  it('lists a legend on the honours board and habit eras before club eras', () => {
    const out = html(<HistoryView
      honours={[{ id: 'h1', name: 'Squats', real: false, on: '2026-11-02', why: 'sessions' }, { id: 'h2', name: 'Pip', real: false, on: '2026-12-01', why: 'years' }]}
      habit={[era('e1', 'habit', 'The walking era')]}
      club={[era('e2', 'club', 'The Mechelen years')]}
      names={(id) => (id === 'p1' ? 'Rowan' : id)} />);
    expect(out).toContain('300 sessions');
    expect(out.indexOf('Pip')).toBeLessThan(out.indexOf('Squats'));
    expect(out.indexOf('The walking era')).toBeLessThan(out.indexOf('The Mechelen years'));
    expect(out).toContain('Rowan');
  });
  it('has empty states', () => {
    const out = html(<HistoryView honours={[]} habit={[]} club={[]} names={(i) => i} />);
    expect(out).toContain('The first line is still to be written.');
    expect(out).toContain('No eras yet.');
  });
});
