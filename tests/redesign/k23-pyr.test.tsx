import '../football/helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PYRAMID } from '../../src/football/pyramid/shape';
import { WORLD_CLUBS } from '../../src/football/data/world';
import { realSeeds, seedWorld2 } from '../../src/football/pyramid/world';
import { tablesFor, type League } from '../../src/football/store/league';
import { newSeason2, OWN } from '../../src/football/store/season';
import { EveryDivision } from '../../src/screens/football/league/League2';

const founded = '2026-11-01';
const clubs = seedWorld2(realSeeds(WORLD_CLUBS), { id: OWN, style: 'grit', rating: 40 }, 3, []);
const season = newSeason2(1, founded, clubs);
const league: League = {
  season,
  save: {
    id: 'save', world: 2, founded, season: 1, day: 1, phase: 'season', eventState: { used: [], clubWorldDue: false },
    captains: [], slots: [], earned: [], budget: 0.05, buzz: true, crest: { step: 1, opt: 'a' }, shirt: 'A1',
    rivals: [], met: [], physioRoom: false, awakenings: {}, firstRunDone: true,
  },
  tables: tablesFor(season), clubs: new Map(clubs.map((club) => [club.id, club])), rating: 65, matches: [],
};

describe('k23 The pyramid', () => {
  it('one level per tier in the app’s list, best at the top and narrowest', () => {
    const out = html(<EveryDivision l={league} />);
    expect(out.match(/class="fb-step[ "]/g)).toHaveLength(PYRAMID.length);
    const w = [...out.matchAll(/--w:(\d+)%/g)].map((m) => Number(m[1]));
    expect(w).toEqual([...w].sort((a, b) => a - b));
    expect(out).toMatch(/aria-label="The Crown League: ratings/);
  });
  it('"You" sits on your tier, in words', () => {
    const out = html(<EveryDivision l={league} />);
    expect(out.match(/class="fb-step on you"/g)).toHaveLength(1);
    expect(out).toMatch(/class="fb-step on you"[^>]*aria-label="Division Three, yours:[^>]*><b>Division Three · you</);
  });
});
