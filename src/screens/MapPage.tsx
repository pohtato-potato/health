import { useMemo } from 'react';
import { useAllDays, useSettings, useToday } from '../db/hooks';
import { useRoute } from '../router';
import { usualAndBig } from '../walk/page';
import { stateAt, walkDays } from '../walk/map/model';
import { journeyStart } from './Journey';
import { Head } from './walk/map/Bits';
import { WalkMap } from './walk/map/WalkMap';
import './walk/map/walk-map.css';

/** The map's own page, at #/map. `?v=india` opens it on all of India. */
export function MapPage() {
  const today = useToday();
  const days = useAllDays();
  const settings = useSettings();
  const v = useRoute().params.get('v');
  const walk = useMemo(() => (days && settings ? walkDays(days, journeyStart(settings, days), today) : undefined), [days, settings, today]);
  if (!walk || !days) return <div className="page" />;
  return (
    <div className="page wkp">
      <Head title="The map" sub={stateAt(walk.km)} />
      <WalkMap walk={walk} usualKm={usualAndBig(days, today).usualKm} full start={v === 'india' || v === 'road' ? v : 'near'} />
      <ul className="wk-key">
        <li><i className="walked" aria-hidden="true" />Walked, brighter on longer days</li>
        <li><i className="missed" aria-hidden="true" />A missed day</li>
        <li><i className="coming" aria-hidden="true" />Still to come</li>
        <li><i className="passed" aria-hidden="true" />Place passed</li>
        <li><i className="later" aria-hidden="true" />Place ahead</li>
        <li><i className="state" aria-hidden="true" />State walked into</li>
      </ul>
    </div>
  );
}
