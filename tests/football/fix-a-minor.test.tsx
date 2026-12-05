// Fix wave A, minors: Tonight's tie line (1), PreKickOff skip (4), notice copy (6), skip marks one match (7), parcel heading (12).
import './helpers/legacyWorld1';
import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { patchDay, setTargets } from '../../src/db/actions';
import { HealthDB, db, setDatabase } from '../../src/db/db';
import { addDays } from '../../src/domain/dates';
import { clubById } from '../../src/football/data/load';
import { loadTonight, noticeLines } from '../../src/football/store/hooks';
import { matchGate } from '../../src/football/store/matchGate';
import { kickOff } from '../../src/football/store/play';
import { foundClub } from '../../src/football/store/save';
import { OWN } from '../../src/football/store/season';
import { headOf } from '../../src/football/store/waiting';
import { ResultTile } from '../../src/screens/football/Parcel';

const T = { kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 8000, waterMl: 0, sleepMin: 450, sessionsPerWeek: 3 };
let n = 0;
beforeEach(async () => {
  setDatabase(new HealthDB(`fb-fixa-minor-${++n}`));
  await db.open();
  await setTargets(T, '2026-01-01');
  for (let i = 0; i < 40; i++) await patchDay(addDays('2026-10-01', i), { steps: 9000 + i * 100, sleep: { asleep: 1380, woke: 420 } });
  await foundClub('2026-10-10', { shirt: 'H1', crest: 'a' });
});

describe('minors', () => {
  it('1: a night that needs a waiting tie says to watch it before 4 am', async () => {
    await kickOff('2026-10-19');
    const notes: string[] = [];
    for (let d = '2026-10-20'; !(await db.fbMatches.get('2026-10-19:2')) && d < '2026-12-31'; d = addDays(d, 1)) {
      const note = (await loadTonight(d))?.tieNote;
      if (note) notes.push(note);
      await kickOff(d);
    }
    expect(notes.length).toBeGreaterThan(0);
    expect(notes[0]).toMatch(/^Watch the .+ tie before 4 am, or your assistant plays it so the draw can go ahead\.$/);
  });
  it('4: PreKickOff’s skip finishes as skipped', () => {
    expect(readFileSync('src/screens/football/match/Live.tsx', 'utf8')).toMatch(/onSkip=\{\(\) => void finish\('skipped'\)\}/);
  });
  it('6: a play-off semi says the final could be set', () => {
    const opp = clubById('bay').name;
    expect(noticeLines([{ comp: 'playoff', round: 'Playoff semi-finals', opp: 'bay' }])).toEqual([`The assistant played ${opp} so the play-off final could be set.`]);
    expect(noticeLines([{ comp: 'bigcup', round: 'Last 16', opp: 'bay' }])).toEqual([`The assistant played ${opp} so the cup draw could go ahead.`]);
  });
  it('7: skipping one match marks only that match seen', async () => {
    await kickOff('2026-10-11');
    const x = headOf((await db.fbSave.get('save'))!)!;
    await db.fbMatches.put({ id: 'other', date: x.date, season: 1, day: 1, comp: 'bigcup', home: OWN, away: 'bay', opp: 'bay', score: [1, 0], result: 'W', watched: false, ended: 'assistant' } as never);
    await matchGate.skip(x.id);
    expect((await db.fbMatches.get(x.id))?.watched).toBe(true);
    expect((await db.fbMatches.get('other'))?.watched).toBe(false);
  });
  it('12: the parcel heading names the day of an older waiting match', async () => {
    await kickOff('2026-10-10');
    const save = (await db.fbSave.get('save'))!;
    const p = headOf(save)!;
    const old = html(<ResultTile waiting={p} save={save} today="2026-10-14" onNext={() => {}} last={false} />);
    expect(old).not.toContain('Last night:');
    expect(old).toContain('Saturday:');
    const recent = html(<ResultTile waiting={p} save={save} today="2026-10-11" onNext={() => {}} last={false} />);
    expect(recent).toContain('Last night:');
  });
});
