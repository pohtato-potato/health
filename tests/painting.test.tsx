import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ART } from '../src/art/manifest';
import { Painting, paintingUrl } from '../src/ui/Painting';

describe('the Painting component', () => {
  it('draws a known painting', () => {
    const html = renderToStaticMarkup(<Painting id="walk-plains-day" />);
    expect(html).toContain(`src="/art/walk/walk-plains-day.webp?v=${ART['walk-plains-day'].v}"`);
    expect(html).toContain('loading="lazy"');
    expect(html).toContain('decoding="async"');
    expect(html).toContain('width="1440"');
    expect(html).toContain('alt=""');
    expect(html).toContain('class="painting"');
  });
  it('eager skips lazy', () => {
    expect(renderToStaticMarkup(<Painting id="walk-plains-day" eager />)).not.toContain('loading="lazy"');
  });
  it('unknown id shows the fallback', () => {
    const html = renderToStaticMarkup(<Painting id="nope" fallback={<svg data-x="fb" />} />);
    expect(html).toContain('data-x="fb"');
    expect(html).not.toContain('<img');
  });
  it('unknown id with no fallback renders nothing', () => {
    expect(renderToStaticMarkup(<Painting id="nope" />)).toBe('');
  });
  it('paintingUrl', () => {
    expect(paintingUrl('walk-plains-day')).toMatch(/art\/walk\/walk-plains-day\.webp\?v=[0-9a-f]{8}$/);
    expect(paintingUrl('nope')).toBeNull();
  });
});
