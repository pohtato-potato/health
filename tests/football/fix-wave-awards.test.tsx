import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../src/db/db';
import { saveWorld, type World } from '../../src/football/store/play';
import type { StoredMatch } from '../../src/football/store/tables';
import { loadAwardsPage } from '../../src/screens/football/world/WdAwards';
import { worldWithPeople } from './fixture3a';

describe('the awards page and an academy id', () => {
  let w: World;
  const date = '2030-03-10';
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2030-03-12T12:00:00'));
    w = await worldWithPeople(date);
    await saveWorld(w, (await db.fbSave.get('save'))!, () => true);
  });
  afterEach(() => { vi.useRealTimers(); });

  it('never prints a youth: id in the race: the app\'s own awards skip academy ids, so does this page', async () => {
    const opp = [...w.people.values()].find((p) => p.kind === 'player' && p.clubId && p.clubId !== 'bra' && p.clubId !== 'brabo')!.clubId!;
    await db.fbMatches.put({
      id: 'y1', date, season: 1, day: 1, comp: 'league', home: 'bra', away: opp, opp, braboHome: true, score: [3, 0], result: 'W',
      watched: true, ended: 'assistant', events: { chances: [] },
      xi: [{ player: 'youth:kid', rating: 7 }],
      credits: [0, 1, 2].map((i) => ({ i, kind: 'goal', player: 'youth:kid', name: 'Kid', line: '' })),
    } as unknown as StoredMatch);
    const { extras } = await loadAwardsPage();
    expect(JSON.stringify(extras)).not.toContain('youth:kid');
    expect(extras.race.some((r) => r.id.startsWith('youth:'))).toBe(false);
  });
});
