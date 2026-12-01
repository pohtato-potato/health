import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PlayerCard, playerBack } from '../../src/screens/football/players/Card';
import { PlayerHead } from '../../src/screens/football/players/Screens';
import { paintingUrl } from '../../src/ui/Painting';

const gold = { tier: 'gold', step: 1 } as const;
const head = (overall: number, best: number) =>
  html(<PlayerHead p={{ overall, best, card: gold, unit: 'Power', versions: [], signed: '2026-01-05' } as never} />);

describe('painted card faces', () => {
  it('a painted player shows its painting in the tier frame, with no glass', () => {
    const out = html(<PlayerCard card={gold} art="x" seed="exercise:bar-pushdown" noView />);
    expect(out).toContain('<img');
    expect(out).toContain(paintingUrl('fb-card-bar-pushdown')!.replace(/&/g, '&amp;'));
    expect(out).toContain('cp-paint');
    expect(out).toContain('cp-t-gold');
    expect(out).not.toContain('gl6');
  });
  it('a player with no painting keeps the glass and the drawing', () => {
    const out = html(<PlayerCard card={gold} art="x" seed="exercise:no-such-painting" noView />);
    expect(out).toContain('gl6');
    expect(out).not.toContain('cp-paint');
    expect(out).not.toContain('<img');
  });
  it('the back gets a dimmed painting behind the history, and none without a seed', () => {
    const p = { name: 'Rest', overall: 71, best: 74, kind: 'habit', versions: [] } as never;
    expect(html(<>{playerBack(gold, undefined, p, 'habit:one')}</>)).toMatch(/class="cp-bk"[^>]*><img[^>]*fb-back-/);
    expect(html(<>{playerBack(gold, undefined, p)}</>)).not.toContain('cp-bk');
  });
});

describe('now versus best', () => {
  it('a dropped number is rose, with the arrow and its best', () => {
    const out = head(44, 78);
    expect(out).toContain('cp-down');
    expect(out).toContain('Best');
    expect(out).toContain('78');
    expect(out).toContain('<svg');
  });
  it('a number at its best shows neither', () => {
    const out = head(78, 78);
    expect(out).not.toContain('cp-down');
    expect(out).not.toContain('Best');
  });
});
