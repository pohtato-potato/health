import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

// No DOM here, so a failed load is staged by holding the component's "failed for" state at one painting.
const held = vi.hoisted(() => ({ bad: undefined as string | undefined }));
vi.mock('react', async (orig) => {
  const r = await orig<typeof import('react')>();
  return { ...r, useState: ((i: unknown) => (i === undefined ? [held.bad, () => {}] : r.useState(i as never))) as unknown as typeof r.useState };
});

import { Frame, Scene } from '../src/ui/Scene';

describe('a failed painting does not hide the next one', () => {
  it('Scene and Frame show a new valid painting after the old one failed', () => {
    held.bad = 'walk-plains-day';
    expect(renderToStaticMarkup(<Scene painting="walk-plains-day" />)).not.toContain('<img');
    expect(renderToStaticMarkup(<Frame painting="walk-plains-day" />)).not.toContain('<img');
    const other = 'fb-season-axis-rest';
    expect(renderToStaticMarkup(<Scene painting={other} />)).toContain('<img');
    expect(renderToStaticMarkup(<Frame painting={other} />)).toContain('<img');
  });
});
