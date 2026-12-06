// The story pack: the file the weekly Storymaster session writes, and the checks the app runs before it takes one.
// Rules mirror Storymaster/check_pack.py. A pack with any error is refused whole.
import type { DayKey } from '../../domain/dates';
import { OWN } from '../store/season';

export type MoveType = 'score' | 'injury' | 'sack' | 'hire' | 'transfer' | 'loan' | 'form' | 'rival' | 'storyline' | 'news' | 'chat';

export type Move =
  | { type: 'score'; home: string; away: string; comp: 'league' | 'cup' | 'friendly'; score: [number, number] }
  | { type: 'injury'; person: string; club: string; days: number; what: string }
  | { type: 'sack'; club: string; why: string }
  | { type: 'hire'; club: string; person: string; from: string }
  | { type: 'transfer'; person: string; from: string; to: string; fee: number }
  | { type: 'loan'; person: string; from: string; to: string; until: DayKey }
  | { type: 'form'; club: string; delta: number; days: number; why: string }
  | { type: 'rival'; a: string; b: string; why: string }
  | { type: 'storyline'; id: string; action: 'open' | 'advance' | 'close'; title: string; text: string; clubs?: string[]; people?: string[] }
  | { type: 'news'; where: 'front' | 'roundup' | 'press' | 'club'; headline: string; text: string; clubs?: string[]; people?: string[] }
  | { type: 'chat'; speaker: string; text: string };

/** `chapter` is added by the import, so the log can say which chapter a move came from. */
export interface PackEvent { id: string; on: DayKey; move: Move; chapter?: number }

export interface StoryPack {
  app: 'health';
  kind: 'storypack';
  version: 1;
  chapter: number;
  writtenAt: DayKey;
  basedOn?: string;
  notebook?: string;
  chronicle: { title: string; opening: string; pages?: { on: DayKey; title: string; text: string }[] };
  front?: { on: DayKey; headline: string; text: string; clubs?: string[] };
  lore?: { id: string; clubs?: string[]; people?: string[]; text: string }[];
  events?: PackEvent[];
  wishlist?: { want: string; why?: string }[];
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MOVES: Record<MoveType, string[]> = {
  score: ['home', 'away', 'comp', 'score'], injury: ['person', 'club', 'days', 'what'], sack: ['club', 'why'],
  hire: ['club', 'person', 'from'], transfer: ['person', 'from', 'to', 'fee'], loan: ['person', 'from', 'to', 'until'],
  form: ['club', 'delta', 'days', 'why'], rival: ['a', 'b', 'why'],
  storyline: ['id', 'action', 'title', 'text', 'clubs', 'people'], news: ['where', 'headline', 'text', 'clubs', 'people'],
  chat: ['speaker', 'text'],
};
const OPTIONAL = new Set(['clubs', 'people']);
const CLUB_FIELDS = ['home', 'away', 'club', 'from', 'to', 'a', 'b'];
/** The pack writes Brabo as "brabo"; the app's own club id (OWN) is accepted too. */
const BRABO = new Set(['brabo', OWN]);

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isInt = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x);
const isDate = (x: unknown): boolean => typeof x === 'string' && DATE.test(x);

/** `clubIds` is the world's club ids plus OWN; "brabo" is always allowed as Brabo's name in a pack. */
export function checkPack(raw: unknown, clubIds: ReadonlySet<string>): { ok: true; pack: StoryPack } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const e = (s: string) => errors.push(s);
  if (!isObj(raw)) return { ok: false, errors: ['header: the file is not a story pack'] };
  const pack = raw;
  if (pack.app !== 'health' || pack.kind !== 'storypack' || pack.version !== 1) e('header: app must be "health", kind "storypack", version 1');
  if (!isInt(pack.chapter) || pack.chapter < 1) e('chapter: a whole number from 1');
  if (!isDate(pack.writtenAt)) e('writtenAt: a YYYY-MM-DD date');
  const ch = isObj(pack.chronicle) ? pack.chronicle : {};
  if (!ch.title || !ch.opening) e('chronicle: needs a title and an opening');
  if (ch.pages !== undefined && !Array.isArray(ch.pages)) e('chronicle.pages: must be a list');
  for (const p of Array.isArray(ch.pages) ? ch.pages : []) {
    if (!isObj(p) || !isDate(p.on) || !p.title || !p.text) e('chronicle.pages: each needs on, title, text');
  }
  if (pack.events !== undefined && !Array.isArray(pack.events)) e('events: must be a list');
  const known = (id: unknown) => typeof id === 'string' && (clubIds.has(id) || BRABO.has(id));
  const ids = new Set<unknown>();
  const events = Array.isArray(pack.events) ? pack.events : [];
  events.forEach((evRaw, i) => {
    const ev = isObj(evRaw) ? evRaw : {};
    const where = `events[${i}] ${ev.id ?? '?'}`;
    if (ids.has(ev.id)) e(where + ': duplicate id');
    ids.add(ev.id);
    if (!isDate(ev.on)) e(where + ': on must be YYYY-MM-DD');
    const mv = isObj(ev.move) ? ev.move : {};
    const t = mv.type as MoveType;
    if (typeof t !== 'string' || !Object.prototype.hasOwnProperty.call(MOVES, t)) { e(`${where}: unknown move "${String(mv.type)}"; put it in the wishlist`); return; }
    const need = MOVES[t].filter((f) => !OPTIONAL.has(f) && !(f in mv));
    if (need.length) e(`${where}: ${t} needs ${need.sort().join(', ')}`);
    const extra = Object.keys(mv).filter((k) => k !== 'type' && !MOVES[t].includes(k));
    if (extra.length) e(`${where}: ${t} does not take ${extra.sort().join(', ')}`);
    for (const f of CLUB_FIELDS) {
      if (f in mv && !known(mv[f]) && !(t === 'hire' && f === 'from' && mv[f] === 'free')) e(`${where}: ${f} "${String(mv[f])}" is not a club id`);
    }
    const named = [...CLUB_FIELDS.map((f) => mv[f]), ...(Array.isArray(mv.clubs) ? mv.clubs : [])];
    if (named.some((n) => typeof n === 'string' && BRABO.has(n)) && !['rival', 'news', 'storyline'].includes(t)) e(`${where}: ${t} may not touch Brabo (its results and squad stay earned)`);
    if (t === 'score' && !(Array.isArray(mv.score) && mv.score.length === 2 && mv.score.every((x) => isInt(x) && x >= 0 && x <= 15))) e(`${where}: score is [home, away], whole numbers 0 to 15`);
    if (t === 'form' && !(isInt(mv.delta) && mv.delta >= -10 && mv.delta <= 10)) e(`${where}: delta is a whole number from -10 to 10`);
    if (t === 'injury' && !(isInt(mv.days) && mv.days >= 1 && mv.days <= 200)) e(`${where}: days from 1 to 200`);
  });
  if (pack.lore !== undefined && !Array.isArray(pack.lore)) e('lore: must be a list');
  for (const l of Array.isArray(pack.lore) ? pack.lore : []) {
    if (!isObj(l) || !l.id || !l.text) e('lore: each needs id and text');
  }
  if (errors.length) return { ok: false, errors };
  return { ok: true, pack: pack as unknown as StoryPack };
}
