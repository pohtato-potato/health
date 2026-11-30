import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { REGIONS } from '../src/ui/light';
import { landmarkFor } from '../src/walk/art/landmarks';
import { Layered } from '../src/walk/art/Layered';
import { PLATE_INK, plateFor } from '../src/walk/art/plates';

describe('walk plates', () => {
  it('picks the plate and wash for each hour', () => {
    expect(plateFor('plains', 'dusk')).toEqual({ id: 'walk-plains-day', wash: 'dusk' });
    expect(plateFor('plains', 'dawn')).toEqual({ id: 'walk-plains-day', wash: 'dawn' });
    expect(plateFor('plains', 'day')).toEqual({ id: 'walk-plains-day' });
    expect(plateFor('plains', 'night')?.id).toBe('walk-plains-night');
  });
  it('has ink for every region', () => {
    for (const r of REGIONS) {
      expect(PLATE_INK[r].day).toMatch(/^#[0-9a-f]{6}$/);
      expect(PLATE_INK[r].night).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
  it('draws the plate instead of the land by day', () => {
    const html = renderToStaticMarkup(<Layered region="plains" part="day" landmark={landmarkFor('Delhi')} />);
    expect(html).toMatch(/<image[^>]*href="[^"]*walk-plains-day\.webp\?v=/);
    expect(html).toMatch(/<rect width="360"[^>]*fill="url\(#[^)]*s\)"[^>]*><\/rect><image/);
    expect(html).not.toContain('class="ls-far"');
    expect(html).not.toContain('class="ls-mid"');
    expect(html).toContain('ls-road');
    expect(html).toContain('ls-walker');
    expect(html).not.toContain('ls-glow');
    expect(html).toContain(PLATE_INK.plains.day);
  });
  it('washes dusk and dawn, not day', () => {
    const dusk = renderToStaticMarkup(<Layered region="plains" part="dusk" />);
    expect(dusk).toContain('ls-wash');
    expect(dusk).toContain('mix-blend-mode:multiply');
    expect(renderToStaticMarkup(<Layered region="plains" part="dawn" />)).toContain('mix-blend-mode:overlay');
    expect(renderToStaticMarkup(<Layered region="plains" part="day" />)).not.toContain('ls-wash');
  });
  it('keeps stars and the moon at night', () => {
    const html = renderToStaticMarkup(<Layered region="plains" part="night" moon={{ phase: 0.5, full: true, shower: false }} />);
    expect(html).toContain('ls-stars');
    expect(html).toContain('#f3ecdc');
    expect(html).toContain('walk-plains-night.webp');
  });
  it('draws the lantern walker: satchel by day, lantern and glow by night', () => {
    const day = renderToStaticMarkup(<Layered region="plains" part="day" />);
    expect(day).toContain('r="3.4"');
    expect(day).toContain('fill="#e0a040"');
    expect(day).not.toContain('#ffd27a');
    const night = renderToStaticMarkup(<Layered region="plains" part="night" />);
    expect(night).toMatch(/<rect[^>]*fill="#ffd27a"/);
    expect(night).toMatch(/<circle[^>]*r="9"[^>]*opacity="\.38"|<circle[^>]*opacity="\.38"[^>]*r="9"/);
    expect(night).toContain('M6.4 -6.4 v1.4');
    for (const html of [day, night]) {
      expect(html).toContain('ls-walker');
      expect(html).toContain('ls-leg a');
      expect(html).toContain('ls-leg b');
      expect(html).toContain('ls-arm a');
      expect(html).toContain('ls-arm b');
    }
  });
});
