// The Story section: rivals, seasons, moments, the Old Selves and settings, one tap apart.
import { legendId } from '../../../football/rivals';
import { useEffect, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../../db/db';
import { loadLeague, type League } from '../../../football/store/league';
import type { FbSeason, StoredMatch } from '../../../football/store/tables';
import { scrapbook, summarise, upsets } from '../../../football/seasonStory';
import { NATIONS } from '../../../football/events';
import { clubName } from '../match/MatchBits';

import { kitsBySeason } from '../../../football/store/kitWall';
import { CREST_LINES, kitEntry } from '../../../football/kits';
import { MomentsView } from './Moments';
import { SeasonsView } from './Seasons';
import { WrappedView } from '../moments/Wrapped';
import { go, useRoute } from '../../../router';
import { OldSelves } from './OldSelves';
import { RivalsView } from './Rivals';
import { RivalryView } from './Rivalry';
import { SettingsView } from './Settings';
import { StoryLead } from './StoryLead';
import { ChronicleView } from './Chronicle';
import { dayOfLogging } from '../../../domain/dates';

/** A side's name in the story: a nation in the World Cup, a club otherwise. */
const sideName = (id: string) => NATIONS.find((n) => n.id === id)?.name ?? clubName(id);

export const STORY_VIEWS = [
  { id: 'home', label: 'Story' },
  { id: 'chronicle', label: 'Chronicle' },
  { id: 'rivals', label: 'Rivals' },
  { id: 'seasons', label: 'Seasons' },
  { id: 'moments', label: 'Moments' },
  { id: 'olds', label: 'Old Selves' },
  { id: 'settings', label: 'Settings' },
] as const;
export type StoryViewId = (typeof STORY_VIEWS)[number]['id'];

export interface Story { l: League; all: StoredMatch[]; seasons: FbSeason[] }
const loadStory = async (): Promise<Story | null> => {
  const l = await loadLeague();
  return l ? { l, all: await db.fbMatches.orderBy('date').toArray(), seasons: await db.fbSeasons.toArray() } : null;
};
export const useStory = () => useLiveQuery(loadStory, []);

export function StoryView({ s, view, extra }: { s: Story; view: StoryViewId; extra?: Partial<Record<StoryViewId, ReactNode>> }) {
  return (
    <>
      {view === 'home' && <StoryLead s={s} />}
      {view === 'chronicle' && <ChronicleView master={s.l.save.master} today={dayOfLogging(Date.now())} />}
      {view === 'rivals' && <RivalsView rivals={s.l.save.rivals} matches={s.all} />}
      {view === 'seasons' && <SeasonsView list={s.seasons.map((x) => summarise(x, s.all, s.seasons))} kitOf={(n) => kitName(s, n)} crestOf={(n) => crestName(s, n)} />}
      {view === 'moments' && <MomentsView upsets={upsets(s.all, s.seasons)} cards={scrapbook(s.all, s.seasons, sideName)} own={s.l.save.crest} />}
      {view === 'olds' && <OldSelves clubs={[...s.l.clubs.values()]} tierOf={s.l.season.tierOf} retired={s.l.save.retired} />}
      {view === 'settings' && <div className="lt-set"><SettingsView s={s.l.save} /></div>}
      {extra?.[view] ?? null}
    </>
  );
}

export function StoryHome({ extra }: { extra?: (s: Story) => Partial<Record<StoryViewId, ReactNode>> }) {
  const { params } = useRoute();
  const s = useStory();
  if (s === undefined) return null;
  if (s === null) return <p className="k-q">The story starts once you found the club.</p>;
  const v = (params.get('view') ?? 'home') as StoryViewId;
  return <StoryView s={s} view={STORY_VIEWS.some((x) => x.id === v) ? v : 'home'} extra={extra?.(s)} />;
}

export function RivalRoute({ id }: { id: string }) {
  const s = useStory();
  if (!s) return null;
  const r = s.l.save.rivals.find((x) => x.clubId === id) ?? (id === legendId() ? { clubId: id, how: 'legend' as const, since: '' } : undefined);
  return (
    <>
      {r ? <RivalryView r={r} matches={s.all} own={s.l.save.crest} /> : <p className="fb-s">Not a rival any more.</p>}
    </>
  );
}

const kitName = (s: Story, n: number) => {
  const id = kitsBySeason(s.l.save, n)[n]?.home ?? '';
  return id.startsWith('FIRST:') ? 'The founding shirt' : `Home: ${kitEntry(id)?.name ?? id}`;
};
const crestName = (s: Story, n: number) => {
  const h = (s.l.save.crestHistory ?? []).filter((x) => x.season <= n && x.opt !== 'keep').pop();
  return h ? `Crest: ${CREST_LINES[h.step]}` : '';
};

export function WrappedRoute({ season }: { season: number }) {
  const s = useStory();
  const x = s ? s.seasons.find((y) => y.id === season && !!y.final) : undefined;
  // An old or bare link with no finished season lands on the seasons list, never a blank page.
  const missing = s === null || (!!s && !x);
  useEffect(() => {
    if (missing) go('/football/story', { view: 'seasons' }, { replace: true });
  }, [missing]);
  if (!s || !x) return null;
  return <WrappedView s={summarise(x, s.all, s.seasons)} onDone={() => go('/football/story', { view: 'seasons' }, { replace: true })} />;
}
