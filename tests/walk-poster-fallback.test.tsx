import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { RoutePoster } from '../src/walk/ui/RoutePoster';

vi.mock('../src/art/manifest', () => ({ ART: {} }));

describe('route poster fallback (empty manifest)', () => {
  it('draws the map card art when the poster is missing', () => {
    const html = renderToStaticMarkup(<RoutePoster id="xuanzang" km={100} kind="band" />);
    expect(html).toContain('walk-art');
    expect(html).not.toContain('walk-poster-col');
  });
});
