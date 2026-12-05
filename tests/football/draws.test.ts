// Task 4 (football revamp part 1, design §5): a level league match is a draw, and a season's draw share is the share
// Tonight showed. Penalties belong to knockouts only (penaltyComps).
import './helpers/legacyWorld1';
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { setTargets } from '../../src/db/actions';
import { HealthDB, db, setDatabase } from '../../src/db/db';
import { addDays, type DayKey } from '../../src/domain/dates';
import { chanceOf } from '../../src/football/chance';
import { penaltyComps, tonightInput } from '../../src/football/store/play';
import { foundClub, resetFootball } from '../../src/football/store/save';
import { standings } from '../../src/football/table';
import type { StoredMatch } from '../../src/football/store/tables';
import { kickOffDone } from './helpers/matchday';

let n = 0;
beforeEach(async () => {
  setDatabase(new HealthDB(`fb-draws-${++n}`));
  await db.open();
  await setTargets({ kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 8000, waterMl: 0, sleepMin: 450, sessionsPerWeek: 3 }, '2026-01-01');
});

/** Plays days from `start` until `want` league matches are stored; returns them with the chance each one showed. */
async function leagueNights(start: DayKey, want: number): Promise<{ ms: StoredMatch[]; shown: number[] }> {
  const ms: StoredMatch[] = [], shown: number[] = [];
  let d = start;
  for (let i = 0; i < 120 && ms.length < want; i++, d = addDays(d, 1)) {
    const t = await tonightInput(d);
    const played = await kickOffDone(d);
    const lg = played.find((m) => m.comp === 'league');
    if (lg && t) { ms.push(lg); shown.push(chanceOf(t.input).d); }
  }
  return { ms, shown };
}

describe('league draws', () => {
  it('penaltyComps holds knockout comps only: never the league, friendlies or event nights', () => {
    for (const c of ['bigcup', 'tiercup', 'playoff', 'worldcup', 'continental', 'clubworld'] as const) expect(penaltyComps.has(c)).toBe(true);
    for (const c of ['league', 'friendly', 'event'] as const) expect(penaltyComps.has(c)).toBe(false);
  });

  it('a level league match is stored as a draw: no pens, one point each in the table', async () => {
    await foundClub('2026-11-06', { shirt: 'H1', crest: 'a' });
    const { ms } = await leagueNights('2026-11-06', 22);
    const level = ms.find((m) => m.score[0] === m.score[1]);
    expect(level, 'a season of 22 league nights has at least one level match').toBeDefined();
    expect(level!.result).toBe('D');
    expect(level!.pens).toBeUndefined();
    const season = (await db.fbSeasons.toArray())[0];
    const tier = season.tierOf.bra;
    const row = standings(season.results[tier], Object.keys(season.tierOf).filter((id) => season.tierOf[id] === tier)).find((r) => r.id === 'bra')!;
    const draws = ms.filter((m) => m.result === 'D').length;
    expect(row.d).toBe(draws);
    expect(row.pts).toBe(3 * row.w + row.d);
  }, 60_000);

  it('draw share over a season is within 5 points of the share Tonight showed', async () => {
    const SEASONS = 10; // 22 matches alone swing about 9 points; 220 hold the 5-point tolerance to about 1.7 sigma (about 30 s)
    let draws = 0, total = 0, shownSum = 0;
    for (let s = 0; s < SEASONS; s++) {
      await resetFootball();
      await foundClub(addDays('2026-11-06', s * 400), { shirt: 'H1', crest: 'a' });
      const { ms, shown } = await leagueNights(addDays('2026-11-06', s * 400), 22);
      draws += ms.filter((m) => m.result === 'D').length;
      total += ms.length;
      shownSum += shown.reduce((a, b) => a + b, 0);
    }
    expect(total).toBeGreaterThanOrEqual(SEASONS * 22);
    const gap = Math.abs(draws / total - shownSum / total) * 100;
    console.log(`draw share ${(draws / total * 100).toFixed(1)}% vs shown ${(shownSum / total * 100).toFixed(1)}%`);
    expect(gap).toBeLessThan(5);
  }, 240_000);
});
