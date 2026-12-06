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
/** Fields that are names or ids (200 characters); every other string is text (2,000). */
const NAME_FIELDS = new Set(['person', 'speaker', 'id']);
const ENUMS: Record<string, readonly string[]> = {
  comp: ['league', 'cup', 'friendly'], where: ['front', 'roundup', 'press', 'club'], action: ['open', 'advance', 'close'],
};
export const MAX_NAME = 200, MAX_TEXT = 2000, MAX_NOTEBOOK = 20000, MAX_EVENTS = 200, MAX_LIST = 200;
/** The pack writes Brabo as "brabo"; the app's own club id (OWN) is accepted too. */
const BRABO = new Set(['brabo', OWN]);

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isInt = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x);
const has = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);
/** A real calendar date: YYYY-MM-DD that survives a round trip. */
const isDate = (x: unknown): x is DayKey => {
  if (typeof x !== 'string' || !DATE.test(x)) return false;
  const d = new Date(`${x}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === x;
};
const str = (x: unknown, max: number): x is string => typeof x === 'string' && x.length > 0 && x.length <= max;
const strList = (x: unknown, max: number): x is string[] => Array.isArray(x) && x.length <= MAX_LIST && x.every((v) => str(v, max));

/**
 * `clubIds` is the world's club ids plus OWN; "brabo" is always allowed as Brabo's name in a pack. `lastPlayed` (when
 * given) is the last day the world has played: nothing may be dated on or before it. A refusal says where and what, never
 * the value, so the owner does not read the plot.
 */
export function checkPack(raw: unknown, clubIds: ReadonlySet<string>, lastPlayed?: DayKey | null): { ok: true; pack: StoryPack } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const e = (s: string) => errors.push(s);
  if (!isObj(raw)) return { ok: false, errors: ['header: the file is not a story pack'] };
  const pack = raw;
  const known = (id: unknown) => typeof id === 'string' && (clubIds.has(id) || BRABO.has(id));
  const future = (on: unknown, where: string) => {
    if (!isDate(on)) { e(`${where}: on must be a real YYYY-MM-DD date`); return; }
    if (lastPlayed && on <= lastPlayed) e(`${where}: that day is already played`);
  };
  const clubList = (x: unknown, where: string) => {
    if (x === undefined) return;
    if (!strList(x, MAX_NAME)) e(`${where}: clubs must be a list of club ids`);
    else if (!x.every(known)) e(`${where}: clubs has an id that is not a known club`);
  };
  if (pack.app !== 'health' || pack.kind !== 'storypack' || pack.version !== 1) e('header: app must be "health", kind "storypack", version 1');
  if (!isInt(pack.chapter) || pack.chapter < 1) e('chapter: a whole number from 1');
  if (!isDate(pack.writtenAt)) e('writtenAt: a YYYY-MM-DD date');
  if (pack.basedOn !== undefined && !(typeof pack.basedOn === 'string' && pack.basedOn.length <= MAX_NAME)) e('basedOn: must be text up to 200 characters');
  if (pack.notebook !== undefined && !(typeof pack.notebook === 'string' && pack.notebook.length <= MAX_NOTEBOOK)) e('notebook: must be text up to 20,000 characters');
  const ch = isObj(pack.chronicle) ? pack.chronicle : {};
  if (!str(ch.title, MAX_TEXT) || !str(ch.opening, MAX_TEXT)) e('chronicle: needs a title and an opening, as text up to 2,000 characters');
  if (ch.pages !== undefined && !(Array.isArray(ch.pages) && ch.pages.length <= MAX_LIST)) e('chronicle.pages: must be a list of up to 200');
  (Array.isArray(ch.pages) ? ch.pages : []).forEach((p, i) => {
    const where = `chronicle.pages[${i}]`;
    if (!isObj(p) || !str(p.title, MAX_TEXT) || !str(p.text, MAX_TEXT)) e(`${where}: needs a title and text, as text up to 2,000 characters`);
    future(isObj(p) ? p.on : undefined, where);
  });
  if (pack.front !== undefined) {
    const f = pack.front;
    if (!isObj(f)) e('front: must be an object');
    else {
      if (!str(f.headline, MAX_TEXT) || !str(f.text, MAX_TEXT)) e('front: needs a headline and text, as text up to 2,000 characters');
      future(f.on, 'front');
      clubList(f.clubs, 'front');
    }
  }
  if (pack.wishlist !== undefined) {
    if (!(Array.isArray(pack.wishlist) && pack.wishlist.length <= MAX_LIST)) e('wishlist: must be a list of up to 200');
    else pack.wishlist.forEach((w, i) => {
      if (!isObj(w) || !str(w.want, MAX_TEXT) || (w.why !== undefined && !(typeof w.why === 'string' && w.why.length <= MAX_TEXT))) e(`wishlist[${i}]: needs want (and optionally why), as text`);
    });
  }
  if (pack.events !== undefined && !(Array.isArray(pack.events) && pack.events.length <= MAX_EVENTS)) e('events: must be a list of at most 200');
  const ids = new Set<unknown>();
  const events = Array.isArray(pack.events) && pack.events.length <= MAX_EVENTS ? pack.events : [];
  events.forEach((evRaw, i) => {
    const ev = isObj(evRaw) ? evRaw : {};
    const where = `events[${i}]`;
    if (!str(ev.id, MAX_NAME)) e(`${where}: id must be text up to 200 characters`);
    else if (ids.has(ev.id)) e(`${where}: duplicate id`);
    ids.add(ev.id);
    future(ev.on, where);
    const mv = isObj(ev.move) ? ev.move : {};
    const t = mv.type as MoveType;
    if (typeof t !== 'string' || !has(MOVES, t)) { e(`${where}: unknown move type; put it in the wishlist`); return; }
    const need = MOVES[t].filter((f) => !OPTIONAL.has(f) && !has(mv, f));
    if (need.length) e(`${where}: ${t} needs ${need.sort().join(', ')}`);
    const extra = Object.keys(mv).filter((k) => k !== 'type' && !MOVES[t].includes(k));
    if (extra.length) e(`${where}: ${t} does not take ${extra.sort().join(', ')}`);
    for (const f of MOVES[t]) {
      if (!has(mv, f) || f === 'score' || f === 'days' || f === 'delta' || f === 'fee' || f === 'until' || f === 'clubs' || f === 'people') continue;
      const v = mv[f];
      if (CLUB_FIELDS.includes(f)) {
        if (typeof v !== 'string') e(`${where}: ${f} must be a club id`);
        else if (!known(v) && !(t === 'hire' && f === 'from' && v === 'free')) e(`${where}: ${f} is not a known club id`);
      } else if (ENUMS[f]) {
        if (typeof v !== 'string' || !ENUMS[f].includes(v)) e(`${where}: ${f} is not one of ${ENUMS[f].join(', ')}`);
      } else if (!str(v, NAME_FIELDS.has(f) ? MAX_NAME : MAX_TEXT)) e(`${where}: ${f} must be text up to ${NAME_FIELDS.has(f) ? '200' : '2,000'} characters`);
    }
    clubList(mv.clubs, where);
    if (mv.people !== undefined && !strList(mv.people, MAX_NAME)) e(`${where}: people must be a list of names`);
    const named = [...CLUB_FIELDS.map((f) => mv[f]), ...(Array.isArray(mv.clubs) ? mv.clubs : [])];
    if (named.some((n) => typeof n === 'string' && BRABO.has(n)) && !['rival', 'news', 'storyline'].includes(t)) e(`${where}: ${t} may not touch Brabo (its results and squad stay earned)`);
    if (t === 'score' && !(Array.isArray(mv.score) && mv.score.length === 2 && mv.score.every((x) => isInt(x) && x >= 0 && x <= 15))) e(`${where}: score is [home, away], whole numbers 0 to 15`);
    if (t === 'form' && !(isInt(mv.delta) && mv.delta >= -10 && mv.delta <= 10)) e(`${where}: delta is a whole number from -10 to 10`);
    if (t === 'form' && !(isInt(mv.days) && mv.days >= 1 && mv.days <= 120)) e(`${where}: days from 1 to 120`);
    if (t === 'injury' && !(isInt(mv.days) && mv.days >= 1 && mv.days <= 200)) e(`${where}: days from 1 to 200`);
    if (t === 'transfer' && !(typeof mv.fee === 'number' && Number.isFinite(mv.fee) && mv.fee >= 0)) e(`${where}: fee is a number from 0`);
    if (t === 'loan' && !isDate(mv.until)) e(`${where}: until must be a real YYYY-MM-DD date`);
  });
  if (pack.lore !== undefined && !(Array.isArray(pack.lore) && pack.lore.length <= MAX_LIST)) e('lore: must be a list of up to 200');
  (Array.isArray(pack.lore) ? pack.lore : []).forEach((l, i) => {
    const where = `lore[${i}]`;
    if (!isObj(l) || !str(l.id, MAX_NAME) || !str(l.text, MAX_TEXT)) { e(`${where}: needs id (up to 200) and text (up to 2,000)`); return; }
    clubList(l.clubs, where);
    if (l.people !== undefined && !strList(l.people, MAX_NAME)) e(`${where}: people must be a list of names`);
  });
  if (errors.length) return { ok: false, errors };
  return { ok: true, pack: pack as unknown as StoryPack };
}
