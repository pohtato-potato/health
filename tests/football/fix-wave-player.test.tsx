import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { db, HealthDB, setDatabase } from '../../src/db/db';
import { lookupPlayer, PlayerFrame } from '../../src/screens/football/Football';

vi.mock('dexie-react-hooks', () => ({ useLiveQuery: () => null }));

describe('a player page with an id that is not in the club', () => {
  it('looks a missing player up as null, never undefined (undefined means still loading)', async () => {
    setDatabase(new HealthDB(`fix-wave-player-${Math.random()}`));
    await db.open();
    expect(await lookupPlayer('nobody')).toBeNull();
  });
  it('says "No such player" with a Back', () => {
    const out = renderToStaticMarkup(<PlayerFrame id="nobody" />);
    expect(out).toContain('No such player');
    expect(out).toContain('class="k-back"');
  });
});

describe('a habit name links only when its page exists', () => {
  const credit = (player: string) => ({ i: 0, player, name: 'Test Scorer', line: 'Test Scorer finished it.', kind: 'goal' as const });
  it('braboMatchTile leaves a youth: id and an unknown habit as plain names', async () => {
    const { braboMatchTile } = await import('../../src/football/look/worldTiles');
    const m = (credits: unknown[]) => ({ id: 'x', home: 'bra', away: 'ars', braboHome: true, score: [3, 0], events: { chances: [{ minute: 5 }, { minute: 9 }, { minute: 40 }] }, credits }) as never;
    const t = braboMatchTile(m([credit('youth:kid'), { ...credit('ghost'), i: 1 }, { ...credit('walk'), i: 2 }]), new Set(['walk']));
    expect(t.goals.map((g) => g.link?.id)).toEqual([undefined, undefined, 'walk']);
    expect(braboMatchTile(m([credit('walk')])).goals[0].link).toEqual({ kind: 'habit', id: 'walk' });
    expect(braboMatchTile(m([credit('youth:kid')])).goals[0].link).toBeUndefined();
  });
  it('an award card and the race print a habit with no row, or an academy place, as plain text', async () => {
    const { AwardCard } = await import('../../src/screens/football/b12/people/AwardCard');
    const { Race } = await import('../../src/screens/football/b12/people/Race');
    const people = { clubOf: {}, byName: [], clubName: () => 'Brabo United', habits: new Set(['walk']) };
    const card = (id: string) => ({ key: 'k', kind: 'boot', title: 'Top scorer', open: false, winner: { id, name: 'Some Body', habit: true, value: 3 }, runnersUp: [{ id: 'ghost', name: 'Runner Up', habit: true, value: 2 }] }) as never;
    expect(renderToStaticMarkup(<AwardCard card={card('walk')} people={people} byName={() => undefined} />)).toContain('player?id=walk');
    for (const id of ['ghost', 'youth:kid']) {
      const out = renderToStaticMarkup(<AwardCard card={card(id)} people={people} byName={() => undefined} />);
      expect(out).not.toContain('player?id=');
      expect(out).toContain('Some');
    }
    const race = renderToStaticMarkup(<Race rows={[
      { id: 'walk', name: 'Walker', goals: 3, club: 'bra', habit: true, share: 1 },
      { id: 'youth:kid', name: 'Kid', goals: 2, club: 'bra', habit: true, share: 0.6 },
      { id: 'ghost', name: 'Gone', goals: 1, club: 'bra', habit: true, share: 0.3, linked: false },
    ]} />);
    expect(race).toContain('player?id=walk');
    expect(race).not.toContain('id=youth');
    expect(race).not.toContain('id=ghost');
  });
  it('full time and the parcel result tile print an unknown scorer plain', async () => {
    const { FullTimeView } = await import('../../src/screens/football/FullTime');
    const { ResultTile } = await import('../../src/screens/football/Parcel');
    setDatabase(new HealthDB(`fix-wave-ft-${Math.random()}`));
    const { foundClub } = await import('../../src/football/store/save');
    const { kickOffDone } = await import('./helpers/matchday');
    await db.open();
    await foundClub('2026-11-06', { shirt: 'H1', crest: 'a' });
    await kickOffDone('2026-11-06');
    const m = (await db.fbMatches.where('date').equals('2026-11-06').first())!;
    const save = (await db.fbSave.get('save'))!;
    for (const id of ['ghost', 'youth:kid']) {
      const withCredit = { ...m, watched: true, credits: [credit(id)] } as never;
      expect(renderToStaticMarkup(<FullTimeView m={withCredit} save={save} habits={new Set(['walk'])} />)).not.toContain('player?id=');
      const tile = renderToStaticMarkup(<ResultTile m={withCredit} save={save} onNext={() => undefined} last habits={new Set(['walk'])} />);
      expect(tile).toContain('Test Scorer');
      expect(tile).not.toContain('player?id=');
    }
    const known = renderToStaticMarkup(<ResultTile m={{ ...m, watched: true, credits: [credit('walk')] } as never} save={save} onNext={() => undefined} last habits={new Set(['walk'])} />);
    expect(known).toContain('player?id=walk');
  });
});

describe('the timeline key', () => {
  it('names only the kinds that are shown', async () => {
    const { Timeline } = await import('../../src/screens/football/b12/people/Sections');
    const out = renderToStaticMarkup(<Timeline items={[{ id: 'a', date: '2030-03-11', kind: 'win', text: 'A win.' }]} />);
    expect(out).toContain('a win or a giant-killing');
    expect(out).not.toContain('an award');
    expect(out).not.toContain('an event');
  });
});
