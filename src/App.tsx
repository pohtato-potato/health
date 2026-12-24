import { syncBridgeWhenVisible } from './db/bridgeSync';
import { CardViewerHost } from './ui/CardViewer';
import { TrainProto } from './screens/proto/TrainLiving';
import { SessionProto } from './screens/proto/SessionLiving';
import { ScenesCheck } from './screens/proto/ScenesCheck';
import { SceneCheck } from './screens/proto/SceneCheck';
import { ArtCheck } from './screens/dev/ArtCheck';
import { Suspense, lazy, useEffect, useRef, type ComponentType, type ReactNode } from 'react';
import { RegionRoot } from './ui/live/RegionFrame';
import { findSession } from './domain/plan';
import { useActiveSession, useNow, useSettings, useToday } from './db/hooks';
import { go, useRoute, type Route } from './router';
import { visitsFor } from './domain/visits';
import { logUsage } from './db/usage';
import { TabBar } from './ui/TabBar';
import { RouteBoundary } from './ui/ErrorBoundary';
import { ShelfPage } from './screens/walk/ShelfPage';
import { RouteScreen } from './screens/walk/RouteScreen';
import { JoinPage } from './screens/walk/JoinPage';
import { FinishPage } from './screens/walk/FinishPage';
import { CelebrationWatcher } from './state/Celebrations';
import { AchievementWatcher } from './state/Achievements';
import { NotFound } from './screens/NotFound';
import { useThemeClass } from './ui/Theme';
import { MaintenanceWatcher } from './screens/MaintenanceCards';
import { ChallengeWatcher } from './state/Challenge';
import { bump, patchSettings } from './db/actions';
import { DEFAULT_EQUIPMENT, DEFAULT_PLAN } from './domain/defaultPlan';
import { Today } from './screens/Today';
import { Train } from './screens/Train';
import { TracksPage, TrackPage } from './screens/you/Tracks';
import { MomentumPage } from './screens/you/Momentum';
import { ComparePage } from './screens/you/Compare';
import { DayPage } from './screens/you/Day';
import { BodyPage } from './screens/you/Body';
import { DrinksPage } from './screens/you/Drinks';
import { WeeksPage, ReportsPage, ReportPage } from './screens/you/Weeks';
import { Journey } from './screens/Journey';
import { You } from './screens/You';
import { Earned } from './screens/Earned';
import { Setup } from './screens/Setup';
import { FoodToday } from './screens/FoodToday';
import { SessionScreen } from './screens/Session';
import { SessionDone } from './screens/SessionDone';
import { clock } from './screens/NextUpCard';
import { QuietSession } from './screens/QuietSession';
import { sessionClock } from './domain/quietSession';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db/db';
import { MoreSheet } from './sheets/LogSheet';
import { SessionSettingsSheet } from './sheets/SessionSettings';
import { dailySnapshot } from './db/snapshots';
import { Checkup, EditHistory, Snapshots } from './screens/DataPages';
import { MorningLog } from './sheets/MorningLog';
import { AddFood } from './sheets/AddFood';
import { EntrySheet, FoodForm, QuickKcal } from './sheets/FoodForms';
import { LabelForm } from './sheets/LabelForm';
import { ChecklistSheet, DrinkSheet, FreeMealSheet, StepsSheet, WaistSheet } from './sheets/QuickSheets';
import { NightOutSheet } from './sheets/NightOut';
import { SaveMealSheet } from './sheets/Meals';
import { CloseDay } from './screens/CloseDay';
import { PlanEditor } from './screens/PlanEditor';
import { RecordsWall } from './screens/RecordsWall';
import { MuscleMapPage } from './screens/MuscleMap';
import { ShortSessionSheet } from './sheets/ShortSession';
import { AddExerciseSheet } from './sheets/AddExerciseSheet';
import { CardioSheet } from './sheets/CardioSheet';
import { PastWorkoutSheet } from './sheets/PastWorkoutSheet';
import { WalkTab } from './screens/WalkTab';
import { MedicinesPage } from './screens/Medicines';
import { ExerciseGuidePage } from './screens/ExerciseGuide';
import { MonthlyFilmPage } from './screens/MonthlyFilm';
import { Moved } from './screens/reports/Moved';

