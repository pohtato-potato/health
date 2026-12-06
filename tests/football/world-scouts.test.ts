import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { db } from '../../src/db/db';
import { addDays } from '../../src/domain/dates';
import { scoutTargets } from '../../src/football/scouts/scouts';
import { loadParcel } from '../../src/football/store/around';
import { loadTonight } from '../../src/football/store/hooks';
import { morningReports } from '../../src/football/store/fog';
import { loadLoanRound, loadMarketTalkView, tapLoanReply } from '../../src/football/store/market';
import { recordScoutPeople } from '../../src/football/store/scouts';
import { xiOf } from '../../src/football/world/people';
import { worldWithPeople } from './fixture3a';

const day = '2026-12-06';
const next = addDays(day, 1);
const trip = (target: string) => ({ day, e: { kind: 'scout' as const, target, reveal: {}, before: 20, after: 30 } });

it('lists all eight divisions for the world scouts', () => {
  const clubs = Array.from({ length: 8 }, (_, i) => ({ id: String(i), name: String(i), tier: i + 1, facts: new Set<never>() }));
  expect(scoutTargets({ clubs, ownTier: 6 }).filter((t) => t.id.startsWith('div:')).map((t) => t.id).sort())
    .toEqual(clubs.map((c) => `div:${c.tier}`));
});

it('records the real XI, top three potentials, and up to two unattached prospects', async () => {
  const w = await worldWithPeople(day);
  w.season.tierOf.ars = 6;
  w.save.scoutLog = recordScoutPeople(w, [trip('ars'), trip('div:6'), trip('abroad')]);
  const [club, division, abroad] = morningReports(w.save, next).reports;
  const xi = xiOf(w.people.values(), 'ars');
  expect(club.people).toEqual(xi.map((p) => p.id));
  expect(xi[0].id && w.people.get(xi[0].id)?.known).toBe(true);
  expect(division.people).toEqual([...w.people.values()].filter((p) => p.clubId && w.season.tierOf[p.clubId] === 6 && p.position)
    .sort((a, b) => b.potential - a.potential || a.id.localeCompare(b.id)).slice(0, 3).map((p) => p.id));
  expect(abroad.people).toHaveLength(2);
  for (const id of abroad.people!) expect(w.people.get(id)).toMatchObject({ clubId: null, kind: 'youth' });
});

it('signs a found prospect through a talk and leaves the other in the world', async () => {
  const w = await worldWithPeople(day);
  w.save.scoutLog = recordScoutPeople(w, [trip('abroad')]);
  w.save.budget = 10;
  const [id, other] = w.save.scoutLog[0].e.people!;
  await db.fbSave.put(w.save);
  await db.fbPeople.bulkPut([...w.people.values()]);
  const view = await loadMarketTalkView(w.save, next);
  const lead = view.market!.leads.find((l) => l.loan === id && l.sign)!;
  const round = (await loadLoanRound(lead.key, next))!;
  expect(await tapLoanReply(round, 'agree', next)).toBeDefined();
  expect(await db.fbSquad.get(`real:${id}`)).toMatchObject({ realId: id, status: 'growing' });
  expect(await db.fbPeople.get(id)).toMatchObject({ clubId: 'brabo' });
  expect(await db.fbPeople.get(other)).toMatchObject({ clubId: null });
});

it('shows scout ratings and market estimates on the same 1–20 scale', async () => {
  const w = await worldWithPeople(day);
  w.save.scoutLog = recordScoutPeople(w, [trip('ars')]);
  const p = [...w.people.values()].find((p) => p.clubId === 'ars' && p.position === 'FW')!;
  w.people.set(p.id, { ...p, rating: 85, potential: 90 });
  const unknown = [...w.people.values()].find((p) => p.clubId === 'bay' && p.position === 'FW')!;
  w.people.set(unknown.id, { ...unknown, rating: 85 });
  w.save.weeklyLoans = { date: day, ids: [p.id, unknown.id] };
  await db.fbSave.put(w.save);
  await db.fbPeople.bulkPut([...w.people.values()]);
  const parcel = await loadParcel((await loadTonight(next))!);
  expect(parcel.scouts.people[p.id]).toMatchObject({ rating: 17, potential: 18 });
  const { market } = await loadMarketTalkView(w.save, next);
  expect(market!.leads.find((l) => l.loan === p.id)?.world?.shownRating).toEqual({ lo: 17, hi: 17 });
  const estimate = market!.leads.find((l) => l.loan === unknown.id)?.world?.shownRating;
  expect(estimate).toBeDefined();
  expect(estimate!.lo).toBeLessThan(estimate!.hi);
  expect(estimate!.lo).toBeGreaterThanOrEqual(1);
  expect(estimate!.hi).toBeLessThanOrEqual(20);
});

