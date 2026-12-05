import '../football/helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ballotFor } from '../../src/football/congress/congress';
import { MOTIONS } from '../../src/football/content/desk/motions';
import type { HallMotion } from '../../src/football/store/congress';
import { CongressDoor, CongressRoute, HallHead, MotionChalk } from '../../src/screens/football/desk/Congress';

const m = MOTIONS[0];
const row = (x: Partial<HallMotion>): HallMotion => ({ id: m.id, brabo: 'abstain', for: 40, against: 31, abstain: 25, passing: true, ...x });
const currentRule = MOTIONS.find((motion) => motion.id === 'away-win-four')!;
const save = {
  season: 1,
  congress: [{
    season: 1, on: '2030-05-01', moves: [],
    motions: [{ id: currentRule.id, for: 51, against: 40, abstain: 5, passed: true, brabo: 'for' as const, votes: 1, lobbied: ['ars'], pulled: [] }],
  }],
};
const congress = {
  season: 2,
  motions: ballotFor(2).map((motion) => row({ id: motion.id, brabo: 'for' })),
};

vi.mock('../../src/football/store/hooks', () => ({ useTonight: () => ({ save }) }));
vi.mock('dexie-react-hooks', () => ({ useLiveQuery: () => congress }));

describe('c23 Congress on the tactics board', () => {
  it('renders the ballot and the stored result without lobbying', () => {
    const out = html(<><CongressRoute /><CongressDoor save={save} /></>);
    expect(out).toContain('Your vote on');
    expect(out).toContain(currentRule.passed);
    expect(out).toContain('51–40');
    expect(out).not.toMatch(/lobby/i);
  });

  it('each motion gives for, against and abstain as numbers, and Passing as a word', () => {
    const out = html(<MotionChalk h={row({})} def={m} i={0} n={3} onVote={() => {}} />);
    expect(out).toContain('class="cg23');
    expect(out).toMatch(/>40<\/b>.*for/s);
    expect(out).toMatch(/>31<\/b>.*against/s);
    expect(out).toContain('25 seats abstain');
    expect(out).toContain('Passing');
    expect(out).toContain('Motion 1 of 3');
    expect(out).toContain(m.name);
  });
  it('a motion behind on the count says Falling, and your vote is a radio', () => {
    const out = html(<MotionChalk h={row({ for: 20, against: 50, passing: false, brabo: 'against' })} def={m} i={1} n={3} onVote={() => {}} />);
    expect(out).toContain('Falling');
    expect(out).toMatch(/role="radio"[^>]*aria-checked="true"[^>]*>Against/);
  });
  it('the hall head counts the seats that vote', () => {
    const out = html(<HallHead seats={96} season={2} />);
    expect(out).toContain('96');
    expect(out).toContain('seats vote before season 2');
  });
});
