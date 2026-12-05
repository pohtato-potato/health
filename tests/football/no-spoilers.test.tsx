// Football revamp part 1, task 10: no result before it is seen. A match waiting to be watched is on no screen as a score.
import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { patchDay, setTargets } from '../../src/db/actions';
import { HealthDB, db, setDatabase } from '../../src/db/db';
import { addDays } from '../../src/domain/dates';
import { clubById } from '../../src/football/data/load';
import { scrapbook, summarise, upsets } from '../../src/football/seasonStory';
import { loadClub } from '../../src/football/store/club';
import { isPending } from '../../src/football/store/known';
import { backPage, loadClubPage, loadLeague } from '../../src/football/store/league';
import { loadParcel } from '../../src/football/store/around';
import { loadTonight } from '../../src/football/store/hooks';
import { finishPaused, kickOff } from '../../src/football/store/play';
import { foundClub } from '../../src/football/store/save';
import { OWN } from '../../src/football/store/season';
import { headOf, waitingOf } from '../../src/football/store/waiting';
import { ResultTile } from '../../src/screens/football/Parcel';
import { TonightView } from '../../src/screens/football/Tonight';
import { FullTimeView } from '../../src/screens/football/FullTime';
import { ClubPageView } from '../../src/screens/football/league/ClubPage';
import { LEAGUE_VIEWS, LeagueView } from '../../src/screens/football/league/LeagueHome';
import { BackPageCard } from '../../src/screens/football/league/News';
import { MomentsView } from '../../src/screens/football/story/Moments';
import { RivalsView } from '../../src/screens/football/story/Rivals';
import { SeasonsView } from '../../src/screens/football/story/Seasons';
import { leagueLineFor, weekLineFor } from '../../src/screens/football/HabitLine';
import { FootballCardView } from '../../src/screens/today/FootballCard';
import { WaitingToday } from '../../src/screens/today/MatchToday';
import type { Tonight as TonightData } from '../../src/football/store/hooks';

const T = { kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 8000, waterMl: 0, sleepMin: 450, sessionsPerWeek: 3 };
const calm = (t: TonightData): TonightData => ({ ...t, change: undefined, save: { ...t.save, openings: [], rivalMoments: [], awakeLog: [], crestPending: undefined } });
const DATE = '2026-10-10';
let n = 0;
beforeEach(async () => {
  setDatabase(new HealthDB(`fb-no-spoilers-${++n}`));
  await db.open();
  await setTargets(T, '2026-01-01');
  for (let i = 0; i < 40; i++) await patchDay(addDays('2026-10-01', i), { steps: 9000 + i * 100, sleep: { asleep: 1380, woke: 420 } });
  await foundClub('2026-10-10', { shirt: 'H1', crest: 'a' });
  await kickOff(DATE);
});
const save = async () => (await db.fbSave.get('save'))!;
// Keep the score check out of SVG paths and clip IDs embedded in the crests.
const withoutCrests = (markup: string) => markup.replace(/<svg\b[\s\S]*?<\/svg>/g, '');
const SCORE = '\\d+\\s*(?:–|-|&#x2013;|&ndash;)\\s*\\d+';
/** The whole database says nothing about Brabo's match yet: no stored match, no table result, no news row. */
async function expectNothingStored(oppId: string) {
  expect(await db.fbMatches.count()).toBe(0);
  const s = await save();
  const season = (await db.fbSeasons.get(s.season))!;
  const mine = Object.values(season.results).flat().filter((r) => r.home === OWN || r.away === OWN || r.home === oppId || r.away === oppId);
  expect(mine.filter((r) => r.home === OWN || r.away === OWN)).toEqual([]);
  const news = (await db.fbNews.where('date').equals(DATE).toArray()).filter((x) => x.matchId || x.kind === 'back' || /:(studio|press|back|rival|fade|meeting)/.test(x.id));
  expect(news).toEqual([]);
}

