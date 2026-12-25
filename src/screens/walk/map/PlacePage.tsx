import { useEffect, useMemo } from 'react';
import { useAllDays, useSettings, useToday } from '../../../db/hooks';
import { fmtInt, fmtDayMonth } from '../../../domain/format';
import { go, useRoute } from '../../../router';
import { STRETCHES } from '../../../walk/content';
import { usualAndBig } from '../../../walk/page';
import { stretchAt } from '../../../walk/road';
import { KIND_WORDS } from '../../../walk/map/kinds';
import { PLACES, inDays, kmAhead, passedOn, walkDays, whenLine } from '../../../walk/map/model';
import { journeyStart } from '../../../domain/journeyClock';
import { Sources } from '../Sources';
import { Chevron, Glyph, Head } from './Bits';
import './walk-map.css';

/** One place on the road, at #/stop?id=: its drawing, when you passed it or how far it is, and what's there. */
export function PlacePage() {
  const id = useRoute().params.get('id');
  const today = useToday();
  const days = useAllDays();
  const settings = useSettings();
  const walk = useMemo(() => (days && settings ? walkDays(days, journeyStart(settings, days), today) : undefined), [days, settings, today]);
  useEffect(() => {
    if (!id) go('/places', undefined, { replace: true });
  }, [id]);
  if (!id || !walk || !days) return <div className="page" />;
  const i = PLACES.findIndex((p) => p.id === id);
  const p = PLACES[i];
  if (!p)
    return (
      <div className="page wkp">
        <Head title="Not on the road" sub="That place isn't written yet." />
        <div className="wk-pad">
          <button type="button" className="wk-btn wide" onClick={() => go('/places')}>
            Every place
          </button>
        </div>
      </div>
    );
  const done = p.km <= walk.km;
  const stretch = stretchAt(p.km, STRETCHES);
  const usual = usualAndBig(days, today).usualKm;
  // Prev and next replace this page, so Back leaves the places altogether.
  const to = (pid: string) => go('/stop', { id: pid }, { replace: true });
  return (
    <div className="page wkp">
      <Head title={KIND_WORDS[p.kind]} sub={whenLine(walk, p.km)} />
      <div className={`wk-art${done ? ' on' : ''}`}>
        <Glyph kind={p.kind} size={180} />
      </div>
      <div className="wk-text">
        <h1>{p.name}</h1>
        <p className="wk-lead">
          {done
            ? `You walked past on ${fmtDayMonth(passedOn(walk, p.km)!)}, ${fmtInt(p.km)} km from Delhi.`
            : `${fmtInt(kmAhead(walk.km, p.km))} km ahead. You should reach it ${inDays(p.km - walk.km, usual)}.`}
        </p>
        {p.facts.map((f) => (
          <p key={f}>{f}</p>
        ))}
        {stretch && (
          <button type="button" className="wk-btn wide" onClick={() => go('/stretch', { id: stretch.id })}>
            Read about {stretch.name}
          </button>
        )}
      </div>
      <div className="wk-pair">
        {i > 0 && (
          <button type="button" className="wk-btn prev" onClick={() => to(PLACES[i - 1].id)}>
            <Chevron left />
            <span>{PLACES[i - 1].name}</span>
          </button>
        )}
        {PLACES[i + 1] && (
          <button type="button" className="wk-btn next" onClick={() => to(PLACES[i + 1].id)}>
            <span>{PLACES[i + 1].name}</span>
            <Chevron />
          </button>
        )}
      </div>
      <Sources sources={p.sources} />
    </div>
  );
}
