import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../src/db/db';
import { loadWorldFront, type WorldFrontData } from '../../src/football/look/worldFront';
import { loadWorldClubs } from '../../src/football/look/worldClubs';
import { loadIssueExtras, loadWorldRoundup } from '../../src/football/look/worldRoundup';
import * as league from '../../src/football/store/league';
import { saveWorld, type World } from '../../src/football/store/play';
import type { StoredMatch } from '../../src/football/store/tables';
import { ClubPageView } from '../../src/screens/football/league/ClubPage';
import { WdAwardsView, loadAwardsPage } from '../../src/screens/football/world/WdAwards';
import { WdClubsView } from '../../src/screens/football/world/WdClubs';
import { WdHomeView } from '../../src/screens/football/world/WdHome';
import { loadWorldPerson, WdPersonView } from '../../src/screens/football/world/WdPerson';
import { WdRoundupView } from '../../src/screens/football/world/WdRoundup';
import { worldWithPeople } from './fixture3a';

/** Two Brabo matches the owner has not watched: a league match (9-0) and a cup tie (8-1). No page may show either score. */
const LEAGUE = { id: 'u-league', score: [9, 0], date: '2030-03-10' }, CUP = { id: 'u-cup', score: [8, 1], date: '2030-03-09' };
const plain = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/[\u2060\u200b]/g, '');
const SCORES = [/\b9\s*[–-]\s*0\b/, /\b0\s*[–-]\s*9\b/, /\b8\s*[–-]\s*1\b/, /\b1\s*[–-]\s*8\b/];
const NUMBERS = ['[9,0]', '[0,9]', '[8,1]', '[1,8]'];
const noScore = (what: string, shown: string, data?: unknown) => {
  for (const re of SCORES) expect(plain(shown), `${what}: ${re}`).not.toMatch(re);
  if (data !== undefined) for (const s of NUMBERS) expect(JSON.stringify(data), `${what} data ${s}`).not.toContain(s);
};

describe('no unwatched Brabo score on the world pages', () => {
  let w: World;
  const today = '2030-03-12';
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${today}T12:00:00`));
    w = await worldWithPeople('2030-03-08');
    await saveWorld(w, (await db.fbSave.get('save'))!, () => true);
  });
  afterEach(() => { vi.useRealTimers(); });

  it('front page, round-up, awards, clubs, a club\'s page and a person\'s page', async () => {
    const season = (await db.fbSeasons.get(w.save.season))!;
    const tier = season.tierOf.bra;
    const [a, b] = [...new Set(Object.keys(season.tierOf).filter((id) => season.tierOf[id] === tier && id !== 'bra'))];
    // Brabo's league match is on the first round of its division, played; the cup tie is against another club.
    const round = season.fixtures[tier as 1][0];
    const own = round.find(([h, aw]) => h === 'bra' || aw === 'bra')!;
    const opp = own[0] === 'bra' ? own[1] : own[0];
    const results = [...round.map(([h, aw]) => ({ home: h, away: aw, score: (h === 'bra' ? [9, 0] : aw === 'bra' ? [0, 9] : [1, 0]) as [number, number] }))];
    await db.fbSeasons.update(season.id, { results: { ...season.results, [tier]: results } });
    const mk = (m: typeof LEAGUE, comp: string, against: string) => ({
      id: m.id, date: m.date, season: season.id, day: 1, comp, home: 'bra', away: against, opp: against, braboHome: true, score: m.score, result: 'W',
      watched: false, ended: 'assistant', events: { chances: [{ minute: 5 }, { minute: 9 }] },
      values: { Pace: 5, Power: 5, Mind: 5, Fuel: 5, Rest: 5 }, xi: [], credits: m.score.flatMap((n, i) => i === 0 ? Array.from({ length: n }, (_, k) => ({ i: 0, kind: 'goal', player: 'walk', name: 'Walker', line: `Walker scored ${k}.` })) : []),
    }) as unknown as StoredMatch;
    await db.fbMatches.bulkPut([mk(LEAGUE, 'league', opp), mk(CUP, 'bigcup', b === opp ? a : b)]);

    const front: WorldFrontData = await loadWorldFront(today);
    noScore('front', html(<WdHomeView front={front.front} taken={front.taken} lead={front.lead} moved={front.moved} next={front.next} />), front);

    const round_ = await loadWorldRoundup(today);
    let tiles = round_.tiles, highlights = round_.highlights;
    for (const issue of round_.issues) {
      const x = await loadIssueExtras(issue);
      tiles = { ...tiles, ...x.tiles };
      highlights = { ...highlights, [issue.date]: x.highlights };
    }
    noScore('round-up', html(<WdRoundupView issues={round_.issues} tiles={tiles} highlights={highlights} first={round_.first} />), { tiles, highlights });

    const awards = await loadAwardsPage();
    noScore('awards', html(<WdAwardsView issues={awards.issues} extras={awards.extras} />), awards);

    const clubs = await loadWorldClubs();
    noScore('clubs', html(<WdClubsView divisions={clubs.divisions} played={clubs.played} braboTier={clubs.braboTier} />), clubs.played);

    for (const id of ['bra', opp, a, b]) {
      const d = await league.loadClubPage(id);
      noScore(`club page ${id}`, html(<ClubPageView d={d!} />));
    }

    for (const p of [...w.people.values()].filter((x) => x.clubId === opp).slice(0, 8)) {
      const data = await loadWorldPerson(p.id);
      noScore(`person ${p.id}`, html(<WdPersonView data={data!} />));
    }

    // The check can see a score: once the matches are watched the opponent's page shows the league one.
    await db.fbMatches.bulkPut([{ ...(await db.fbMatches.get(LEAGUE.id))!, watched: true }, { ...(await db.fbMatches.get(CUP.id))!, watched: true }]);
    const seen = plain(html(<ClubPageView d={(await league.loadClubPage(opp))!} />));
    expect(SCORES.some((re) => re.test(seen))).toBe(true);
  });
});
