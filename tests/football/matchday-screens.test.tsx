// Matchday depth, the screens (spec 2026-11-12 §3): the waiting match, before kick-off, a call, half-time, full time.
import './helpers/legacyWorld1';
import { headOf } from '../../src/football/store/waiting';
import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { setTargets } from '../../src/db/actions';
import { HealthDB, db, setDatabase } from '../../src/db/db';
import { nextChance, startMatch } from '../../src/football/engine';
import { loadTonight } from '../../src/football/store/hooks';
import { pausedInput } from '../../src/football/store/paused';
import { finishPaused, kickOff } from '../../src/football/store/play';
import { foundClub } from '../../src/football/store/save';
import { FullTimeView, fullTimeMoment } from '../../src/screens/football/FullTime';
import { CallView, GoalView, HalfView, PreKickOff, WonderSaveView } from '../../src/screens/football/match/Live';
import { PickOfThree } from '../../src/screens/football/match/MatchBits';
import { TonightView } from '../../src/screens/football/Tonight';
import type { Tonight as TonightData } from '../../src/football/store/hooks';

/** A pending moment (opening night) shows alone on Tonight (look pass L4); clear it to see the rest. */
const calm = (t: TonightData): TonightData => ({ ...t, save: { ...t.save, openings: [] } });


let n = 0;
beforeEach(async () => {
  setDatabase(new HealthDB(`fb-matchday-${++n}`));
  await db.open();
  await setTargets({ kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 8000, waterMl: 0, sleepMin: 450, sessionsPerWeek: 3 }, '2026-01-01');
  await foundClub('2026-11-06', { shirt: 'H1', crest: 'a' });
});
const save = async () => (await db.fbSave.get('save'))!;