describe('a waiting match shows no result anywhere', () => {
  it('isPending reads the waiting list', async () => {
    const s = await save();
    expect(isPending(s, DATE)).toBe(true);
    expect(isPending(s, addDays(DATE, 1))).toBe(false);
  });

  it('the data under every screen has nothing of it', async () => {
    const p = headOf(await save())!;
    await expectNothingStored(p.prep.oppId);
    const l = (await loadLeague())!;
    expect(l.tables[l.season.tierOf[OWN]].find((r) => r.id === OWN)!.p).toBe(0);
    expect(l.tables[l.season.tierOf[OWN]].find((r) => r.id === p.prep.oppId)!.p).toBe(0);
    expect((await db.fbPlayers.toArray()).reduce((a, x) => a + (x.apps ?? 0), 0)).toBe(0);
    const line = await leagueLineFor();
    expect(line!.text).not.toMatch(new RegExp(SCORE));
    expect(await weekLineFor(DATE)).toBeNull();
  });

  it('Today, Tonight and the parcel say waiting and show no score', async () => {
    const s = await save();
    const p = headOf(s)!;
    const opp = clubById(p.prep.oppId).name;
    const t = (await loadTonight(addDays(DATE, 1)))!;
    const card = html(<FootballCardView state="sealed" t={t} waiting={p} />);
    const today = html(<WaitingToday p={p} save={s} today={addDays(DATE, 1)} more={0} />);
    const tonight = html(<TonightView t={calm(t)} />);
    const parcelData = await loadParcel(t);
    expect(parcelData.result).toBeUndefined();
    expect(parcelData.others).toEqual([]);
    const parcel = html(<ResultTile waiting={parcelData.waiting} save={s} onNext={() => {}} last={false} />);
    for (const out of [card, today, tonight, parcel]) {
      expect(out).toMatch(/waiting to be watched|Last night/i);
      expect(out).not.toMatch(new RegExp(`${opp}[^<]{0,30}${SCORE}|${SCORE}[^<]{0,30}${opp}`));
      expect(out).not.toMatch(/class="fb-score"/);
    }
    expect(withoutCrests(card)).not.toMatch(new RegExp(SCORE));
    expect(withoutCrests(today)).not.toMatch(new RegExp(SCORE));
    expect(withoutCrests(parcel)).not.toMatch(new RegExp(SCORE));
  });

  it('League home (every view), the table, the club page, the back page and news', async () => {
    const s = await save();
    const p = headOf(s)!;
    const opp = clubById(p.prep.oppId).name;
    const l = (await loadLeague())!;
    const nw = { news: await db.fbNews.orderBy('date').reverse().toArray(), matches: await db.fbMatches.toArray(), today: addDays(DATE, 1) };
    const views = [...LEAGUE_VIEWS.map((v) => v.id), 'news'] as const;
    for (const v of views) {
      const out = html(<LeagueView l={l} view={v} n={nw} />);
      expect(out, v).not.toMatch(new RegExp(`${opp}[^<]{0,40}${SCORE}`));
      expect(out, v).not.toMatch(/class="fb-score"/);
    }
    const club = html(<ClubPageView d={(await loadClubPage(p.prep.oppId))!} />);
    expect(club).toMatch(/<b>0<\/b><span>Won<\/span><\/div><div><b>0<\/b><span>Drawn<\/span><\/div><div><b>0<\/b><span>Lost/);
    expect(club).not.toContain('fb-meet');
    const bp = backPage(nw.news, nw.matches, addDays(DATE, 1));
    expect(bp.headline).toBeUndefined();
    expect(html(<BackPageCard news={nw.news} matches={nw.matches} today={addDays(DATE, 1)} />)).not.toMatch(new RegExp(opp));
    const dayNews = nw.news.filter((x) => x.date === DATE);
    for (const x of dayNews) expect(x.text).not.toContain(opp);
  });

  it('Story: rivals, seasons, moments, and the player pages hold nothing of it', async () => {
    const all = await db.fbMatches.orderBy('date').toArray();
    const l = (await loadLeague())!;
    const seasons = await db.fbSeasons.toArray();
    const rv = html(<RivalsView rivals={l.save.rivals} matches={all} />);
    expect(rv).not.toMatch(/Played [1-9]/);
    expect(rv).toContain("Played 0: 0 won, 0 drawn, 0 lost");
    html(<SeasonsView list={seasons.map((x) => summarise(x, all, seasons))} />);
    html(<MomentsView upsets={upsets(all, seasons)} cards={scrapbook(all, seasons, (id) => id)} own={l.save.crest} />);
    const c = (await loadClub())!;
    expect(c.members.every((m) => m.form.length === 0)).toBe(true);
  });

  it('finishing it as watched shows the score on the full-time page and in the table', async () => {
    const p = headOf(await save())!;
    const m = (await finishPaused({ how: 'watched' }))!;
    expect(m).toBeTruthy();
    expect(waitingOf(await save()).some((x) => x.id === p.id)).toBe(false);
    expect(await db.fbMatches.get(p.id)).toBeTruthy(); // a result is known once the match is stored
    const ft = html(<FullTimeView m={m} save={await save()} />);
    expect(ft).toContain(`${m.score[0]}`);
    expect(ft).toContain('Full time');
    const l = (await loadLeague())!;
    expect(l.tables[l.season.tierOf[OWN]].find((r) => r.id === OWN)!.p).toBe(1);
    expect(l.tables[l.season.tierOf[OWN]].find((r) => r.id === p.prep.oppId)!.p).toBe(1);
    expect(isPending(await save(), DATE)).toBe(false);
  });
});

describe('several nights wait at once', () => {
  it('nights pile up waiting, and nothing derived from them leaks into the league, news, players or parcel', async () => {
    await kickOff('2026-10-11');
    await kickOff('2026-10-12');
    const s = await save();
    const waiting = waitingOf(s);
    expect(waiting.length).toBeGreaterThanOrEqual(3);
    expect(await db.fbMatches.count()).toBe(0);
    const l = (await loadLeague())!;
    const mine = l.season.tierOf[OWN];
    expect(l.tables[mine].find((r) => r.id === OWN)!.p).toBe(0);
    const news = await db.fbNews.toArray();
    for (const w of waiting) {
      const opp = clubById(w.prep.oppId).name;
      expect(news.filter((x) => x.date === w.date && (x.matchId === w.id || x.id.startsWith(`${w.id}:`) || x.text.includes(opp)))).toEqual([]);
    }
    expect((await db.fbPlayers.toArray()).reduce((a, x) => a + (x.apps ?? 0), 0)).toBe(0);
    const t = (await loadTonight('2026-10-13'))!;
    const parcel = await loadParcel(t);
    expect(parcel.result).toBeUndefined();
    expect(parcel.others).toEqual([]);
    const out = html(<TonightView t={calm(t)} />);
    expect(out).not.toMatch(/class="fb-score"/);
    expect(out).not.toMatch(/Full time/);
  });
});
