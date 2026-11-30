import '../football/helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SeasonSummary } from '../../src/football/seasonStory';
import { Wrapped, deckOf } from '../../src/screens/football/moments/Wrapped';

const s: SeasonSummary = {
  season: 3, tier: 5, pos: 2, move: 'up', cups: ['The Big Cup: out in the quarter-final'],
  best: { axis: 'Rest', avg: 15.2 }, avgs: { Pace: 11, Power: 9.5, Fuel: 12, Rest: 15.2, Routine: 10, Shape: 8 },
  record: { W: 20, D: 6, L: 4 }, moments: ['Clean sheet ×5', 'Late winner'], upsets: [], verdict: 'Up we go.', next: 'Season 4 in the next division.',
};

describe('s23 Wrapped', () => {
  it('slide 1: the record, the finish and the cups', () => {
    const out = html(<Wrapped s={s} start={2} />);
    expect(out).toContain('20–6–4');
    expect(out).toContain('2nd, promoted');
    expect(out).toContain('30 matches in all');
    expect(out).toContain('The Big Cup: out in the quarter-final');
  });
  it('slide 2: the best axis named, all six averages as numbers', () => {
    const out = html(<Wrapped s={s} start={3} />);
    expect(out).toContain('class="wr-mega wr-axis wr-slam">Rest<');
    for (const v of ['11', '9.5', '12', '15.2', '10', '8']) expect(out).toContain(`<span class="fb-num">${v}</span>`);
    expect(out).toContain('<em> best</em>');
  });
  it('slide 5: moments as tickets, the verdict and what is next', () => {
    const out = html(<Wrapped s={s} start={4} onDone={() => {}} />);
    expect(out).toContain('Clean sheet ×5');
    expect(out).toContain('<q>Up we go.</q>');
    expect(out).toContain('Season 4 in the next division.');
    expect(out).toContain('>Next</button>');
    expect(out).toContain('>Back</button>');
  });
  const ART = (o: string) => `data-art="${o}"`;
  const withS = (x: Partial<SeasonSummary>): SeasonSummary => ({ ...s, ...x });
  it('the deck: cover, scene, the three cards, six axes, the quiet night last', () => {
    expect(deckOf(s).map((d) => d.kind)).toEqual(['cover', 'end', 'card', 'card', 'card', 'axis', 'axis', 'axis', 'axis', 'axis', 'axis', 'quiet']);
    expect(html(<Wrapped s={s} />)).toContain('aria-label="Slide 1 of 12"');
  });
  it('promoted: the book cover, then the promoted scene in gold', () => {
    expect(html(<Wrapped s={s} />)).toContain(ART('fb-season-cover-book'));
    const end = html(<Wrapped s={s} start={1} />);
    expect(end).toContain(ART('fb-season-promoted'));
    expect(end).toContain('data-o="promoted"');
    expect(end).toContain('Promoted');
  });
  it('stayed: the programme cover and the stayed scene', () => {
    const t = withS({ move: undefined, pos: 9, cups: [] });
    expect(html(<Wrapped s={t} />)).toContain(ART('fb-season-cover-programme'));
    expect(html(<Wrapped s={t} start={1} />)).toContain(ART('fb-season-stayed'));
  });
  it('a won trophy earns the book even without promotion', () => {
    const t = withS({ move: undefined, pos: 9, cups: ['The Big Cup: winners'] });
    expect(html(<Wrapped s={t} />)).toContain(ART('fb-season-cover-book'));
  });
  it('relegated: the grim scene, which drains its colour', () => {
    const out = html(<Wrapped s={withS({ move: 'down', pos: 19, cups: [] })} start={1} />);
    expect(out).toContain(ART('fb-season-relegated'));
    expect(out).toContain('data-o="relegated"');
    expect(out).toContain('Relegated');
  });
  it('six axis slides, each with its own painting and all six bars', () => {
    for (const [k, a] of ['Pace', 'Power', 'Fuel', 'Rest', 'Routine', 'Shape'].entries()) {
      const out = html(<Wrapped s={s} start={5 + k} />);
      expect(out).toContain(ART(`fb-season-axis-${a.toLowerCase()}`));
      expect(out).toContain(`wr-axname">${a}<`);
      expect(out.match(/<li [^>]*style="--w:/g)).toHaveLength(6);
    }
  });
  it('the quiet night is last, and Done closes', () => {
    const out = html(<Wrapped s={s} start={11} onDone={() => {}} />);
    expect(out).toContain(ART('fb-season-quiet-night'));
    expect(out).toContain('>Done</button>');
  });
  it('the slide is a tap target that advances', () => {
    expect(html(<Wrapped s={s} />)).toContain('data-tap="next"');
    expect(html(<Wrapped s={s} start={11} />)).not.toContain('data-tap="next"');
  });
});
