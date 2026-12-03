import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

// The kit's sheet reads the route at import; Node has no window.
vi.hoisted(() => {
  const g = globalThis as unknown as { window?: unknown };
  g.window ??= { location: { hash: '' }, addEventListener: () => {}, removeEventListener: () => {} };
});
import { renderToStaticMarkup } from 'react-dom/server';
import { AlsoChips, PlanBand, WeekLead, type Cover } from '../src/screens/train/Week';
import { RecentCard } from '../src/screens/train/Sections';
import { WORKOUT_INK, WORKOUT_ON_INK } from '../src/ui/inks';

const noop = () => {};
const cover = (id: string, over: Partial<Cover> = {}): Cover => ({ id, code: id, focus: 'Muscles', minutes: 60, place: 'gym', pick: true, ...over });

describe('Train: the colour field', () => {
  const field = (id: string, covers: Cover[] = []) =>
    renderToStaticMarkup(<WeekLead words="One done, three to go" head={{ id, code: id, focus: 'Muscles' }} question="Which one today?" covers={covers} onPick={noop} />);

  it('takes the next workout’s colour and the text colour made for it', () => {
    for (const [id, key] of [['A', 'A'], ['H1', 'A'], ['B', 'B'], ['G1', 'G1'], ['G2', 'G2']] as const) {
      const html = field(id);
      expect(html).toContain(`style="background:${WORKOUT_INK[key]};color:${WORKOUT_ON_INK[key]}"`);
      expect(html).toContain(`data-workout="${key}"`);
    }
  });
  it('is a plain ground for a session with no workout colour', () => {
    const html = field('HL');
    expect(html).toContain('tr-wfield plain');
    expect(html).not.toContain('data-workout');
  });
  it('shows the other workouts as covers in their own colours', () => {
    const html = field('A', [cover('B'), cover('G1')]);
    expect(html).toContain(`--cv:${WORKOUT_INK.B};--cv-on:${WORKOUT_ON_INK.B}`);
    expect(html).toContain(`--cv:${WORKOUT_INK.G1};--cv-on:${WORKOUT_ON_INK.G1}`);
  });
  it('dims the done ones and says the real day', () => {
    const html = field('A', [cover('G1', { done: 'Tue', pick: false }), cover('G2', { done: 'Wed', pick: false }), cover('B')]);
    expect(html).toContain('Done Tue');
    expect(html).toContain('Done Wed');
    expect((html.match(/tr-cover done/g) ?? []).length).toBe(2);
    // A done cover that cannot be picked is not a button.
    expect(html).toMatch(/<div class="tr-cover done"[^>]*aria-label="G1, at the gym: Muscles, 60 minutes. Done Tue"/);
    expect(html).toMatch(/<button type="button" class="tr-cover"[^>]*aria-label="B, /);
  });
  it('when the whole week is done every cover can be picked again, and still says its day', () => {
    const html = field('A', [cover('G1', { done: 'Tue' })]);
    expect(html).toMatch(/<button type="button" class="tr-cover done"/);
    expect(html).toContain('Done Tue');
  });
  it('a long name is set smaller, not clipped', () => {
    expect(renderToStaticMarkup(<WeekLead words="x" head={{ id: 'HL', code: 'Home legs', focus: 'Legs' }} question="Today" covers={[]} onPick={noop} />)).toContain('tr-mega long');
  });
  it('the chips and the plan band keep the workout colour', () => {
    expect(renderToStaticMarkup(<AlsoChips also={[{ id: 'G1', label: 'repeat G1' }]} picked="B" onPick={noop} />)).toContain('>Repeat G1<');
    const band = renderToStaticMarkup(<PlanBand id="G2" code="G2" minutes={65} note="three plate changes" />);
    expect(band).toContain(`background:${WORKOUT_INK.G2};color:${WORKOUT_ON_INK.G2}`);
    expect(band).toContain('<b class="fig">65</b> min');
    expect(band).toContain('three plate changes');
  });
});

describe('Train: recent sessions', () => {
  const rows = [
    { id: 'a', session: 'G2', code: 'G2', day: 'Wednesday', mins: 75, sets: 13, kg: 7228, records: 0 },
    { id: 'b', session: 'A', code: 'H1', day: 'Friday', mins: 88, sets: 22, kg: 3125, records: 5 },
    { id: 'c', session: 'HL', code: 'HL', day: 'Monday', sets: 8, kg: 0, records: 1 },
  ];
  const html = renderToStaticMarkup(<RecentCard rows={rows} onOpen={noop} />);
  it('each cover wears its workout’s fill and text colour', () => {
    expect(html).toContain(`background:${WORKOUT_INK.G2};color:${WORKOUT_ON_INK.G2}`);
    expect(html).toContain(`background:${WORKOUT_INK.A};color:${WORKOUT_ON_INK.A}`);
    expect(html).toContain('tr-cov plain');
  });
  it('then the day, then minutes, sets and kg as figures', () => {
    expect(html).toMatch(/Wednesday[\s\S]*<b class="fig">75<\/b><small>min<\/small><b class="fig">13<\/b><small>sets<\/small><b class="fig">7,228<\/b><small>kg<\/small>/);
  });
  it('a gold chip only when there were records', () => {
    expect(html).toContain('5 records');
    expect(html).toContain('1 record<');
    expect((html.match(/tr-recchip/g) ?? []).length).toBe(2);
  });
  it('a session logged later says so instead of a length', () => {
    expect(html).toContain('logged later');
  });
});

describe('Train: figures are Big Shoulders', () => {
  // Older page rules set a family on a bare `b` and outrank the single-class `.fig` token rule (part 3's lesson).
  const art = readFileSync('src/styles/train-art.css', 'utf8');
  it('no .fig rule in the train stylesheets sets a different family', () => {
    for (const f of ['train.css', 'train-art.css']) {
      const css = readFileSync(`src/styles/${f}`, 'utf8');
      for (const m of css.matchAll(/([^{}]*\.fig[^{}]*)\{([^}]*)\}/g)) {
        const fam = /font-family:\s*([^;]+)|font:[^;]*?(var\([^)]*\)|'[^']+'|"[^"]+")\s*(;|$)/.exec(m[2]);
        if (fam) expect((fam[1] ?? fam[2]).trim(), `${f}: ${m[1].trim()}`).toContain('var(--figure)');
      }
    }
  });
  it('the last rule outranks any bare-b rule on the page', () => {
    const last = art.slice(art.lastIndexOf('.page.tr-art .fig'));
    expect(last).toContain('font-family: var(--figure)');
    expect(last).toContain('.page.tr-art b.fig');
  });
  it('every figure on Train carries the .fig class', () => {
    const src = ['Week.tsx', 'Sections.tsx'].map((f) => readFileSync(`src/screens/train/${f}`, 'utf8')).join('\n');
    // Numbers set in <b> on Train are figures: none may be a bare number without .fig.
    expect(src).not.toMatch(/<b>\{[a-z.]*(sets|mins|kg|records|minutes)\}<\/b>/);
  });
});
