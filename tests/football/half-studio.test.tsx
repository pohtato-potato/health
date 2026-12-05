// Phase 3, task 8: the half-time studio. HalfView sits on the faceless studio painting; the stored-match replay's
// half-time bookend uses the home or away half-time moment painting. No painting is today's markup.
import { headOf } from '../../src/football/store/waiting';
import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { setTargets } from '../../src/db/actions';
import { HealthDB, db, setDatabase } from '../../src/db/db';
import { nextChance, startMatch } from '../../src/football/engine';
import { pausedInput } from '../../src/football/store/paused';
import { finishPaused, kickOff } from '../../src/football/store/play';
import { foundClub } from '../../src/football/store/save';
import { HalfView } from '../../src/screens/football/match/Live';
import { MatchPlayer } from '../../src/screens/football/Match';
import { timeline } from '../../src/screens/football/match/Replay';
import { CHAIN } from '../../src/football/art/tonightArt';
import type { StoredMatch } from '../../src/football/store/tables';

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

  it('the replay half-time bookend uses the home or away half-time painting; none is today’s bookend', async () => {
    await kickOff('2026-11-06');
    const m0 = (await finishPaused({ how: 'skipped' }))!;
    const s = { ...(await save()), moved: true } as never as Awaited<ReturnType<typeof save>>;
    const away: StoredMatch = { ...m0, braboHome: false, home: m0.away, away: m0.home };
    const at = timeline(away.events, !!away.big).find((x) => x.data.bookend === 'halftime')!.at;
    const el = (m: StoredMatch, extra: object) => <MatchPlayer m={m} save={s} at={at} onEnd={() => {}} {...extra} />;
    const a = html(el(away, { built: ['roof'] }));
    expect(a).toMatch(/fb-m-away-(wet|dry)-halftime/);
    expect(a).toContain('b-halftime');
    const h = html(el({ ...m0, braboHome: true, home: m0.home }, { built: [...CHAIN] }));
    expect(h).toContain('fb-m-home-halftime');
    // Before the roof stands (after the move) the stage painting is a dimmed backdrop behind the drawn bookend.
    const dim = html(el({ ...m0, braboHome: true }, { built: [] }));
    expect(dim).toContain('mp-back dim');
    expect(dim).toContain('b-halftime');
    const unmoved = html(<MatchPlayer m={{ ...m0, braboHome: true }} save={{ ...s, moved: false } as never} at={at} onEnd={() => {}} built={['roof']} />);
    expect(unmoved).not.toContain('mp-back');
    expect(unmoved).toContain('b-halftime');
    // Before the half-time bookend, no painting.
    const early = html(<MatchPlayer m={away} save={s} at={0} onEnd={() => {}} built={['roof']} />);
    expect(early).not.toContain('mp-back');
  });
});
