// LG-3 (ledger O38), guarding determinism: a version-1 save (no `world` on it, or world 1) plays the same way every time.
// This plays an invented season and a half from round, made-up logs (a 75-day backlog finished night by night, with a
// season end that waits one fold for the last matches) and fingerprints every stored match, season, club and the save.
// It was re-recorded in football revamp part 1 (every Brabo match waits; the helpers finish them as the assistant), so it
// guards the new flow's determinism, not that the pre-revamp version-1 path is unchanged. If it moves, the flow or the
// dice changed: check the change is deliberate, then re-record.
//   TZ=UTC npx vitest run tests/football/world1-replay.test.ts
// Set WORLD1_PRINT=1 to print the fingerprint instead of checking it (only to re-record after a deliberate change).
import './helpers/legacyWorld1';
import 'fake-indexeddb/auto';
import { createHash } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { patchDay, setTargets } from '../../src/db/actions';
import { HealthDB, db, setDatabase } from '../../src/db/db';
import { addDays } from '../../src/domain/dates';
import { foundClub } from '../../src/football/store/save';
import { playDueDone } from './helpers/matchday';

const noon = (d: string) => new Date(`${d}T12:00:00`).getTime();
const FOUNDED = '2026-06-01';
const DAYS = 75;

/** Round, invented days: steps, sleep and protein that wave with the day number. Nobody's real data. */
async function logDays() {
  for (let i = -35; i < DAYS; i++) {
    const d = addDays(FOUNDED, i);
    await patchDay(d, {
      steps: 6000 + ((i * 1370) % 6000),
      sleep: { asleep: 1380 + ((i * 17) % 60), woke: 400 + ((i * 23) % 60) },
      ...(i % 9 === 4 ? { status: 'sick' as const } : {}),
    });
  }
}
/** Exclude the metadata added to the save since the original fingerprint. */
const withoutLaterMetadata = (save: object) => {
  const { congress: _c, ballot: _b, bonds: _o, castSeen: _s, endedMigrated: _e, switch2b: _switch, waiting, ...rest } = save as Record<string, unknown>;
  // Football revamp part 1: the one waiting match was `paused`; it now sits in the list, stamped with the wall-clock `setupAt`.
  const w = waiting as Record<string, unknown>[] | undefined;
  if (w?.[0]) { const { setupAt: _t, ...p } = w[0]; rest.paused = p; }
  return rest;
};
const digest = (x: unknown) => createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 16);

describe('a version-1 save replays as before', { timeout: 300_000 }, () => {
  let print: Record<string, string> = {};
  beforeAll(async () => {
    setDatabase(new HealthDB('fb-world1-replay'));
    await db.open();
    await setTargets({ kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 8000, waterMl: 0, sleepMin: 450, sessionsPerWeek: 3 }, '2026-01-01');
    await logDays();
    await foundClub(FOUNDED, { shirt: 'A1', crest: 'a', captain: 'Pace' });
    // This fingerprint covers nights governed by the old rules.
    await db.fbSave.update('save', { switch2b: { on: addDays(FOUNDED, DAYS + 1) } });
    // Every match waits to be watched now; the assistant finishes them at the end of each fold, oldest first.
    await playDueDone(noon(addDays(FOUNDED, 40)));
    await playDueDone(noon(addDays(FOUNDED, DAYS + 1))); // the season ends at the fold after its last day
    const matches = await db.fbMatches.orderBy('id').toArray();
    const seasons = await db.fbSeasons.toArray();
    const clubs = await db.fbClubs.orderBy('id').toArray();
    const save = (await db.fbSave.get('save'))!;
    print = {
      matches: digest(matches.map((m) => [m.id, m.comp, m.round, m.opp, m.score, m.pens, m.result])),
      events: digest(matches.map((m) => m.events)),
      seasons: digest(seasons),
      clubs: digest(clubs),
      // Fork 4 (congress and the cast) adds its own keys to the save; everything else in it must not move.
      save: digest(withoutLaterMetadata(save)),
      count: String(matches.length),
    };
    if (process.env.WORLD1_PRINT) console.log(JSON.stringify(print, null, 2));
  });

  it('plays into season 2', async () => {
    const save = (await db.fbSave.get('save'))!;
    expect(save.season).toBe(2);
    expect(save.world ?? 1).toBe(1);
  });

  it('gives the same matches, seasons, clubs and save as before LG-3', () => {
    expect(print).toEqual(RECORDED);
  });
});

// Re-recorded in football revamp part 1, task 7 (a deliberate change: every match waits to be watched, and a result
// moves the next waiting match when it is finished). `clubs` did not move; the stored match count is one higher
// because the last match, which used to be left waiting and unstored, is now finished by the helper too.
// Re-recorded again in fix wave A (C4): the season now ends at the fold after its last day, so the last day's match is
// stored (one more) and the season-end news carries that date.
const RECORDED: Record<string, string> = {
  matches: 'cf7bb9163348c2f1',
  events: 'c93c7ad59c046c2f',
  seasons: '6870e1005a3b9e33',
  clubs: '45a2da2778054499',
  save: '196cb4fa0580b91b',
  count: '69',
};
