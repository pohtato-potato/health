// Phase 3, task 8: the half-time studio. HalfView sits on the faceless studio painting; 
import './helpers/legacyWorld1';
import { headOf } from '../../src/football/store/waiting';
import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { setTargets } from '../../src/db/actions';
import { HealthDB, db, setDatabase } from '../../src/db/db';
import { nextChance, startMatch } from '../../src/football/engine';
import { pausedInput } from '../../src/football/store/paused';
import { kickOff } from '../../src/football/store/play';
import { foundClub } from '../../src/football/store/save';
import { HalfView } from '../../src/screens/football/match/Live';

let n = 0;
beforeEach(async () => {
  setDatabase(new HealthDB(`fb-halfstudio-${++n}`));
  await db.open();
  await setTargets({ kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 8000, waterMl: 0, sleepMin: 450, sessionsPerWeek: 3 }, '2026-01-01');
  await foundClub('2026-11-06', { shirt: 'H1', crest: 'a' });
});
const save = async () => (await db.fbSave.get('save'))!;

describe('the half-time studio', () => {
  it('HalfView sits on the studio painting, with the voices, shot map and plan change over it', async () => {
    await kickOff('2026-11-06');
    const s = await save();
    const st = startMatch(pausedInput(headOf(s)!, s, { watch: true, picks: ['take', 'take', 'take'] }));
    while (nextChance(st)) { /* to half-time */ }
    const out = html(<HalfView p={headOf(s)!} save={s} chances={st.chances} score={[0, 0]} onGo={() => {}} />);
    expect(out).toContain('fb-live-halftime-studio');
    expect(out).toContain('hs-plate');
    expect(out).toContain('lt-half-art');
    for (const x of ['Half-time', 'The Gremlin', 'The pundit', 'Chances', 'Expected goals', 'Change the plan?', 'Second half', 'md-seg3']) expect(out).toContain(x);
  });
});