/** A page loaded when first opened, from its module's named export. */
const HevyImport = lazy(() => import('./screens/HevyImport').then((m) => ({ default: m.HevyImport })));
const YearPage = lazy(() => import('./screens/Year').then((m) => ({ default: m.YearPage })));
const EXPERIMENTS_MOVED = { k: 'compare' };

function page<K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) {
  return lazy(() => load().then((m) => ({ default: m[name] })));
}

// Pages opened now and then load on demand; the tabs, sessions and sheets stay in the main bundle.
const AchievementsPage = page(() => import('./screens/AchievementsPage'), 'AchievementsPage');
const Football = page(() => import('./screens/football/Football'), 'Football');
const CheckInScreen = page(() => import('./screens/CheckIn'), 'CheckInScreen');
const PhotosPage = page(() => import('./screens/Photos'), 'PhotosPage');
const MapPage = page(() => import('./screens/MapPage'), 'MapPage');
const PostcardPage = page(() => import('./screens/Postcard'), 'PostcardPage');
const StretchPage = page(() => import('./screens/walk/RoadPages'), 'StretchPage');
const StopPage = page(() => import('./screens/walk/RoadPages'), 'StopPage');
const ArrivalPage = page(() => import('./screens/walk/ArrivalPage'), 'ArrivalPage');
const ChapterFilmPage = page(() => import('./screens/walk/ChapterFilm'), 'ChapterFilmPage');
const RoadSoFarPage = page(() => import('./screens/walk/RoadSoFar'), 'RoadSoFarPage');
const ArrivalRedirect = page(() => import('./screens/Postcard'), 'ArrivalRedirect');
const CharacterPage = page(() => import('./screens/Character'), 'CharacterPage');
const PhysioPage = page(() => import('./screens/Physio'), 'PhysioPage');
const RevealPage = page(() => import('./screens/Reveal'), 'RevealPage');
const SessionView = page(() => import('./screens/SessionView'), 'SessionView');
const Replay = page(() => import('./screens/live/Replay'), 'Replay');
const SettingsScreen = page(() => import('./screens/Settings'), 'SettingsScreen');
const Corrections = page(() => import('./screens/reports/Corrections'), 'Corrections');
const DawnPage = page(() => import('./screens/Dawn'), 'DawnPage');
const WrappedPage = page(() => import('./screens/Reports'), 'WrappedPage');

const SHEETS: Record<string, () => ReactNode> = {
  'session-settings': () => <SessionSettingsSheet />,
  more: () => <MoreSheet />,
  morning: () => <MorningLog />,
  addfood: () => <AddFood />,
  'food-new': () => <FoodForm />,
  quick: () => <QuickKcal />,
  label: () => <LabelForm />,
  entry: () => <EntrySheet />,
  steps: () => <StepsSheet />,
  checklist: () => <ChecklistSheet />,
  waist: () => <WaistSheet />,
  drink: () => <DrinkSheet />,
  free: () => <FreeMealSheet />,
  nightout: () => <NightOutSheet />,
  short: () => <ShortSessionSheet />,
  'add-ex': () => <AddExerciseSheet />,
  cardio: () => <CardioSheet />,
  'past-workout': () => <PastWorkoutSheet />,
  savemeal: () => <SaveMealSheet />,
};

