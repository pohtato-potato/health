import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { writeFileSync } from 'node:fs';
import { REGIONS } from '../src/ui/light';
import { landmarkFor } from '../src/walk/art/landmarks';
import { Layered } from '../src/walk/art/Layered';

vi.mock('../src/art/manifest', () => ({ ART: {} }));

describe('walk plates fallback (empty manifest)', () => {
  it('draws the sky, far and mid land exactly as before', () => {
    const html = renderToStaticMarkup(<Layered region="plains" part="day" landmark={landmarkFor('Delhi')} />);
    expect(html).toContain('class="ls-far"');
    expect(html).toContain('class="ls-mid"');
    expect(html).toContain('<rect width="360"');
    expect(html).not.toContain('<image');
    expect(html).not.toContain('ls-wash');
  });
  it('dump', () => {
    if (!process.env.DUMP) return;
    const out: string[] = [];
    for (const r of REGIONS) for (const p of ['dawn', 'day', 'dusk', 'night'] as const)
      out.push(renderToStaticMarkup(<Layered region={r} part={p} todayKm={8} stone landmark={landmarkFor('Delhi')} moon={{ phase: 0.3, full: false, shower: true }} />).replace(/:r[0-9a-z]+:/g, 'ID'));
    writeFileSync(process.env.DUMP, out.join('\n'));
    expect(true).toBe(true);
  });
});
