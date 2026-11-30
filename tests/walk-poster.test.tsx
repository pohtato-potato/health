import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { DayKey } from '../src/domain/dates';
import { RoutePageView } from '../src/screens/walk/RoutePage';
import { kmFromSteps } from '../src/domain/walk';
import { CATALOGUE } from '../src/walk/catalogue';
import { routeKm } from '../src/walk/runs';
import { RoutePoster, posterFrac } from '../src/walk/ui/RoutePoster';

const def = CATALOGUE.find((r) => r.id === 'xuanzang')!;
const none = () => {};

describe('route poster', () => {
  it('climbs with distance walked, capped at the ends', () => {
    expect(posterFrac(def, 0)).toBe(0);
    expect(posterFrac(def, def.km / 2)).toBe(0.5);
    expect(posterFrac(def, def.km)).toBe(1);
    expect(posterFrac(def, def.km * 2)).toBe(1);
  });

  it('carries --p at 35% of the route, with a faded and a colour layer', () => {
    const html = renderToStaticMarkup(<RoutePoster id={def.id} km={def.km * 0.35} />);
    expect(html).toContain('--p:35%');
    expect(html).toContain('walk-poster-grey');
    expect(html).toContain('walk-poster-col');
  });

  it('pulses only the labelled places crossed since crossedFrom', () => {
    const p = def.places.find((x) => x.label && x.km > 0)!;
    const yes = renderToStaticMarkup(<RoutePoster id={def.id} km={p.km + 1} crossedFrom={p.km - 1} />);
    expect(yes).toContain('walk-poster-pulse');
    const no = renderToStaticMarkup(<RoutePoster id={def.id} km={p.km + 1} crossedFrom={p.km + 0.5} />);
    expect(no).not.toContain('walk-poster-pulse');
    expect(renderToStaticMarkup(<RoutePoster id={def.id} km={p.km + 1} />)).not.toContain('walk-poster-pulse');
  });

  it('animates the fill on finish', () => {
    expect(renderToStaticMarkup(<RoutePoster id={def.id} km={def.km} fill />)).toContain('walk-poster-fill');
  });

  it('shows the poster before the map on the route page', () => {
    const html = renderToStaticMarkup(
      <RoutePageView def={def} run={{ id: def.id, spans: [{ from: '2026-03-01' }] }} km={100} steps={new Map<DayKey, number>()} usualKm={7.4} today="2026-03-20" free={{ challenge: 2, expedition: 2 }} onJoin={none} onDown={none} onUp={none} onPause={none} onResume={none} onTarget={none} onBack={none} />,
    );
    expect(html.indexOf('walk-poster')).toBeGreaterThan(-1);
    expect(html.indexOf('walk-poster')).toBeLessThan(html.indexOf('walk-map'));
  });
});

describe('the route page crossedFrom', () => {
  const place = def.places.find((x) => x.label && x.km > 0)!;
  let big = 1000;
  while (kmFromSteps(big) <= place.km) big *= 2;
  const page = (steps: Map<DayKey, number>, today: DayKey) =>
    renderToStaticMarkup(
      <RoutePageView def={def} run={{ id: def.id, spans: [{ from: '2026-03-01' }] }} km={routeKm({ id: def.id, spans: [{ from: '2026-03-01' }] }, def, steps)} steps={steps} usualKm={7.4} today={today} free={{ challenge: 2, expedition: 2 }} onJoin={none} onDown={none} onUp={none} onPause={none} onResume={none} onTarget={none} onBack={none} />,
    );

  it('pulses a place crossed by today’s steps', () => {
    const steps = new Map<DayKey, number>([['2026-03-18', 500], ['2026-03-20', big]]);
    expect(page(steps, '2026-03-20')).toContain('walk-poster-pulse');
  });

  it('does not pulse a place crossed before today', () => {
    const steps = new Map<DayKey, number>([['2026-03-18', big]]);
    expect(page(steps, '2026-03-20')).not.toContain('walk-poster-pulse');
  });
});