const PAGES: Record<string, { el: () => ReactNode; tab?: string }> = {
  '/today': { el: () => <Today />, tab: 'today' },
  '/train': { el: () => <Train />, tab: 'train' },
  '/tracks': { el: () => <TracksPage />, tab: 'you' },
  '/compare': { el: () => <ComparePage />, tab: 'you' },
  '/journey': { el: () => <Journey /> },
  '/walk': { el: () => <WalkTab />, tab: 'walk' },
  '/football': { el: () => <Football />, tab: 'football' },
  '/football/club': { el: () => <Football />, tab: 'football' },
  '/football/world': { el: () => <Football />, tab: 'football' },
  '/football/world/roundup': { el: () => <Football />, tab: 'football' },
  '/football/world/person': { el: () => <Football />, tab: 'football' },
  '/football/world/clubs': { el: () => <Football />, tab: 'football' },
  '/football/world/awards': { el: () => <Football />, tab: 'football' },
  '/football/league': { el: () => <Football />, tab: 'football' },
  '/football/story': { el: () => <Football />, tab: 'football' },
  '/football/match': { el: () => <Football />, tab: 'football' },
  '/football/player': { el: () => <Football />, tab: 'football' },
  '/football/unit': { el: () => <Football />, tab: 'football' },
  '/football/card': { el: () => <Football />, tab: 'football' },
  '/football/club-page': { el: () => <Football />, tab: 'football' },
  '/football/atlas': { el: () => <Football />, tab: 'football' },
  '/football/redrawn': { el: () => <Football />, tab: 'football' },
  '/football/market': { el: () => <Football />, tab: 'football' },
  '/football/club/scouts': { el: () => <Football />, tab: 'football' },
  '/football/club/talks': { el: () => <Football />, tab: 'football' },
  '/football/rival': { el: () => <Football />, tab: 'football' },
  '/football/story/chat': { el: () => <Football />, tab: 'football' },
  '/football/story/history': { el: () => <Football />, tab: 'football' },
  '/football/wrapped': { el: () => <Football />, tab: 'football' },
  // O42 route sort: no page of its own; old links land on League's cups.
  '/football/cups': { el: () => <Moved to="/football/league" params={{ view: 'cups' }} /> },
  '/football/tech': { el: () => <Football />, tab: 'football' },
  '/football/era': { el: () => <Football />, tab: 'football' },
  '/football/eureka': { el: () => <Football />, tab: 'football' },
  '/football/projects': { el: () => <Football />, tab: 'football' },
  '/football/staff': { el: () => <Football />, tab: 'football' },
  '/football/board': { el: () => <Football />, tab: 'football' },
  '/football/boon': { el: () => <Football />, tab: 'football' },
  '/football/album': { el: () => <Football />, tab: 'football' },
  '/football/loan': { el: () => <Football />, tab: 'football' },
  '/football/loan-bye': { el: () => <Football />, tab: 'football' },
  '/football/loans': { el: () => <Football />, tab: 'football' },
  '/football/trials': { el: () => <Football />, tab: 'football' },
  '/football/tie': { el: () => <Football />, tab: 'football' },
  '/football/academy': { el: () => <Football />, tab: 'football' },
  '/football/duty': { el: () => <Football />, tab: 'football' },
  '/football/track': { el: () => <Football />, tab: 'football' },
  '/football/bounties': { el: () => <Football />, tab: 'football' },
  '/football/limit': { el: () => <Football />, tab: 'football' },
  '/football/sheet': { el: () => <Football />, tab: 'football' },
  '/football/blend': { el: () => <Football />, tab: 'football' },
  '/football/cup': { el: () => <Football />, tab: 'football' },
  '/football/cup/run': { el: () => <Football />, tab: 'football' },
  '/football/congress': { el: () => <Football />, tab: 'football' },
  '/football/cast': { el: () => <Football />, tab: 'football' },
  '/football/desk/talk': { el: () => <Football />, tab: 'football' },
  // Old Desk hashes resolve through Football's redirect to the Club page.
  '/football/desk': { el: () => <Football />, tab: 'football' },
  '/football/desk/job': { el: () => <Football />, tab: 'football' },
  '/football/desk/course': { el: () => <Football />, tab: 'football' },
  '/football/desk/questions': { el: () => <Football />, tab: 'football' },
  '/arrival': { el: () => <ArrivalRedirect /> },
  // Retired pages: old links and home-screen shortcuts land on the live page that took their place.
  '/departures': { el: () => <Moved to="/walk" /> },
  '/dex': { el: () => <Moved to="/football/album" /> },
  '/sky': { el: () => <Moved to="/earned" /> },
  '/medicines': { el: () => <MedicinesPage /> },
  '/guide': { el: () => <ExerciseGuidePage /> },
  '/film': { el: () => <MonthlyFilmPage /> },
  '/year': { el: () => <Suspense fallback={null}><YearPage /></Suspense>, tab: 'you' },
  '/checkup': { el: () => <Checkup /> },
  '/history': { el: () => <EditHistory /> },
  '/snapshots': { el: () => <Snapshots /> },
  '/experiments': { el: () => <Moved to="/track" params={EXPERIMENTS_MOVED} /> },
  '/track': { el: () => <TrackPage /> },
  '/food': { el: () => <FoodToday /> },
  '/close': { el: () => <CloseDay /> },
  '/plan': { el: () => <PlanEditor /> },
  '/hevy': { el: () => <Suspense fallback={null}><HevyImport /></Suspense> },
  '/records': { el: () => <RecordsWall /> },
  '/muscles': { el: () => <MuscleMapPage /> },
  '/you': { el: () => <You />, tab: 'you' },
  '/momentum': { el: () => <MomentumPage />, tab: 'you' },
  '/weeks': { el: () => <WeeksPage />, tab: 'you' },
  '/day': { el: () => <DayPage />, tab: 'you' },
  '/looking': { el: () => <Moved to="/reports" />, tab: 'you' },
  '/data': { el: () => <Moved to="/settings" />, tab: 'you' },
  '/insights': { el: () => <Moved to="/tracks" />, tab: 'you' },
  '/earned': { el: () => <Earned /> },
  '/review': { el: () => <Moved to="/reports/week" /> },
  '/settings': { el: () => <SettingsScreen /> },
  '/session': { el: () => <SessionScreen /> },
  '/session/done': { el: () => <SessionDone /> },
  '/session/view': { el: () => <SessionView /> },
  '/session/replay': { el: () => <Replay /> },
  '/achievements': { el: () => <AchievementsPage /> },
  // Readiness is retired (R3 x-ready); its stored answers stay. The body log takes its place.
  '/readiness': { el: () => <Moved to="/body" /> },
  '/body': { el: () => <BodyPage />, tab: 'you' },
  '/drinks': { el: () => <DrinksPage />, tab: 'you' },
  '/checkin': { el: () => <CheckInScreen /> },
  '/photos': { el: () => <PhotosPage /> },
  '/reports': { el: () => <ReportsPage />, tab: 'you' },
  '/reports/week': { el: () => <ReportPage key="week" mode="week" />, tab: 'you' },
  '/reports/month': { el: () => <ReportPage key="month" mode="month" />, tab: 'you' },
  '/reports/archive': { el: () => <Moved to="/reports" />, tab: 'you' },
  '/reports/corrections': { el: () => <Corrections />, tab: 'you' },
  '/week': { el: () => <Moved to="/reports/week" /> },
  '/receipt': { el: () => <Moved to="/reports/week" /> },
  '/map': { el: () => <MapPage /> },
  '/postcard': { el: () => <PostcardPage /> },
  '/stretch': { el: () => <StretchPage /> },
  '/stop': { el: () => <StopPage /> },
  '/arrive': { el: () => <ArrivalPage /> },
  '/chapter': { el: () => <ChapterFilmPage /> },
  '/road': { el: () => <RoadSoFarPage /> },
  '/passport': { el: () => <Moved to="/walk" /> },
  '/routes': { el: () => <ShelfPage /> },
  '/route': { el: () => <RouteScreen /> },
  '/join': { el: () => <JoinPage /> },
  '/finish': { el: () => <FinishPage /> },
  '/diary': { el: () => <Moved to="/reports" /> },
  '/climate': { el: () => <Moved to="/reports/month" /> },
  '/wrapped': { el: () => <WrappedPage /> },
  '/character': { el: () => <CharacterPage /> },
  '/physio': { el: () => <PhysioPage /> },
  '/reveal': { el: () => <RevealPage /> },
  '/dawn': { el: () => <DawnPage /> },
  '/proto/session': { el: () => <SessionProto /> },
  '/proto/train': { el: () => <TrainProto /> },
  '/proto/scenes': { el: () => <ScenesCheck /> },
  '/proto/art': { el: () => <ArtCheck /> },
  '/proto/scene': { el: () => <SceneCheck /> },
};

