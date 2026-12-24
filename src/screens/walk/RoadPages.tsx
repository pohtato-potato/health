import { useAllDays, useSettings, useToday } from '../../db/hooks';
import { spokenLine } from '../../domain/voice';
import { fmtInt } from '../../domain/format';
import { regionAt } from '../../domain/regions';
import { kmFromSteps } from '../../domain/walk';
import { back, go, useRoute } from '../../router';
import { STRETCHES } from '../../walk/content';
import { auroraFor } from '../../walk/page';
import { stepsByDay } from '../../walk/runs';
import { Bar, Empty, Head } from './map/Bits';
import { WalkFrame } from './WalkFrame';
import { StretchView } from './StretchView';

/** A stretch's long page, at #/stretch?id=…, with how far through it you are. */
export function StretchPage() {
  const id = useRoute().params.get('id');
  const settings = useSettings();
  const today = useToday();
  const days = useAllDays();
  const s = STRETCHES.find((x) => x.id === id);
  if (!days) return <div className="page" />;
  const km = kmFromSteps([...stepsByDay(days).values()].reduce((a, b) => a + b, 0));
  if (!s)
    return (
      <WalkFrame as="main" tint={auroraFor(regionAt(km))}>
        <Empty title="No stretch here yet" line="This part of the road isn't written yet. The places along it are." kind="border" action="Every place" onAction={() => go('/places', {}, { replace: true })} />
      </WalkFrame>
    );
  const long = s.toKm - s.fromKm;
  const walked = Math.max(0, Math.min(long, km - s.fromKm));
  return (
    <WalkFrame as="main" tint={auroraFor(regionAt(s.fromKm))}>
      <Head title="The stretch" sub={km < s.fromKm ? `Starts ${fmtInt(s.fromKm - km)} km ahead` : `${fmtInt(walked)} of ${fmtInt(long)} km walked`} />
      <Bar done={walked / long} />
      <StretchView stretch={s} onBack={() => back('/walk')} />
      {settings && <p className="walk-sub">{spokenLine(settings, today, 'stretch', s.id + today)}</p>}
    </WalkFrame>
  );
}
