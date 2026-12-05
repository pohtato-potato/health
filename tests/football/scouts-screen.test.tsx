import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { FACTS, type Fact } from '../../src/football/fog/fog';
import { seedScouts } from '../../src/football/scouts/scouts';
import { ScoutsView } from '../../src/screens/football/club/Scouts';

it('renders three assignments, progress, choices, and shared and idle notices', () => {
  const scouts = seedScouts({}, 5);
  scouts[1].filled = 2;
  scouts[2].target = 'known';
  const world = { ownTier: 5, clubs: [
    { id: 'new', name: 'Athletic', tier: 5, facts: new Set<Fact>() },
    { id: 'known', name: 'City', tier: 4, facts: new Set(FACTS) },
  ] };
  const html = renderToStaticMarkup(<ScoutsView scouts={scouts} world={world} />);
  for (const name of ['Mira Osei', 'Tom Varga', 'Inés Calderón']) expect(html).toContain(name);
  expect(html.match(/<select\b/g)).toHaveLength(3);
  expect(html).toContain('2 of 4');
  expect(html).toContain('0 of 2');
  expect(html).toContain('value="new"');
  expect(html).toContain('Two scouts share this.');
  expect(html).toContain('Nothing left to find here.');
});
