import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { OpeningNight, openingOf } from '../../src/screens/football/moments/OpeningNight';

describe('Opening night (m23-open)', () => {
  it('the building icon is the orb’s centre piece; the name and what it does are words', () => {
    const out = renderToStaticMarkup(<OpeningNight id="moving-day" onDone={() => {}} />);
    expect(out).toMatch(/<span class="orb-core"><svg [^>]*aria-hidden="true"><path d="M3 21h18/);
    expect(out).toContain('Opening<br/><span>night</span>');
    expect(out).toContain('<p class="mo-name">Kaai 42</p>');
    expect(out).toContain('the groundshare ends');
    expect(out).toContain('>Lights on</button>');
  });
  it('an unknown id still opens with plain words', () => {
    expect(openingOf('no-such-thing')).toEqual({ name: 'A new building', effect: 'Built.' });
  });
});

import { PaintedOpening, openingArt } from '../../src/screens/football/moments/OpeningNight';
import { readFileSync } from 'node:fs';

describe('Opening night, painted (board 15)', () => {
  it('uses the building painting, else the night painting', () => {
    expect(openingArt('river-end')).toBe('fb-open-river-end');
    expect(openingArt('no-such-thing')).toBe('fb-open-night');
  });
  it('the painting is drawn twice (dim base, lit layer); name and detail are words; Lights on and Again are buttons', () => {
    const out = renderToStaticMarkup(<PaintedOpening id="moving-day" art="fb-open-night" onDone={() => {}} />);
    expect(out.match(/<img /g)?.length).toBe(2);
    expect(out).toContain('po-lit');
    expect(out).toContain('<b class="po-name" id="fb-open-t">Kaai 42</b>');
    expect(out).toContain('the groundshare ends');
    expect(out).toContain('>Lights on</button>');
    expect(out).toContain('>Again</button>');
  });
  it('carries the board timings verbatim and no reduced-motion guard', () => {
    const css = readFileSync('src/styles/football.css', 'utf8');
    expect(css).toMatch(/animation: po-lights 2\.4s cubic-bezier\(\.65, ?0, ?\.35, ?1\) forwards/);
    expect(css).toMatch(/\.po-name \{[^}]*animation: po-stamp \.7s 2\.2s cubic-bezier\(\.16, ?1, ?\.3, ?1\)/);
    expect(css).toMatch(/\.po-detail \{[^}]*animation: po-stamp \.7s 2\.5s cubic-bezier\(\.16, ?1, ?\.3, ?1\)/);
    expect(css.slice(css.indexOf('.po-stage'))).not.toMatch(/prefers-reduced-motion/);
  });
});
