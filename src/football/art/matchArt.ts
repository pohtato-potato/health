// Which painting each match screen shows, decided in one place (Phase 3, Claude's calls 1-9).
import { ART } from '../../art/manifest';
import type { ChanceEvent } from '../types';
import { homeStage } from './tonightArt';

export type Moment = 'walkout' | 'lineup' | 'goal' | 'concede' | 'save' | 'halftime' | 'ft-win' | 'ft-draw' | 'ft-loss'
  | 'screamer' | 'late-winner' | 'pens-won' | 'pens-lost';

const has = (id: string): string | undefined => (id in ART ? id : undefined);

/** Call 2: a fixed weather per away match: wet when hash % 100 < 35. Home is always dry. */
export function awayWeather(matchId: string): 'wet' | 'dry' {
  let h = 0;
  for (let i = 0; i < matchId.length; i++) h = (Math.imul(h, 31) + matchId.charCodeAt(i)) >>> 0;
  return h % 100 < 35 ? 'wet' : 'dry';
}

/** Calls 3-4: away has no screamer, late winner or penalties painting; they borrow the goal or full-time one. */
const AWAY_KIND: Record<Moment, string> = {
  walkout: 'walkout', lineup: 'lineup', goal: 'goal', concede: 'concede', save: 'save', halftime: 'halftime',
  'ft-win': 'ft-win', 'ft-draw': 'ft-draw', 'ft-loss': 'ft-loss',
  screamer: 'goal', 'late-winner': 'goal', 'pens-won': 'ft-win', 'pens-lost': 'ft-loss',
};

export function momentArt(o: { moment: Moment; home: boolean; moved: boolean; done: readonly string[]; oppId: string; matchId: string }): { id: string; backdrop: boolean } | undefined {
  if (o.home) {
    if (!o.moved) return undefined;
    const stage = homeStage(o.done);
    if (stage === 6) {
      const id = has(`fb-m-home-${o.moment}`);
      return id ? { id, backdrop: false } : undefined;
    }
    const id = has(`fb-home-s${stage}-r4`);
    return id ? { id, backdrop: true } : undefined;
  }
  const kind = AWAY_KIND[o.moment];
  const extra = o.oppId === 'new' && kind === 'goal' ? 'fb-m-away-newcastle-goal'
    : o.oppId === 'bvb' && kind === 'ft-loss' ? 'fb-m-away-dortmund-loss' : undefined;
  const id = (extra && has(extra)) ?? has(`fb-m-away-${awayWeather(o.matchId)}-${kind}`);
  return id ? { id, backdrop: false } : undefined;
}

const LIVE = {
  swoop: 'fb-live-swoop-goalmouth', their: 'fb-live-their-chance-net', pitch: 'fb-live-pitch-plate',
  freeze: 'fb-live-call-freeze', studio: 'fb-live-halftime-studio',
} as const;
export const liveArt = (kind: keyof typeof LIVE): string | undefined => has(LIVE[kind]);

/** Call 7: long shots play on the pitch plate, other attacks swoop into the goalmouth, theirs are seen from behind our net. */
export function watchWay(side: 'atk' | 'def', type: string): 'swoop' | 'pitch' | 'their' {
  if (side === 'def') return 'their';
  return type === 'Long shot' || type === 'Long-range effort' ? 'pitch' : 'swoop';
}

/** The game's own ids and names for each painted trophy (call 9). Tier cups are absent on purpose. */
export const TROPHY_ART_IDS: Record<string, string> = {
  bigcup: 'bigcup', paircup: 'paircup', crown: 'crown', div2: 'div2', div3: 'div3',
  'The Big Cup': 'bigcup', 'The Pair Cup': 'paircup',
  'The Crown League': 'crown', 'Division Two': 'div2', 'Division Three': 'div3',
  'The Scheldt Shield': 'scheldt', 'Coupe de Belgique': 'coupe', 'The Lowlands Lantern': 'lantern',
  'Coppa Italia': 'coppa', 'The North Sea Cup': 'northsea', 'DFB-Pokal': 'dfb', 'Copa del Rey': 'rey',
  'The FA Cup': 'fa', 'The Conference League': 'conf', 'The Europa League': 'europa',
  'The Champions League': 'ucl', 'The Club World Cup': 'cwc',
};

export function trophyArt(id: string, scene: 'plinth' | 'lift'): string | undefined {
  // The pair cup's own name carries its divisions ("The Pair Cup: Division Two and ...").
  const key = (Object.hasOwn(TROPHY_ART_IDS, id) ? TROPHY_ART_IDS[id] : undefined) ?? (id.startsWith('The Pair Cup') ? 'paircup' : undefined);
  return key ? has(`fb-${scene === 'plinth' ? 'tro' : 'lift'}-${key}`) : undefined;
}

/** Whether a chance ended in a goal for either side (a kept ball never counts). One definition for the app. */
export const isGoal = (c: ChanceEvent) => !c.kept && (c.side === 'atk' ? c.ok : !c.ok);

/** Call 5: we win at full time and the goal that put us ahead for good, from level or behind, came at 88' or later. */
export function isLateWinner(chances: readonly ChanceEvent[], result: { us: number; them: number }): boolean {
  if (result.us <= result.them) return false;
  let us = 0, them = 0, minute = -1;
  for (const c of chances) {
    if (!isGoal(c)) continue;
    const wasAhead = us > them;
    if (c.side === 'atk') us++; else them++;
    if (!wasAhead && us > them) minute = c.minute;
  }
  return minute >= 88;
}

/** Call 10: the season recap's paintings. The book covers a promotion or a trophy, the programme a normal season. */
export type SeasonScene =
  | { kind: 'cover'; book: boolean }
  | { kind: 'end'; outcome: 'promoted' | 'stayed' | 'relegated' }
  | { kind: 'axis'; axis: string }
  | { kind: 'quiet' };

export function seasonArt(scene: SeasonScene): string | undefined {
  switch (scene.kind) {
    case 'cover': return has(`fb-season-cover-${scene.book ? 'book' : 'programme'}`);
    case 'end': return has(`fb-season-${scene.outcome}`);
    case 'axis': return has(`fb-season-axis-${scene.axis.toLowerCase()}`);
    case 'quiet': return has('fb-season-quiet-night');
  }
}
