import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vitest';
import { db, HealthDB, setDatabase } from '../../src/db/db';
import { addDays, atOn } from '../../src/domain/dates';
import { staffById } from '../../src/football/content/staff';
import { clubById } from '../../src/football/data/load';
import { placesOf } from '../../src/football/players/places';
import { canBuyBack } from '../../src/football/rotation/freeAgents';
import { loadClub } from '../../src/football/store/club';
import { loadSheet, usePlayers, useSheet } from '../../src/football/store/hooks';
import { foundClub } from '../../src/football/store/save';
import { academyHow } from '../../src/screens/football/club/Bits';
import { ClubView } from '../../src/screens/football/club/ClubHome';
import { TeamSheetRoute } from '../../src/screens/football/players/Rotation';
import { UnitRoute } from '../../src/screens/football/players/Screens';
import { fixture2a } from './fixture2a';

vi.mock('../../src/football/store/hooks', { spy: true });

const { date, roster, youth } = fixture2a();
const before = addDays(date, -1);
const { roster: ranked } = placesOf(roster, youth, date);
const former = {
  ...ranked.get('ex:lift-33')!, status: 'left' as const, leftReason: 'unused' as const,
  leftOn: date, freeAgent: { club: 'hul', on: addDays(date, 1) },
};
let serial = 0;

beforeEach(async () => {
  setDatabase(new HealthDB(`squad2a-${++serial}`));
  await foundClub(before, { shirt: 'H1', crest: 'a' });
  await db.fbSave.update('save', { switch2a: { on: date } });
  await db.fbSquad.clear();
  await db.fbSquad.bulkPut(youth.filter((y) => y.axis === 'Shape'));
  await db.fbPlayers.bulkPut([...ranked.values(), former]);
});

async function views(day = date) {
  const sheet = (await loadSheet(day))!;
  vi.mocked(useSheet).mockReturnValue(sheet);
  vi.mocked(usePlayers).mockReturnValue(sheet.players);
  const club = (await loadClub(atOn(day, 720)))!;
  return { sheet, club };
}

it('renders four active Power players before a single collapsed reserve row on the Squad page', async () => {
  const { club } = await views();
  const out = html(<div style={{ width: 360 }}><ClubView c={club} view="squad" /></div>);
  expect(out).toContain('class="k-page bd19-page"');
  const power = out.match(/<section[^>]*aria-labelledby="bd-Power"[\s\S]*?<\/section>/)![0];
  const [active, reserve] = power.split('<details');
  expect(active.match(/aria-label="Lift /g)).toHaveLength(4);
  expect(active).not.toContain('Lift 05');
  expect(reserve).toMatch(/^[^>]*><summary[^>]*>Reserve \(28\)<\/summary>/);
  expect(reserve).not.toMatch(/^[^>]*\bopen\b/);
  expect(reserve).toContain('Lift 05');
  expect(reserve).not.toContain('Lift 33');
});

it('shows the academy place, vacancy copy, and departures with their date and club', async () => {
  const { club } = await views();
  const out = html(<ClubView c={club} view="squad" />);
  expect(out).toMatch(/Shape youngster[\s\S]*?>Academy</);
  expect(out).toContain('Rest has 3 players; a trialist tied to sleep would take the fourth place.');
  expect(out).toContain('Routine has 3 players; a trialist tied to checklist would take the fourth place.');
  const formerSection = out.match(/<section[^>]*aria-label="Former players"[\s\S]*?<\/section>/)![0];
  expect(formerSection).toContain(former.name);
  expect(formerSection).toMatch(/<time datetime="2026-12-05">5 Dec 2026<\/time>/i);
  expect(formerSection).toContain(clubById(former.freeAgent.club).name);
});

it('shows the same fourth place and reserve rows on the unit routes', async () => {
  await views();
  const shape = html(<UnitRoute unit="Shape" />);
  expect(shape).toContain('class="k-page ur19-page"');
  expect(shape).toContain('Shape youngster');
  expect(shape).toContain('>Academy<');
  const power = html(<UnitRoute unit="Power" />);
  expect(power).toMatch(/<details[^>]*><summary[^>]*>Reserve \(28\)<\/summary>/);
  expect(power).toContain('Former players');
});

it('offers the four eligible players per unit in the picker, including a marked academy place', async () => {
  await views();
  const out = html(<TeamSheetRoute />);
  for (const unit of ['Power', 'Fuel', 'Shape']) {
    const panel = out.match(new RegExp(`<section[^>]*aria-label="${unit} starters"[\\s\\S]*?</section>`))![0];
    expect(panel.match(/class="ks-tok[ "]/g)).toHaveLength(4);
  }
  expect(out).toContain('Shape youngster · Academy');
  expect(out).not.toContain('Lift 05');
  expect(out).not.toContain(former.name);
});

it('keeps the legacy binder and uncapped picker before the switch', async () => {
  await db.fbPlayers.bulkPut([...roster.values(), former]);
  const { club } = await views(before);
  const out = html(<ClubView c={club} view="squad" />);
  expect(out).toContain('class="bd19-c');
  expect(out).toContain('Lift 05');
  expect(out).not.toMatch(/<details|Former players|would take the fourth place|Shape youngster/);
  expect(html(<TeamSheetRoute />)).toContain('Lift 05');
});

it('describes nightly growth and promotion in academy and staff help', () => {
  for (const copy of [academyHow(true).steps.map((s) => s.line).join(' '), staffById('youth-director')!.text]) {
    expect(copy).toMatch(/about 1 (?:growth )?a night/);
    expect(copy).toMatch(/double[ds].*kept bedtime/);
    expect(copy).toContain('12 linked sessions and 12 growth');
  }
});

it('tells the user how to make an exercise eligible for its buy-back', () => {
  expect(canBuyBack(former, 100, 6).why).toBe("Do the exercise again (it must be in the coach's plan) first.");
});
