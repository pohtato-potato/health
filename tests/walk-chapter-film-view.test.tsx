import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ART } from '../src/art/manifest';
import { StateLineView } from '../src/screens/walk/Arrival';
import { ChapterFilmView, countText, replayState } from '../src/screens/walk/ChapterFilm';
import type { ChapterFilm } from '../src/walk/chapterFilm';

const film: ChapterFilm = {
  n: 1,
  name: 'The Plains',
  fromKm: 0,
  toKm: 400,
  slides: [
    { big: 'Chapter 1', small: 'Delhi to Kanyakumari' },
    { big: '32', small: 'days on the road' },
    { big: '4,000', small: 'kilometres' },
    { big: '19.4 km', small: 'on your longest day' },
  ],
};
const view = (i: number) => renderToStaticMarkup(<ChapterFilmView film={film} i={i} frames={5} onTap={() => {}} onLeave={() => {}} onAgain={() => {}} />);

describe('the painted chapter film', () => {
  it('holds the open and close paintings in a .cam', () => {
    const html = view(1);
    expect(html).toContain('class="cam"');
    expect(html).toContain('walk-chapter-open.webp');
    expect(html).toContain('walk-chapter-close.webp');
  });
  it('gives each numeric big number its final value in data-n', () => {
    expect(view(1)).toContain('data-n="32"');
    expect(view(2)).toContain('data-n="4,000"');
    expect(view(3)).toContain('data-n="19.4 km"');
    expect(view(0)).not.toContain('data-n');
  });
  it('crossfades to the close painting on the last slide', () => {
    expect(view(1)).not.toContain('cam end');
    expect(view(3)).toContain('cam end');
  });
  it('ends on the map frame with the drawing and the closing line', () => {
    const html = view(4);
    expect(html).toContain('Chapter 1, walked.');
    expect(html).toContain('trail-draw');
    expect(html).toContain('cam end');
  });
  it('Again restarts at frame 0 with a new run so the drift remounts', () => {
    expect(replayState(0)).toEqual({ i: 0, run: 1 });
    expect(replayState(3).run).toBe(4);
  });
  it('hides the counting number from screen readers and announces the final value once', () => {
    const html = view(2);
    expect(html).toMatch(/class="film-big tn"[^>]*aria-hidden="true"/);
    expect(html).toContain('<span class="sr-only">4,000</span>');
  });
  it('drives the progress bar from the slide time', () => {
    expect(view(1)).toContain('--slide:2200ms');
  });
  it('counts up with ease-out cubic, keeping decimals and commas', () => {
    expect(countText('4,000', 0)).toBe('0');
    expect(countText('4,000', 1)).toBe('4,000');
    expect(countText('19.4 km', 1)).toBe('19.4 km');
    expect(countText('19.4 km', 0.5)).toBe('17.0 km');
    expect(countText('32', 0.5)).toBe('28');
  });
});

describe('the painted state line', () => {
  const html = renderToStaticMarkup(<StateLineView state="Bihar" ut={false} counts={{ states: 1, uts: 0 }} landFrom="the plains" landNow="the plains" onNext={() => {}} />);
  it('paints behind the title and keeps the state shape', () => {
    expect(ART['walk-state-line']).toBeDefined();
    expect(html).toContain('walk-state-line.webp');
    expect(html).toContain('walk-line-state');
    expect(html.indexOf('walk-state-line.webp')).toBeLessThan(html.indexOf('Into Bihar'));
  });
});
