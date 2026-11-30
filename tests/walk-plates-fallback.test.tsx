import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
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
});
