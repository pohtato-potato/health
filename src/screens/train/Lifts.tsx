// All lifts (board 5): each exercise's best, how far it has come, and its climb. Cards you earned sit under them.
import { cardBack, cardFor, TIERS } from '../../domain/cards';
import { fmtDayMonth } from '../../domain/format';
import { allExercises, valueOfSet } from '../../domain/plan';
import { loadWords } from '../../domain/setText';
import { POSES, poseFor } from '../../domain/poses';
import { heavier, lifts, type Lift } from '../../domain/trainLog';
import { go } from '../../router';
import { CardsRow } from './ExerciseCard';
import { nSets, TrainPage, useTrain } from './shared';

const SIDE = { L: ', left', R: ', right', both: '' };
const load = (s: Lift['best']) => (s.loadKg !== null ? loadWords(s.loadKg, s.loadUnit) : `${valueOfSet(s) ?? 0}${s.seconds !== undefined ? ' s' : ' reps'}`);

export function LiftsPage() {
  const t = useTrain();
  if (!t) return <TrainPage title="All lifts">{null}</TrainPage>;
  const all = lifts(t.sets, t.sessions).sort((a, b) => a.last.exercise.localeCompare(b.last.exercise) || a.key.localeCompare(b.key));
  const byEx = new Map<string, typeof t.sets>();
  for (const s of t.sets) byEx.set(s.exerciseId, [...(byEx.get(s.exerciseId) ?? []), s]);
  return (
    <TrainPage title="All lifts" sub={all.length ? undefined : 'Nothing lifted yet'}>
      <div className="tl-log-page">
        {!all.length && <p>Your lifts appear here after your first workout.</p>}
        {all.map((l) => {
          const first = l.tops[0];
          const gain = first.loadKg !== null && l.best.loadKg !== null && !l.best.loadUnit?.startsWith('assist') ? +(l.best.loadKg - first.loadKg).toFixed(3) : 0;
          const reps = l.tops.map((s) => valueOfSet(s) ?? 0);
          const flat = new Set(l.tops.map((s) => s.loadKg)).size < 2;
          const values = l.tops.map((s, i) => (flat ? reps[i] : s.loadKg ?? 0)).slice(-10);
          const low = Math.min(...values) * 0.7, span = Math.max(...values) - low || 1;
          const bestReps = l.tops.filter((s) => s.loadKg === l.best.loadKg).sort(heavier)[0];
          return (
            <button type="button" className="tl-liftcard" key={l.key} onClick={() => go('/guide', { ex: l.last.exerciseId })}>
              <h3>{l.last.exercise}{SIDE[l.last.side]}</h3>
              <b className="tl-lift">{load(l.best)}</b>
              {gain > 0 && <span className="tl-up">Up {loadWords(gain, l.best.loadUnit)} from {load(first)} on {fmtDayMonth(first.date)}.</span>}
              <small>Best set of {valueOfSet(bestReps)} {bestReps.seconds !== undefined ? 'seconds' : 'reps'}, {fmtDayMonth(bestReps.date)}. {l.tops.length === 1 ? 'Done once.' : `Done ${l.tops.length} times.`}</small>
              {values.length > 1 && (
                <span className="tl-climb" aria-hidden="true">
                  {values.map((v, i) => <i key={i} style={{ height: `${20 + ((v - low) / span) * 80}%` }} />)}
                </span>
              )}
            </button>
          );
        })}
        {t.plan && (
          <div className="tl-cardsrow">
            <CardsRow
              cards={[...new Map(allExercises(t.plan).map((e) => [e.id, e])).values()]
                .map((ex) => {
                  const mine = byEx.get(ex.id) ?? [];
                  return { ex, card: cardFor(ex, mine), back: cardBack(mine) };
                })
                .filter((c) => c.card.logged)
                .sort((a, b) => TIERS.indexOf(b.card.tier) - TIERS.indexOf(a.card.tier) || a.ex.name.localeCompare(b.ex.name))
                .map(({ ex, card, back }) => ({ key: ex.id, name: ex.name, pose: POSES[poseFor(ex)], tier: card.tier, next: card.next, seed: ex.id, back }))}
            />
          </div>
        )}
        {all.length > 0 && <small>{all.length} {all.length === 1 ? 'lift' : 'lifts'}, {nSets(t.sets.filter((s) => !s.skipped && !s.drop).length)} in all.</small>}
      </div>
    </TrainPage>
  );
}