describe('matchday screens', () => {
  it('the morning after: last night waits with Watch and Skip, and no score', async () => {
    await kickOff('2026-11-06');
    const t = (await loadTonight('2026-11-07'))!;
    const out = html(<TonightView t={calm(t)} />);
    expect(out).toContain('Last night');
    expect(out).toMatch(/>Watch</);
    expect(out).toMatch(/>Skip</);
    expect(out).not.toMatch(/class="fb-score"/);
  });
  it('Tonight shows the plan with tempo and width in place of the plain tactic picker', async () => {
    const t = (await loadTonight('2026-11-06'))!;
    const out = html(<TonightView t={calm(t)} />);
    expect(out).toContain('Plan');
    expect(out).toContain('Tempo');
    expect(out).toContain('Width');
    expect(out).toContain('Not scouted yet');
    expect(out).not.toContain('Tonight’s tactic');
  });
  it('before kick-off: the club, the plan, the eleven as dots and Kick off', async () => {
    await kickOff('2026-11-06');
    const s = await save();
    const out = html(<PreKickOff p={headOf(s)!} save={s} onKickOff={() => {}} onSkip={() => {}} />);
    for (const x of ['Your plan', 'Press', 'Hold', 'Counter', 'Tempo', 'Width', 'Your eleven', 'Kick off', 'Skip to the result']) expect(out).toContain(x);
    expect(out).toContain('md-dots');
  });
  it('before kick-off with paintings: the walk-out plays first, then the line-up sits behind the plan; none, today\u2019s screen', async () => {
    await kickOff('2026-11-06');
    const s = { ...(await save()), moved: true } as never as Awaited<ReturnType<typeof save>>;
    const p = { ...headOf(s)!, prep: { ...headOf(s)!.prep, braboHome: false } };
    const el = (extra: object) => <PreKickOff p={p} save={s} onKickOff={() => {}} onSkip={() => {}} {...extra} />;
    const walk = html(el({ built: ['roof'] }));
    expect(walk).toMatch(/fb-m-away-(wet|dry)-walkout/);
    expect(walk).toContain('lt-walk');
    expect(walk).not.toContain('Your eleven');
    const line = html(el({ built: ['roof'], skipWalkout: true }));
    expect(line).toMatch(/fb-m-away-(wet|dry)-lineup/);
    expect(line).not.toContain('lt-walk');
    expect(line).toContain('Your eleven');
    expect(line).toContain('Kick off');
    const none = html(<PreKickOff p={{ ...p, prep: { ...p.prep, braboHome: true } }} save={{ ...s, moved: false } as never} built={['roof']} onKickOff={() => {}} onSkip={() => {}} />);
    expect(none).not.toContain('mp-back');
    expect(none).not.toContain('lt-walk');
    expect(none).toContain('Your eleven');
  });
  it('the walk-out plays once per match: a second mount goes straight to the line-up', async () => {
    await kickOff('2026-11-06');
    const s = { ...(await save()), moved: true } as never as Awaited<ReturnType<typeof save>>;
    const p = { ...headOf(s)!, id: 'once-only', prep: { ...headOf(s)!.prep, braboHome: false } };
    const el = () => <PreKickOff p={p} save={s} built={['roof']} onKickOff={() => {}} onSkip={() => {}} />;
    expect(html(el())).toContain('lt-walk');
    const again = html(el());
    expect(again).not.toContain('lt-walk');
    expect(again).toMatch(/fb-m-away-(wet|dry)-lineup/);
  });
  it('a call: the minute, call n of m, three options with their odds, and the assistant takes the best odds', async () => {
    await kickOff('2026-11-06');
    const s = await save();
    const st = startMatch(pausedInput(headOf(s)!, s, { watch: true, halfSeen: true }));
    while (nextChance(st)) { /* to the first call */ }
    expect(st.stop?.kind).toBe('call');
    const offer = st.stop!.kind === 'call' ? st.stop!.offer : undefined;
    const out = html(<CallView offer={offer!} p={headOf(s)!} save={s} chances={st.chances} onPick={() => {}} />);
    expect(out).toContain(`Call 1 of ${offer!.of}`);
    expect(out).toContain('<b>Shoot</b>');
    expect(out).toContain('Keep the ball');
    expect(out).toContain(`${offer!.options[0].pct}%`);
    expect(out).toContain('Your assistant takes the best odds');
    // Part 6 (spec 6.2): the call is the frozen picture framed, with three slabs below that lead with their chance. The O44 shapes on
    // the pitch are the frame's fallback when the painting is missing (frozen-call.test.tsx).
    expect(out).toContain('data-art="fb-live-call-freeze"');
    expect(out).toContain(`<b class="mx-pct fig">${offer!.options[0].pct}%</b>`);
    expect(out).toContain(`<b class="mx-pct fig">${offer!.options[1].pct}%</b>`);
    expect(out).toContain('<b class="mx-pct fig mx-word">Safe</b>');
    expect(out).not.toContain('middle road');
  });
  it('half-time: the studio, the shot map so far, and Change the plan?', async () => {
    await kickOff('2026-11-06');
    const s = await save();
    const st = startMatch(pausedInput(headOf(s)!, s, { watch: true, picks: ['take', 'take', 'take'] }));
    while (nextChance(st)) { /* to half-time */ }
    const out = html(<HalfView p={headOf(s)!} save={s} chances={st.chances} score={[0, 0]} onGo={() => {}} />);
    for (const x of ['Half-time', 'The Gremlin', 'The pundit', 'Chances', 'Expected goals', 'Change the plan?', 'Second half']) expect(out).toContain(x);
  });
  it('full time: the strip, the shot map, the calls, and after a win the pick of three', async () => {
    await kickOff('2026-11-06');
    const m = (await finishPaused({ how: 'skipped' }))!;
    const s = await save();
    const out = html(<FullTimeView m={m} save={s} />);
    expect(out).toContain('mt-strip');
    expect(out).toContain('md-shots');
    expect(out).toContain('your assistant');
    const pick = html(<PickOfThree matchId="x" pick={{ tiles: [{ kind: 'card', axis: 'Pace' }, { kind: 'scout', club: 'hul' }, { kind: 'research', n: 2 }] }} name={() => 'Hull'} />);
    expect(pick).toContain('A win. Take one.');
    expect(pick.match(/<button/g)).toHaveLength(3);
  });

  describe('painted moments (Phase 3, task 3)', () => {
    const ROOF = ['river-end', 'crane-stand', 'dock-end', 'floodlights', 'roof'];
    const ev = (extra: object) => ({ minute: 34, side: 'atk', type: 'Tap-in', mods: [], values: {}, reach: 1, pct: 40, land: [0, 0], ok: true, glDist: null, kept: false, ...extra }) as never;
    const setup = async (home: boolean) => {
      await kickOff('2026-11-06');
      const s = { ...(await save()), moved: true } as never as Awaited<ReturnType<typeof save>>;
      const p = { ...headOf(s)!, prep: { ...headOf(s)!.prep, braboHome: home } };
      return { s, p };
    };

    it('home at the finished ground: our goal is painted full, with the sequence from the dark over it', async () => {
      const { s, p } = await setup(true);
      const out = html(<GoalView c={ev({})} p={p} save={s} score={[2, 1]} mine={[34]} built={ROOF} onOn={() => {}} />);
      expect(out).toContain('fb-m-home-goal');
      expect(out).toContain('mx-gstack');
      expect(out).toContain('class="mp-back full"');
    });

    it('a screamer and a late winner pick their own paintings; an early goal does not', async () => {
      const { s, p } = await setup(true);
      expect(html(<GoalView c={ev({ tag: 'SCREAMER' })} p={p} save={s} score={[1, 0]} mine={[34]} built={ROOF} onOn={() => {}} />)).toContain('fb-m-home-screamer');
      const late = ev({ minute: 90 });
      const lw = html(<GoalView c={late} p={p} save={s} score={[2, 2]} chances={[late]} mine={[90]} built={ROOF} onOn={() => {}} />);
      expect(lw).not.toContain('LATE WINNER');
      const won = html(<GoalView c={late} p={p} save={s} score={[2, 1]} chances={[ev({ minute: 12 }), ev({ minute: 40, side: 'def', ok: false }), late]} mine={[90]} built={ROOF} onOn={() => {}} />);
      expect(won).toContain('fb-m-home-late-winner');
      expect(won).toContain('LATE WINNER');
      // Judged on the goal's own score: 0-0, 1-0 at 88', then 2-0 gives only the first goal the beat.
      const g88 = ev({ minute: 88 }), g90 = ev({ minute: 90 });
      expect(html(<GoalView c={g88} p={p} save={s} score={[1, 0]} mine={[88]} built={ROOF} onOn={() => {}} />)).toContain('LATE WINNER');
      expect(html(<GoalView c={g90} p={p} save={s} score={[2, 0]} mine={[88, 90]} built={ROOF} onOn={() => {}} />)).not.toContain('LATE WINNER');
      // 1-0, they equalise at 88', we score at 89': the winner.
      expect(html(<GoalView c={ev({ minute: 89 })} p={p} save={s} score={[2, 1]} mine={[89]} built={ROOF} onOn={() => {}} />)).toContain('LATE WINNER');
    });

    it('their goal is the concede painting, in rose, with the same staging', async () => {
      const { s, p } = await setup(true);
      const out = html(<GoalView c={ev({ side: 'def', ok: false })} p={p} save={s} score={[0, 1]} mine={[]} built={ROOF} onOn={() => {}} />);
      expect(out).toContain('fb-m-home-concede');
      expect(out).toContain('mx-goal them');
      expect(out).toContain('They score');
      expect(out).toContain('mp-back full rose');
    });

    it('before the roof is built a home moment dims the stage painting behind today’s graphics', async () => {
      const { s, p } = await setup(true);
      const out = html(<GoalView c={ev({})} p={p} save={s} score={[1, 0]} mine={[34]} built={['river-end']} onOn={() => {}} />);
      expect(out).toContain('fb-home-s2-r4');
      expect(out).toContain('mp-back dim');
      expect(out).toContain('mx-goal us');
    });

    it('away moments use the weather set; before the move there is no painting and today’s screen stands', async () => {
      const { s, p } = await setup(false);
      expect(html(<GoalView c={ev({})} p={p} save={s} score={[1, 0]} mine={[34]} built={ROOF} onOn={() => {}} />)).toMatch(/fb-m-away-(wet|dry)-goal/);
      const home = await setup(true);
      const out = html(<GoalView c={ev({})} p={home.p} save={{ ...home.s, moved: false } as never} score={[1, 0]} mine={[34]} built={ROOF} onOn={() => {}} />);
      expect(out).not.toContain('mp-back');
      expect(out).toContain('mx-goal us');
    });

    it('the wonder save sits on its painting', async () => {
      const { s, p } = await setup(true);
      const out = html(<WonderSaveView c={ev({ side: 'def', ok: true, pct: 20, values: { Pace: 5, Power: 5, Fuel: 5, Skill: 5, Heart: 5, Mind: 5 } })} p={p} save={s} score={[1, 0]} built={ROOF} onOn={() => {}} />);
      expect(out).toContain('fb-m-home-save');
      expect(out).toContain('Wonder save');
    });

    it('full time takes the won, drawn or lost painting, and the penalties one after a shootout', async () => {
      await kickOff('2026-11-06');
      const m = (await finishPaused({ how: 'skipped' }))!;
      const s = { ...(await save()), moved: true } as never as Awaited<ReturnType<typeof save>>;
      const at = (r: 'W' | 'D' | 'L', pens?: [number, number]) => html(<FullTimeView m={{ ...m, braboHome: true, home: m.braboHome ? m.home : m.away, result: r, pens }} save={s} built={ROOF} />);
      expect(at('W')).toContain('fb-m-home-ft-win');
      expect(at('D')).toContain('fb-m-home-ft-draw');
      expect(at('L')).toContain('fb-m-home-ft-loss');
      expect(at('W', [4, 3])).toContain('fb-m-home-pens-won');
      expect(at('L', [3, 4])).toContain('fb-m-home-pens-lost');
      expect(html(<FullTimeView m={m} save={{ ...s, moved: false } as never} built={ROOF} />)).not.toContain('mp-back');
      expect(fullTimeMoment({ result: 'D' })).toBe('ft-draw');
    });
  });
});
