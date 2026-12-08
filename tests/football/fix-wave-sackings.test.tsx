import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../src/db/db';
import * as league from '../../src/football/store/league';
import { saveWorld, type World } from '../../src/football/store/play';
import type { StoredMatch } from '../../src/football/store/tables';
import { maskSackings } from '../../src/football/world/sackings';
import type { Person } from '../../src/football/world/types';
import { ClubPageView } from '../../src/screens/football/league/ClubPage';
import { loadWorldPerson, personTitle } from '../../src/screens/football/world/WdPerson';
import { worldWithPeople } from './fixture3a';

const date = '2030-03-10';
const boss = (id: string, name: string, over: Partial<Person> = {}): Person => ({
  id, kind: 'manager', clubId: 'ars', name, born: '1975-01-01', nation: 'EN', rating: 70, potential: 70, form: [],
  season: { goals: 0, yellows: 0, reds: 0, apps: 0 }, total: { goals: 0, apps: 0 }, clubs: [{ clubId: 'ars', from: '2028-01-01' }], retired: null, ...over,
});

describe('maskSackings', () => {
  const sacked = boss('m1', 'Old Boss', { kind: 'free', clubId: null, sackedSeason: 2, sackingSpoils: 'bm1', clubs: [{ clubId: 'ars', from: '2028-01-01', to: '2030-03-09' }] });
  const next = boss('m2', 'New Boss', { clubs: [{ clubId: 'ars', from: '2030-03-09' }] });
  it('while the match is unwatched he is still in the job and the replacement has not come', () => {
    const [a, b] = maskSackings([sacked, next], () => false);
    expect(a).toMatchObject({ kind: 'manager', clubId: 'ars' });
    expect(a.clubs.at(-1)!.to).toBeUndefined();
    expect(a.sackedSeason).toBeUndefined();
    expect(b).toMatchObject({ kind: 'free', clubId: null });
    expect(b.clubs).toEqual([]);
  });
  it('once the match is watched nothing changes', () => {
    const list = [sacked, next];
    expect(maskSackings(list, () => true)).toBe(list);
  });
  it('a sacking with no spoils is public', () => {
    const list = [{ ...sacked, sackingSpoils: undefined }, next];
    expect(maskSackings(list, () => false)).toBe(list);
  });
});

describe('the pages while a sacking is unwatched', () => {
  let w: World;
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2030-03-12T12:00:00'));
    w = await worldWithPeople(date);
    await saveWorld(w, (await db.fbSave.get('save'))!, () => true);
  });
  afterEach(() => { vi.useRealTimers(); });

  const setup = async (watched: boolean) => {
    const club = [...w.people.values()].find((p) => p.kind === 'manager' && p.clubId && p.clubId !== 'brabo')!.clubId!;
    const current = [...w.people.values()].find((p) => p.kind === 'manager' && p.clubId === club)!;
    await db.fbMatches.put({ id: 'unseen1', date, season: 1, day: 1, comp: 'league', home: 'bra', away: club, opp: club, braboHome: true, score: [1, 0], result: 'W', watched, ended: 'assistant', events: { chances: [] }, xi: [], credits: [], values: { Pace: 5, Power: 5, Mind: 5, Fuel: 5, Rest: 5 } } as unknown as StoredMatch);
    await db.fbPeople.put({ ...current, kind: 'free', clubId: null, name: 'Sacked Sam', id: 'sam', sackedSeason: 1, sackingSpoils: 'unseen1', clubs: [{ clubId: club, from: '2029-01-01', to: '2030-03-09' }] });
    await db.fbPeople.put({ ...current, name: 'Fresh Fay', id: 'fay', clubs: [{ clubId: club, from: '2030-03-09' }] });
    await db.fbPeople.delete(current.id);
    return club;
  };

  it('the club page shows him in the job, not among past managers, and not the replacement', async () => {
    const club = await setup(false);
    const out = html(<ClubPageView d={(await league.loadClubPage(club))!} />);
    expect(out).toContain('Sacked Sam');
    expect(out).not.toContain('Fresh Fay');
    expect(out).not.toContain('Past managers');
  });
  it('the manager page shows him at the club, in the job; the replacement\'s page shows no club', async () => {
    const club = await setup(false);
    const sam = (await loadWorldPerson('sam'))!;
    expect(sam.club?.id).toBe(club);
    expect(sam.manager?.club?.id).toBe(club);
    expect(sam.stints.at(-1)?.to).toBeUndefined();
    const fay = (await loadWorldPerson('fay'))!;
    expect(fay.club).toBeUndefined();
  });
  it('after the match is watched both pages tell it as it is', async () => {
    const club = await setup(true);
    const out = html(<ClubPageView d={(await league.loadClubPage(club))!} />);
    expect(out).toContain('Fresh Fay');
    expect(out).toContain('Past managers');
    expect((await loadWorldPerson('sam'))!.club).toBeUndefined();
  });
  it('a free manager with no position uses the manager title', () => {
    expect(personTitle({ kind: 'free', sackedSeason: undefined, position: undefined })).toBe('Manager');
    expect(personTitle({ kind: 'free', sackedSeason: undefined, position: 'FW' })).toBe('Player');
  });
});
