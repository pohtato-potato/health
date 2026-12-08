// Football's routes. Each screen is filled in by its own task; the shell is shared.
import { useEffect, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { dayOfLogging } from '../../domain/dates';
import { useSave, useTonight } from '../../football/store/hooks';
import { markWatched } from '../../football/store/save';
import { LiveRoute } from './match/Live';
import { useRoute } from '../../router';
import { Aurora, FootballHome, SECTIONS, type FbInner, type FbSection } from './FootballHome';
import { WdHome } from './world/WdHome';
import { WdRoundup } from './world/WdRoundup';
import { WdPerson, personTitle } from './world/WdPerson';
import { WdClubs } from './world/WdClubs';
import { WdAwards } from './world/WdAwards';
import { TonightView } from './Tonight';
import { LEAGUE_VIEWS, LeagueHome } from './league/LeagueHome';
import { ClubPage } from './league/ClubPage';
import { RivalRoute, STORY_VIEWS, StoryHome, WrappedRoute } from './story/StoryHome';
import { CLUB_HELP, CLUB_VIEWS, ClubHome, PlayerRoute } from './club/ClubHome';
import { Scouts } from './club/Scouts';
import { FullTime } from './FullTime';
import { CardMomentRoute, PlayerPage, UnitRoute } from './players/Screens';
import { BlendRoute, LimitBreakRoute, TeamSheetRoute } from './players/Rotation';
import { FirstRun } from './FirstRun';
import { BoardPage, EraMoment, EurekaMoment, ProjectsPage, StaffPage, TechPage } from './tree/TreeScreens';
import { ChatPage } from './story/Chat';
import { HistoryPage } from './story/History';
import { BoonPage, BountiesPage, TrackPage } from './tree/SeasonScreens';
import { AlbumPage } from './tree/PackScreens';
import { AcademyPage, DutyPage, LoanFarewell, LoanMoment, LoansPage, TiePage, TrialsPage } from './world/WorldScreens';
import { CupRoute } from './cup/CupScreens';
import { storyHow, TONIGHT_HOW } from './howDaily';
import { legendName } from './story/StoryLead';
import { trackOf } from '../../football/tree/season';
import { worldOf } from '../../football/pyramid/shape';
import { go } from '../../router';
import { Action } from '../../ui/kit/Kit';
import { loadParcel } from '../../football/store/around';
import { NightGround, ParcelView } from './Parcel';
import { on2b } from '../../football/store/switch2b';
import { SPONSOR_PREFIX } from '../../football/market/talks';
import { TalkRoute } from './desk/Desk';
import { MarketRoute } from './desk/Market';
import { TalksRoute } from './club/Talks';
import { CastRoute, CongressRoute } from './desk/Congress';
import { Atlas } from './world/Atlas';
import { Redrawn, RedrawnDoor } from './world/Redrawn';
import type { StoredMatch } from '../../football/store/tables';
import { techDoor } from '../../football/tree/research';
import { Moved } from '../reports/Moved';
import type { HowThisWorks } from '../../ui/kit/Kit';
import { academyHow, ALBUM_HOW, BOARD_HOW, BOON_HOW, DEALS_HOW, DUTY_HOW, GROUND_HOW, KITS_HOW, LOANS_HOW, MEMBER_HOW, MONEY_HOW, PLAYER_HOW, PROJECTS_HOW, SHEET_HOW, squadHow, STAFF_HOW, TECH_HOW, TREE_HOW, TRIALS_HOW, UNIT_HOW } from './club/Bits';
import { ALBUM, ALBUM_CARDS } from '../../football/content/album';
import { CHEM_MAX } from '../../football/rotation/night';
import { BREAK_DAYS, DUTY_ATTR, DUTY_NEEDS } from '../../football/globe/duty';

// Dev only: test-save helpers from the console (`await fbDev.devCrownLeague()`). The condition is false in a production
// build, so the import and the helpers are left out of it.
if (import.meta.env.DEV) void import('../../football/store/dev').then((m) => { (window as unknown as { fbDev: typeof m }).fbDev = m; });

const SECTION: Record<string, FbSection> = { '/football': 'tonight', '/football/club': 'club', '/football/league': 'league', '/football/story': 'story' };

function TonightSection() {
  const t = useTonight();
  if (t === undefined) return null;
  if (t === null) return <p className="fb-s">Football starts once you found the club.</p>;
  // The desk and cups doors live inside Tonight's "Around tonight" (look pass L4); the world-redrawn panel leads.
  return <><RedrawnDoor /><TonightView t={t} /></>;
}

/** Matchday §4 (Fork B): the morning parcel on the first open after 4 am; the ground at night after Close the day. */
function TonightRoute() {
  const t = useTonight();
  const p = useLiveQuery(async () => (t ? loadParcel(t) : null), [t]);
  if (t === undefined || p === undefined) return null;
  if (t && p?.due) return <ParcelView t={t} p={p} />;
  if (t && p?.shut) return <FootballHome section="tonight" night><NightGround t={t} packs={p.packs} sealAt={p.sealAt} /></FootballHome>;
  return <FootballHome section="tonight" help={TONIGHT_HOW}><TonightSection /></FootballHome>;
}

/** The asked-for match, or the latest; null when there is none. The id case is awaited too: a missing match must read as null (a message), not undefined (still loading, a blank page). */
export async function matchFor(id: string | null): Promise<StoredMatch | null> {
  return (id ? await db.fbMatches.get(id) : await db.fbMatches.orderBy('date').last()) ?? null;
}

/** No match to play: a plain line, and for a link to one that is gone, the way back. */
export function NoMatch({ asked }: { asked: boolean }) {
  return (
    <>
      <p className="fb-s">{asked ? "That match isn't in your history." : 'No match to show yet.'}</p>
      {asked && <Action quiet onClick={() => go('/football', undefined, { replace: true })}>Back to Football</Action>}
    </>
  );
}

/** Which page /football/match shows: a stored match is always its full-time page; the old reel link lands on Tonight. */
export type MatchView = 'tonight' | 'live' | 'full-time';
export const matchViewOf = (params: URLSearchParams): MatchView => (params.get('reel') === '1' ? 'tonight' : params.get('live') === '1' ? 'live' : 'full-time');

/** /football/match?id=: a finished match's full-time page (scoreline, scorers). Seeing it is seeing the score, so it is marked watched. */
function MatchRoute({ id }: { id: string | null }) {
  const save = useSave();
  const m = useLiveQuery(() => matchFor(id), [id]);
  const unseen = m ? !m.watched : false;
  useEffect(() => { if (m && unseen) void markWatched(m.id); }, [m?.id, unseen]);
  if (save === undefined || m === undefined) return null;
  if (!save || !m) return <FootballHome section="tonight"><NoMatch asked={!!id} /></FootballHome>;
  return <FootballHome section="tonight"><FullTime m={m} save={save} /></FootballHome>;
}

const TREE_BACK = { back: 'The tree', to: '/football/club', params: { view: 'tree' } };
// Look pass L1: each Club page's rules live behind its "?" (club/Bits.tsx).
const CLUB_BACK = { back: 'Club', to: '/football/club' };
/** Navigation A: each page inside Club, with its name and its one way back. */
const INNER: Record<string, FbInner> = {
  '/football/tech': { title: 'A tech', ...TREE_BACK, help: TECH_HOW },
  '/football/era': { title: 'A new era', ...TREE_BACK },
  '/football/eureka': { title: 'Eureka', ...TREE_BACK },
  '/football/projects': { title: 'Projects', ...CLUB_BACK, help: PROJECTS_HOW },
  '/football/staff': { title: 'Staff room', ...CLUB_BACK, help: STAFF_HOW },
  '/football/club/scouts': { title: 'Scouts', ...CLUB_BACK, family: 'people' },
  '/football/board': { title: 'The board', ...CLUB_BACK, help: BOARD_HOW },
  '/football/boon': { title: 'Boons', ...TREE_BACK, help: BOON_HOW },
  '/football/album': { title: 'The album', ...CLUB_BACK, help: ALBUM_HOW(ALBUM.length, ALBUM_CARDS.length) },
  '/football/loan': { title: 'A loan', back: 'Loans', to: '/football/loans' },
  '/football/loan-bye': { title: 'A loan goes home', back: 'Loans', to: '/football/loans' },
  '/football/loans': { title: 'Loans', ...CLUB_BACK, help: LOANS_HOW },
  '/football/trials': { title: 'Trials', ...CLUB_BACK, help: TRIALS_HOW },
  '/football/tie': { title: 'Tie to a habit', back: 'Trials', to: '/football/trials' },
  '/football/duty': { title: 'International duty', ...CLUB_BACK, help: DUTY_HOW(BREAK_DAYS, DUTY_NEEDS, DUTY_ATTR) },
};

/** A section's other views (?view=) are pages inside it now, reached by doors on the section's page. */
function viewInner(section: FbSection, view: string | null, capped: boolean, storyHelp?: HowThisWorks): FbInner | undefined {
  if (!view) return undefined;
  const label = (section === 'club' ? CLUB_VIEWS : section === 'league' ? LEAGUE_VIEWS : section === 'story' ? STORY_VIEWS : []).find((v) => v.id === view)?.label;
  if (!label || (section === 'story' && view === 'home') || (section === 'league' && view === 'table')) return undefined;
  const sec = SECTIONS.find((x) => x.id === section)!;
  const help = section === 'club' ? view === 'squad' ? squadHow(capped) : CLUB_PAGE_HOW[view] : section === 'story' && view !== 'settings' ? storyHelp : undefined;
  return { title: PAGE_NAME[label] ?? label, back: sec.label, to: sec.path, help };
}
/** The "?" on each of Club's own pages (look pass L1). */
const CLUB_PAGE_HOW: Record<string, HowThisWorks | undefined> = { tree: TREE_HOW, deals: DEALS_HOW, money: MONEY_HOW, kits: KITS_HOW, ground: GROUND_HOW };
const PAGE_NAME: Record<string, string> = { Squad: 'The squad', Tree: 'The tree', Ground: 'The ground', Deals: 'Deals', Money: 'Money', Kits: 'Kits', Pyramid: 'The pyramid', Calendar: 'Calendar', Cups: 'The cups', Seasons: 'Seasons', Moments: 'Moments', 'Old Selves': 'Old Selves', Rivals: 'Rivals', Settings: 'Settings' };

/** A person's page: titled "Manager" for a manager (or a sacked one), "Player" for everyone else. */
function PersonRoute({ id, club }: { id: string; club: string | null }) {
  const person = useLiveQuery(async () => (await db.fbPeople.get(id)) ?? null, [id]);
  if (person === undefined) return null;
  const title = personTitle(person);
  const inner = club
    ? { title, back: 'Club page', to: '/football/club-page', params: { id: club, from: 'world' } }
    : { title, back: 'World', to: '/football/world' };
  return <FootballHome section="world" inner={inner}><WdPerson id={id} /></FootballHome>;
}

/** A player's page goes back to their unit. */
export const lookupPlayer = async (id: string) => (await db.fbPlayers.get(id)) ?? null;
export function PlayerFrame({ id }: { id: string }) {
  const p = useLiveQuery(() => lookupPlayer(id), [id]);
  if (p === undefined) return null;
  return <FootballHome section="club" inner={p ? { title: p.name, back: p.unit, to: '/football/unit', params: { u: p.unit }, help: PLAYER_HOW } : { title: 'A player', ...CLUB_BACK }}><PlayerPage id={id} /></FootballHome>;
}

export function Football() {
  const { path, params } = useRoute();
  const save = useSave();
  if (path === '/football/desk/talk') {
    const talk = params.get('talk');
    return <Moved to="/football/club/talks" params={talk === null ? undefined : { talk }} />;
  }
  if (path === '/football/desk' || path.startsWith('/football/desk/')) return <Moved to="/football/club" />;
  if (save === undefined) return null;
  if (save === null) return <Aurora><main className="fb-page"><FirstRun /></main></Aurora>;
  const capped = !!save.switch2a && dayOfLogging(Date.now()) >= save.switch2a.on;
  if (path === '/football/match') {
    const view = matchViewOf(params);
    if (view === 'tonight') return <TonightRoute />;
    // Matchday depth: the waiting league match, watched live with its calls.
    if (view === 'live') return <LiveRoute />;
    return <MatchRoute id={params.get('id')} />;
  }
  // Cup runs (ledger O28): the cups page, and the run in progress.
  if (path === '/football/cup' || path === '/football/cup/run') return <CupRoute path={path} />;
  if (path === '/football/market') return <MarketRoute />;
  if (path === '/football/club/talks') {
    const talk = params.get('talk') ?? '';
    return on2b(save, dayOfLogging(Date.now())) || (capped && talk.startsWith(SPONSOR_PREFIX))
      ? <TalksRoute key={talk} talk={talk} />
      : <TalkRoute key={talk} talk={talk} />;
  }
  if (path === '/football/redrawn') return <FootballHome section="tonight" inner={{ title: 'New world', back: 'Tonight', to: '/football' }}><Redrawn /></FootballHome>;
  if (path === '/football/world') return <FootballHome section="world"><WdHome /></FootballHome>;
  if (path === '/football/world/roundup') return <FootballHome section="world" inner={{ title: 'Round-up', back: 'World', to: '/football/world' }}><WdRoundup /></FootballHome>;
  if (path === '/football/world/person') return <PersonRoute id={params.get('id') ?? ''} club={params.get('club')} />;
  if (path === '/football/world/awards') return <FootballHome section="world" inner={{ title: 'Awards', back: 'World', to: '/football/world' }}><WdAwards /></FootballHome>;
  if (path === '/football/world/clubs') return <FootballHome section="world" inner={{ title: 'Clubs', back: 'World', to: '/football/world' }}><WdClubs /></FootballHome>;
  if (path === '/football/atlas') return <FootballHome section="league" inner={{ title: 'The atlas', back: 'League', to: '/football/league' }}><Atlas /></FootballHome>;
  if (path === '/football/club-page') {
    const world = params.get('from') === 'world';
    const inner = { title: 'A club', back: world ? 'Clubs' : 'League', to: world ? '/football/world/clubs' : '/football/league' };
    return <FootballHome section={world ? 'world' : 'league'} inner={inner}><ClubPage id={params.get('id') ?? ''} wiki={params.get('wiki') === '1'} /></FootballHome>;
  }
  if (path === '/football/congress') return <CongressRoute />;
  if (path === '/football/cast') return <CastRoute />;
  if (path === '/football/wrapped') return <WrappedRoute season={Number(params.get('season') ?? 1)} />;
  if (path === '/football/rival') return <FootballHome section="story" inner={{ title: 'A rival', back: 'Rivals', to: '/football/story', params: { view: 'rivals' }, help: storyHow(legendName(save.rivals), trackOf(worldOf(save))) }}><RivalRoute id={params.get('id') ?? ''} /></FootballHome>;
  if (path === '/football/story/chat') return <FootballHome section="story" inner={{ title: 'Dressing room', back: 'Story', to: '/football/story' }}><ChatPage /></FootballHome>;
  if (path === '/football/story/history') return <FootballHome section="story" inner={{ title: 'History book', back: 'Story', to: '/football/story' }}><HistoryPage /></FootballHome>;
  if (path === '/football/player' && params.get('id')) return <PlayerFrame id={params.get('id')!} />;
  if (path === '/football/player') return <FootballHome section="club" inner={{ title: 'Squad member', back: 'Squad', to: '/football/club', params: { view: 'squad' }, help: MEMBER_HOW }}><PlayerRoute axis={params.get('axis') ?? ''} /></FootballHome>;
  if (path === '/football/unit') return <FootballHome section="club" inner={{ title: params.get('u') ?? 'A unit', back: 'Squad', to: '/football/club', params: { view: 'squad' }, help: UNIT_HOW }}><UnitRoute unit={params.get('u') ?? ''} /></FootballHome>;
  if (path === '/football/card') return <FootballHome section="club" inner={{ title: 'A new card', back: 'Club', to: '/football/club' }}><CardMomentRoute id={params.get('id') ?? ''} /></FootballHome>;
  if (path === '/football/academy') {
    return <FootballHome section="club" inner={{ title: 'Academy', ...CLUB_BACK, help: academyHow(capped) }}><AcademyPage /></FootballHome>;
  }
  // Engine 2, layer 3: the tree.
  const tree: Record<string, () => ReactNode> = {
    // A link to a tech that is missing or unknown lands on the tree, never on an empty page.
    '/football/tech': () => { const d = techDoor(params.get('id')); return d.path === '/football/tech' ? <TechPage id={d.params.id} /> : <Moved to={d.path} params={d.params} />; },
    '/football/era': () => <EraMoment e={params.get('e') ?? ''} />,
    '/football/eureka': () => <EurekaMoment id={params.get('id') ?? ''} />,
    '/football/projects': () => <ProjectsPage />,
    '/football/staff': () => <StaffPage />,
    '/football/club/scouts': () => <Scouts />,
    '/football/board': () => <BoardPage />,
    '/football/boon': () => <BoonPage />,
    '/football/album': () => <AlbumPage />,
    // Layer 4: the world.
    '/football/loan': () => <LoanMoment k={params.get('key') ?? ''} />,
    '/football/loan-bye': () => <LoanFarewell k={params.get('key') ?? ''} />,
    '/football/loans': () => <LoansPage />,
    '/football/trials': () => <TrialsPage />,
    '/football/tie': () => <TiePage id={params.get('id') ?? ''} />,
    '/football/duty': () => <DutyPage />,
  };
  if (tree[path]) return <FootballHome section="club" inner={INNER[path]}>{tree[path]()}</FootballHome>;
  if (path === '/football/track') return <FootballHome section="story" inner={{ title: 'Season track', back: 'Story', to: '/football/story', help: storyHow(legendName(save.rivals), trackOf(worldOf(save))) }}><TrackPage /></FootballHome>;
  if (path === '/football/bounties') return <FootballHome section="story" inner={{ title: 'Bounties', back: 'Story', to: '/football/story', help: storyHow(legendName(save.rivals), trackOf(worldOf(save))) }}><BountiesPage /></FootballHome>;
  if (path === '/football/limit') return <FootballHome section="club" inner={{ title: 'Limit break', back: 'Club', to: '/football/club' }}><LimitBreakRoute id={params.get('id') ?? ''} /></FootballHome>;
  if (path === '/football/sheet') return <FootballHome section="club" inner={{ title: 'Team sheet', back: 'Club', to: '/football/club', help: SHEET_HOW(CHEM_MAX) }}><TeamSheetRoute /></FootballHome>;
  if (path === '/football/blend') return <FootballHome section="tonight" inner={{ title: 'How tonight adds up', back: 'Tonight', to: '/football' }}><BlendRoute /></FootballHome>;
  const section = SECTION[path] ?? 'tonight';
  if (section === 'tonight') return <TonightRoute />;
  const story = storyHow(legendName(save.rivals), trackOf(worldOf(save)));
  const inner = viewInner(section, params.get('view'), capped, story);
  return <FootballHome section={section} inner={inner} help={inner ? undefined : section === 'club' ? CLUB_HELP : section === 'story' ? story : undefined}>{section === 'league' ? <LeagueHome /> : section === 'story' ? <StoryHome /> : <ClubHome />}</FootballHome>;
}
