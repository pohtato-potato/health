import type { CSSProperties, ReactNode } from 'react';
import { Painting, paintingUrl } from '../../ui/Painting';
import { routeById, type RouteDef } from '../catalogue';
import { RouteArt } from './RouteArt';

/** How much of the poster is in colour: it climbs with distance walked, not with the line's shape. */
export function posterFrac(def: Pick<RouteDef, 'km'>, km: number): number {
  return Math.max(0, Math.min(1, km / def.km));
}

/**
 * A route's painted poster, grey and faded, with colour rising from the bottom as you walk. `fill` colours the
 * rest in over 1.6 s (the finish). `crossedFrom` is the km at the start of today: named places passed since then
 * give one 600 ms brightening pulse.
 */
export function RoutePoster({ id, km, kind = 'hero', fill = false, crossedFrom }: { id: string; km: number; kind?: 'hero' | 'band' | 'thumb'; fill?: boolean; crossedFrom?: number }): ReactNode {
  const def = routeById(id);
  const artId = `route-${id}`;
  if (!def || !paintingUrl(artId)) return <RouteArt id={id} km={km} kind={kind} />;
  const frac = posterFrac(def, km);
  const pulses = crossedFrom === undefined ? [] : def.places.filter((p) => p.label && p.km > crossedFrom && p.km <= km);
  return (
    <div className={`walk-poster ${kind}${fill ? ' walk-poster-fill' : ''}`} style={{ '--p': `${frac * 100}%` } as CSSProperties}>
      <Painting id={artId} className="walk-poster-grey" eager={kind === 'hero'} fallback={<RouteArt id={id} km={km} kind={kind} />} />
      <Painting id={artId} className="walk-poster-col" eager={kind === 'hero'} />
      {pulses.map((p) => (
        <i key={p.name} className="walk-poster-pulse" style={{ '--at': `${posterFrac(def, p.km) * 100}%` } as CSSProperties} aria-hidden="true" />
      ))}
    </div>
  );
}