export function App() {
  const settings = useSettings();
  const route = useRoute();
  const today = useToday();
  const hasSettings = !!settings?.setupDone;
  useEffect(() => {
    if (hasSettings) void dailySnapshot(today).catch(() => undefined);
    // Days left unclosed play themselves (at 4 am, or on the next open after it). Football's code loads only for this.
    if (hasSettings) void import('./football/store/play').then((m) => m.playDue()).catch((e) => console.error('football catch-up', e));
  }, [hasSettings, today]);
  useEffect(() => {
    if (!hasSettings) return;
    document.addEventListener('visibilitychange', syncBridgeWhenVisible);
    const id = window.setInterval(syncBridgeWhenVisible, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', syncBridgeWhenVisible);
      window.clearInterval(id);
    };
  }, [hasSettings]);
  useThemeClass(settings, today);

  // Design prototypes use sample data only, so they open without setup (handy on a fresh phone).
  if (route.path.startsWith('/proto/') && PAGES[route.path]) return <RouteBoundary path={route.path} params={route.params}>{PAGES[route.path].el()}</RouteBoundary>;
  if (!settings) return null;
  if (!settings.setupDone) return <Setup />;

  const page = PAGES[route.path] ?? { el: () => <NotFound /> };
  const sheet = route.params.get('sheet');
  return (
    <div className="app">
      <RegionRoot />
      {/* O42 slip 20: while a page's code loads, its name shows rather than a blank page. */}
      <Suspense fallback={<div className="page"><p className="k-q page-loading" role="status">Opening {(route.path.split('/').filter(Boolean).pop() ?? 'today').replace(/-/g, ' ')}…</p></div>}><RouteBoundary path={route.path} params={route.params}>{page.el()}</RouteBoundary></Suspense>
      {page.tab && <TabBar active={page.tab} />}
      {/* Train shows its own "Back to the session" panel, so the floating pill would only cover it. */}
      {page.tab && route.path !== '/train' && <ResumePill />}
      {sheet && SHEETS[sheet]?.()}
      <CelebrationWatcher />
      <AchievementWatcher />
      <OpenCounters />
      <VisitLog />
      <PlanDefault />
      <MaintenanceWatcher />
      <ChallengeWatcher />
      <CardViewerHost />
      {!route.path.startsWith('/session') && <QuietSession />}
    </div>
  );
}

