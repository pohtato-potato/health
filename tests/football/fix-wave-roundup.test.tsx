import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../src/db/db';
import { loadHighlights, loadIssueExtras } from '../../src/football/look/worldRoundup';
import { WdRoundupView } from '../../src/screens/football/world/WdRoundup';

const clear = () => Promise.all([db.fbWorldMatches, db.fbMatches, db.fbPeople, db.fbSave, db.fbSeasons, db.fbClubs].map((t) => t.clear()));
beforeEach(async () => { await clear(); vi.restoreAllMocks(); });

const person = (id: string, name: string, clubId: string) => ({ id, name, clubs: [{ clubId, from: '2000-01-01' }] });
const world = (id: string, home: string, away: string, score: [number, number], scorers: { personId: string; minute: number }[]) =>
  ({ id, season: 2, day: 10, comp: 'league', home, away, score, scorers, cards: [] });

describe('the round-up reads only what an issue needs', () => {
  const D = '2030-03-12';
  const seed = async () => {
    await db.fbSeasons.put({ id: 2, start: '2030-03-01' } as never);
    await db.fbSave.put({ id: 'save', season: 2 } as never);
    await db.fbPeople.bulkPut([person('p1', 'Vale', 'sev'), person('p2', 'Dean', 'rafc')] as never);
    await db.fbWorldMatches.bulkPut([
      world('2:2030-03-10:league:sev:rafc:1', 'sev', 'rafc', [4, 0], [{ personId: 'p1', minute: 3 }]),
      world('2:2030-03-02:league:mbr:fca:1', 'mbr', 'fca', [0, 3], [{ personId: 'p2', minute: 3 }]),
    ] as never);
  };
  it('reads people only for matches inside the issue\'s days, by the date in the match id', async () => {
    await seed();
    const asked: string[] = [];
    const real = db.fbPeople.bulkGet.bind(db.fbPeople);
    vi.spyOn(db.fbPeople, 'bulkGet').mockImplementation(((ids: string[]) => { asked.push(...ids); return real(ids); }) as never);
    const list = (await loadHighlights([D]))[D];
    expect(asked).toEqual(['p1']);
    expect(list.length).toBeGreaterThan(0);
  });
  it('reads Brabo\'s matches once', async () => {
    await seed();
    const where = vi.spyOn(db.fbMatches, 'where'), all = vi.spyOn(db.fbMatches, 'toArray');
    await loadHighlights([D]);
    expect(where.mock.calls.length + all.mock.calls.length).toBe(1);
  });
  it('an opened issue computes its own tiles and highlights', async () => {
    await seed();
    const x = await loadIssueExtras({ date: D, items: [] });
    expect(x.highlights.length).toBeGreaterThan(0);
    expect(x.tiles).toEqual({});
  });
  it('only the open issue draws its body; the older ones are a line each', () => {
    const item = (id: string, date: string) => ({ id, text: `Story ${id}.`, group: 'results' as const, date });
    const out = html(<WdRoundupView issues={[
      { date: '2030-03-12', items: [item('new', '2030-03-12')] }, { date: '2030-03-09', items: [item('old', '2030-03-09')] },
    ]} />);
    expect(out).toContain('Story new.');
    expect(out).not.toContain('Story old.');
    expect(out.match(/<summary/g)).toHaveLength(2);
  });
});
