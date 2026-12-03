import { Scene, Frame } from '../../ui/Scene';
import { RESULT_INK, TIER_INK, WORKOUT_INK, WORKOUT_NAME, WORKOUT_ON_INK, WORKOUT_TEXT_INK, type WorkoutKey } from '../../ui/inks';
import { crestSvg } from '../../football/art/crest';

// Visual check for the art-led foundations. Sample values only.
const KEYS: WorkoutKey[] = ['A', 'B', 'G1', 'G2'];
const metric = (c: string, n: string, w: string) => (
  <div><div className="fig" style={{ fontSize: 40, lineHeight: 1, color: c }}>{n}</div><span style={{ fontSize: 14 }}>{w}</span></div>
);

export function SceneCheck() {
  return (
    <div className="page scene-check">
      <Scene painting="walk-plains-night" focal="40% 40%" grade="saturate(.7) brightness(.9)" alt="Plains at night" scrim>
        <div style={{ display: 'flex', gap: 24 }}>
          {metric('var(--kcal)', '1,840', 'calories')}
          {metric('var(--protein)', '92', 'protein')}
          {metric('var(--steps)', '7,410', 'steps')}
          {metric('var(--sleep)', '7:20', 'sleep')}
        </div>
      </Scene>
      <h2 style={{ fontFamily: 'var(--serif)', margin: 0 }}>A framed picture</h2>
      <Frame painting="walk-coast-day" alt="A coast by day" height={200} crest={<div className="crest-ground" dangerouslySetInnerHTML={{ __html: crestSvg(5, 'a', 36) }} />} caption={<><span className="fig" style={{ fontSize: 22 }}>12 km</span><span>Caption text sits on the fade</span></>} />
      <Frame painting="no-such-painting" alt="Missing on purpose" height={90} caption="Missing picture: plain ground, no broken icon" />
      <h2 style={{ fontFamily: 'var(--serif)', margin: 0 }}>Workouts</h2>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        {KEYS.map((k) => (
          <div key={k} style={{ background: WORKOUT_INK[k], color: WORKOUT_ON_INK[k], borderRadius: 14, padding: 14 }}>
            <div style={{ fontFamily: 'var(--serif)', fontSize: 28 }}>{WORKOUT_NAME[k]}</div>
            <span style={{ fontSize: 14 }}>fill and its text</span>
            <div style={{ color: WORKOUT_TEXT_INK[k], background: 'var(--ink)', borderRadius: 8, padding: '2px 8px', marginTop: 6, fontSize: 14 }}>as text on the page</div>
          </div>
        ))}
      </div>
      <h2 style={{ fontFamily: 'var(--serif)', margin: 0 }}>Results</h2>
      <div style={{ display: 'flex', gap: 22 }}>
        {(['win', 'draw', 'loss'] as const).map((r) => (
          <div key={r}><div className="fig" style={{ fontSize: 48, lineHeight: 1, color: RESULT_INK[r] }}>{r === 'win' ? 58 : r === 'draw' ? 21 : 22}</div><span style={{ fontSize: 14 }}>{r === 'win' ? 'Win' : r === 'draw' ? 'Draw' : 'Loss'}</span></div>
        ))}
      </div>
      <h2 style={{ fontFamily: 'var(--serif)', margin: 0 }}>Card tiers</h2>
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
        {Object.entries(TIER_INK).map(([w, c]) => <span key={w} style={{ color: c, fontSize: 15 }}>{w}</span>)}
        <span style={{ color: 'var(--gold)', fontSize: 15 }}>Gold: records only</span>
      </div>
      <h2 style={{ fontFamily: 'var(--serif)', margin: 0 }}>Crest on its ground</h2>
      <div className="crest-ground" style={{ alignSelf: 'flex-start' }} dangerouslySetInnerHTML={{ __html: crestSvg(5, 'a', 64) }} />
    </div>
  );
}