/** An install set up before the built-in plan existed gets it once, with the kit its loads assume. */
function PlanDefault() {
  const settings = useSettings();
  const missing = !!settings?.setupDone && !settings.plan;
  useEffect(() => {
    if (!missing) return;
    void patchSettings((s) => ({
      plan: s.plan ?? DEFAULT_PLAN,
      equipment: s.equipment.plates.length || s.equipment.fixed.length ? s.equipment : DEFAULT_EQUIPMENT,
    }));
  }, [missing]);
  return null;
}

/** Notes each screen and sheet opened, on the phone only, so the next audit shows what gets read. */
function VisitLog() {
  const route = useRoute();
  const prev = useRef<Route>(undefined);
  useEffect(() => {
    for (const v of visitsFor(prev.current, route)) void logUsage(v.kind, v.detail);
    prev.current = route;
  }, [route]);
  return null;
}

/** Counts the kinds of app opens a few achievements care about. */
function OpenCounters() {
  const settings = useSettings();
  const today = useToday();
  useEffect(() => {
    if (!settings?.setupDone) return;
    if (window.matchMedia?.('(display-mode: standalone)').matches) void bump('standalone', { day: today });
    if (settings.birthday && today.slice(5) === settings.birthday) void bump('birthday', { day: today });
  }, [settings?.setupDone, settings?.birthday, today]);
  return null;
}

function ResumePill() {
  const active = useActiveSession();
  const settings = useSettings();
  const now = useNow(1000);
  const sets = useLiveQuery(async () => (active ? await db.sets.where('sessionId').equals(active.id).toArray() : []), [active?.id]);
  if (!active || !settings) return null;
  const name = settings.plan ? findSession(settings.plan, active.session)?.name : undefined;
  return (
    <button type="button" className="resume" onClick={() => go('/session')}>
      <span className="dot" />
      {name ?? `Session ${active.session}`} · {clock(sessionClock(active, sets ?? [], now))}
      <span className="q">Resume</span>
    </button>
  );
}
