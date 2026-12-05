import { useLiveQuery } from 'dexie-react-hooks';
import { clockSize } from '../../../football/fog/fog';
import { scoutIdle, scoutTargets, targetName, type Scout, type ScoutWorld } from '../../../football/scouts/scouts';
import { loadScouts, setAssignment } from '../../../football/store/scouts';

export function ScoutsView({ scouts, world, assign }: {
  scouts: Scout[];
  world: ScoutWorld;
  assign?: (id: Scout['id'], target: string) => void;
}) {
  const targets = scoutTargets(world);
  return (
    <div className="k-page">
      {scouts.map((s) => (
        <section key={s.id} className="k-col" aria-labelledby={`scout-${s.id}`}>
          <div className="k-row">
            <h2 className="k-sect" id={`scout-${s.id}`}>{s.name}</h2>
            <span className="k-q">{s.filled} of {clockSize(s.target)}</span>
          </div>
          <select className="kb-select" aria-label={`${s.name}'s assignment`} value={s.target} onChange={(e) => assign?.(s.id, e.target.value)}>
            {!targets.some((t) => t.id === s.target) && <option value={s.target}>{targetName(world, s.target)}</option>}
            {targets.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          {scouts.some((other) => other.id !== s.id && other.target === s.target) && <span className="k-q">Two scouts share this.</span>}
          {scoutIdle(world, s.target) && <span className="k-q">Nothing left to find here.</span>}
        </section>
      ))}
    </div>
  );
}

export function Scouts() {
  const model = useLiveQuery(loadScouts, []);
  if (model === undefined) return null;
  if (!model) return <p className="fb-s">The scouts start work after the next night plays.</p>;
  return <ScoutsView {...model} assign={(id, target) => void setAssignment(id, target)} />;
}
