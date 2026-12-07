// The Storymaster's moves, applied on their day. Brabo ("brabo" or OWN) is never touched by a move except rival/news/storyline.
import { addDays, type DayKey } from '../../domain/dates';
import { clubById } from '../data/load';
import type { Comp } from '../types';
import { OWN } from '../store/season';
import type { World } from '../store/play';
import type { ChatLine } from '../story4/types';
import { hashSeed } from '../rng';
import { changeClub, peopleAt, personFromSnapshot } from '../world/people';
import { pushStory, story } from '../world/stories';
import type { Person } from '../world/types';
import type { Move, PackEvent } from './pack';
import { addFill } from './fills';
import { emptyMaster, type Fill, type MasterState } from './state';

/** Packs say "brabo"; the app says OWN. Both mean Brabo. */
const norm = (id: string): string => (id === 'brabo' ? OWN : id);
const CLUB_FIELDS = ['home', 'away', 'club', 'from', 'to', 'a', 'b'] as const;
const OPEN_TO_BRABO = new Set(['rival', 'news', 'storyline']);
/** A pack's `cup` also means a play-off match. */
const CUPS = new Set<string>(['bigcup', 'tiercup', 'continental', 'clubworld', 'worldcup', 'playoff']);
const MAX_LOG = 500, KEEP_FRONT_DAYS = 30;

const clubsOf = (m: Move): string[] => {
  const rec = m as unknown as Record<string, unknown>;
  const out = CLUB_FIELDS.flatMap((f) => (typeof rec[f] === 'string' ? [norm(rec[f] as string)] : []));
  if (Array.isArray(rec.clubs)) out.push(...(rec.clubs as string[]).map(norm));
  return out;
};
const touchesBrabo = (m: Move): boolean => !OPEN_TO_BRABO.has(m.type) && clubsOf(m).includes(OWN);

type Result = { ok: true } | { ok: false; why: string };
const fail = (why: string): Result => ({ ok: false, why });
const OK: Result = { ok: true };

function findAt(w: World, name: string, club: string): Person | undefined {
  for (const p of peopleAt(w.people, club)) if (p.name === name && p.retired === null) return p;
  return undefined;
}

function say(w: World, date: DayKey, headline: string, text: string, o: { lead?: boolean; weight?: number; clubs?: string[]; people?: string[]; chapter?: number } = {}) {
  const s = story(date, { kind: 'master', headline, text, ...(o.lead ? { lead: true } : {}) }, {
    weight: o.weight ?? (o.lead ? 95 : 60), subjects: { clubs: (o.clubs ?? []).map(norm), people: o.people ?? [], habits: [] },
  });
  // Two chapters can say the same thing on the same day: the chapter keeps their stories apart.
  pushStory(w, o.chapter ? { ...s, id: `c${o.chapter}:${s.id}` } : s);
}

function log(m: MasterState, ev: PackEvent, r: Result): void {
  m.log.push({ chapter: ev.chapter ?? m.chapter, eventId: ev.id, on: ev.on, ok: r.ok, ...(r.ok ? {} : { why: r.why }) });
  if (m.log.length > MAX_LOG) m.log = m.log.slice(-MAX_LOG);
}

const fresh = (w: World): MasterState | undefined => {
  if (!w.save.master) return undefined;
  // Copy from the merged state, so a restored or hand-edited master that lacks a field still works.
  const base = { ...emptyMaster(), ...w.save.master };
  return { ...base, log: [...base.log], queue: [...base.queue], forms: [...base.forms], rivalries: [...base.rivalries], storylines: [...base.storylines], front: [...base.front], ...(Array.isArray(base.fills) ? { fills: [...base.fills] } : {}) };
};

/** Applies tonight's queued moves; a move dated earlier is logged as already played. */
export function applyMasterDay(w: World, date: DayKey): void {
  const m = fresh(w);
  if (!m) return;
  // A pack's front entry leads the front page on its own date.
  for (const f of m.front) if (f.on === date) say(w, date, f.headline, f.text, { lead: true, clubs: f.clubs, chapter: f.chapter });
  // Tidy: a form move that has run out, and a front entry more than 30 days old, are done with.
  const oldest = addDays(date, -KEEP_FRONT_DAYS);
  const tidy = m.forms.some((f) => date >= f.until) || m.front.some((f) => f.on < oldest);
  if (tidy) { m.forms = m.forms.filter((f) => date < f.until); m.front = m.front.filter((f) => f.on >= oldest); }
  if (!m.queue.length) { if (tidy) w.save.master = m; return; }
  const keep: PackEvent[] = [];
  const later: PackEvent[] = [];
  for (const ev of [...m.queue]) {
    if (ev.on > date) { keep.push(ev); continue; }
    if (ev.on < date) { log(m, ev, fail('day already played')); continue; }
    if (ev.move.type === 'score') {
      // Stays queued for forcedScore, unless it names Brabo.
      if (touchesBrabo(ev.move)) log(m, ev, fail('may not touch Brabo'));
      else keep.push(ev);
      continue;
    }
    let r: Result;
    try { r = apply(w, m, ev, date, later); } catch (err) { r = fail(`move failed: ${err instanceof Error ? err.message : 'unknown error'}`); }
    log(m, ev, r);
  }
  m.queue = [...keep, ...later];
  w.save.master = m;
}

/** At the end of a night: a score still waiting for tonight had no match to land on. */
export function closeMasterDay(w: World, date: DayKey): void {
  const m = fresh(w);
  if (!m || !m.queue.some((e) => e.on <= date && e.move.type === 'score')) return;
  const keep: PackEvent[] = [];
  for (const ev of m.queue) {
    if (ev.on <= date && ev.move.type === 'score') log(m, ev, fail(ev.on < date ? 'day already played' : 'no such match that day'));
    else keep.push(ev);
  }
  m.queue = keep;
  w.save.master = m;
}

function apply(w: World, m: MasterState, ev: PackEvent, date: DayKey, later: PackEvent[]): Result {
  const mv = ev.move;
  if (touchesBrabo(mv)) return fail('may not touch Brabo');
  const known = (id: string) => w.clubs.has(norm(id));
  switch (mv.type) {
    case 'score': return OK;
    case 'injury': {
      if (!known(mv.club)) return fail(`no such club "${mv.club}"`);
      const p = findAt(w, mv.person, mv.club);
      if (!p) return fail(`${mv.person} is not at ${mv.club}`);
      if (p.habitId || p.former) return fail(`${mv.person} is one of yours`);
      p.banned = mv.days;
      w.people.set(p.id, p);
      say(w, date, `${p.name} out for ${mv.days} days`, `${p.name} out for ${mv.days} days: ${mv.what}`, { clubs: [mv.club], people: [p.id], weight: 55, chapter: ev.chapter });
      return OK;
    }
    case 'sack': {
      if (!known(mv.club)) return fail(`no such club "${mv.club}"`);
      const boss = [...peopleAt(w.people, mv.club)].find((p) => p.kind === 'manager' && p.retired === null);
      if (!boss) return fail(`${mv.club} has no manager to sack`);
      release(w, boss, date);
      pushStory(w, story(date, { kind: 'sacking', clubId: mv.club, managerId: boss.id, reason: mv.why }, { weight: 70, subjects: { clubs: [mv.club], people: [boss.id], habits: [] } }));
      return OK;
    }
    case 'hire': {
      if (!known(mv.club)) return fail(`no such club "${mv.club}"`);
      let boss: Person | undefined;
      for (const p of w.people.values()) if (p.name === mv.person && p.retired === null && (p.kind === 'manager' || p.kind === 'free')) { boss = p; break; }
      if (boss && boss.clubId === OWN) return fail('may not touch Brabo');
      const incumbent = [...peopleAt(w.people, mv.club)].find((p) => p.kind === 'manager' && p.retired === null);
      if (incumbent && incumbent === boss) return fail(`${mv.person} already manages ${mv.club}`);
      if (incumbent) release(w, incumbent, date);
      if (boss) { boss.kind = 'manager'; changeClub(boss, mv.club, date); }
      else {
        const id = `master:mgr:${mv.club}:${hashSeed(mv.person).toString(36)}`;
        let nation = '';
        try { nation = clubById(mv.club).country ?? ''; } catch { /* a club the data does not know */ }
        boss = personFromSnapshot({ name: mv.person, nation, rating: 60, potential: 60, invented: true }, id, 'manager', mv.club, date);
      }
      w.people.set(boss.id, boss);
      pushStory(w, story(date, { kind: 'hiring', clubId: mv.club, managerId: boss.id }, { weight: 60, subjects: { clubs: [mv.club], people: [boss.id], habits: [] } }));
      return OK;
    }
    case 'transfer':
    case 'loan': {
      for (const c of [mv.from, mv.to]) if (!known(c)) return fail(`no such club "${c}"`);
      const p = findAt(w, mv.person, mv.from);
      if (!p || (p.kind !== 'player' && p.kind !== 'youth')) return fail(`${mv.person} is not at ${mv.from}`);
      if (p.habitId || p.former) return fail(`${mv.person} is one of yours`);
      changeClub(p, mv.to, date);
      w.people.set(p.id, p);
      const fee = mv.type === 'transfer' ? mv.fee * 1_000_000 : 0;
      pushStory(w, story(date, { kind: 'transfer', personId: p.id, from: mv.from, to: mv.to, deadline: false, size: fee >= 10_000_000 ? 'big' : 'small', fee }, {
        weight: fee >= 10_000_000 ? 80 : 40, subjects: { clubs: [mv.from, mv.to], people: [p.id], habits: [] },
      }));
      if (mv.type === 'loan' && mv.until > date) later.push({ id: `c${ev.chapter ?? 0}:${ev.id}:return`, on: mv.until, chapter: ev.chapter, move: { type: 'transfer', person: mv.person, from: mv.to, to: mv.from, fee: 0 } });
      return OK;
    }
    case 'form': {
      if (!known(mv.club)) return fail(`no such club "${mv.club}"`);
      m.forms.push({ club: mv.club, delta: mv.delta, until: addDays(date, mv.days), ...(ev.chapter ? { chapter: ev.chapter } : {}) });
      return OK;
    }
    case 'rival': {
      const a = norm(mv.a), b = norm(mv.b);
      if (!known(a) || !known(b)) return fail('no such club');
      if (!m.rivalries.some((r) => (r.a === a && r.b === b) || (r.a === b && r.b === a))) m.rivalries.push({ a, b, why: mv.why, since: date, ...(ev.chapter ? { chapter: ev.chapter } : {}) });
      say(w, date, `${nameOf(a)} and ${nameOf(b)}: a rivalry`, mv.why, { clubs: [a, b], weight: 50, chapter: ev.chapter });
      return OK;
    }
    case 'storyline': {
      const clubs = (mv.clubs ?? []).map(norm), people = mv.people ?? [];
      const i = m.storylines.findIndex((s) => s.id === mv.id);
      const prev = i >= 0 ? m.storylines[i] : undefined;
      const next = { id: mv.id, title: mv.title, text: mv.text, clubs, people, open: mv.action !== 'close', since: prev?.since ?? date, last: date, ...(ev.chapter ? { chapter: ev.chapter } : {}) };
      if (i >= 0) m.storylines[i] = next; else m.storylines.push(next);
      if (mv.action !== 'advance') say(w, date, mv.title, mv.text, { clubs, people, weight: 55, chapter: ev.chapter });
      return OK;
    }
    case 'news': {
      const clubs = (mv.clubs ?? []).map(norm);
      say(w, date, mv.headline, mv.text, { lead: mv.where === 'front', clubs, people: mv.people ?? [], weight: mv.where === 'front' ? 95 : 55, chapter: ev.chapter });
      if (mv.where === 'press' || mv.where === 'club') w.news.push({ id: `${date}:master:c${ev.chapter ?? 0}:${ev.id}`, date, kind: mv.where, text: `${mv.headline}. ${mv.text}`, ...(clubs[0] ? { clubId: clubs[0] } : {}) });
      return OK;
    }
    case 'fill': return applyFill(w, m, ev, mv);
    case 'chat': {
      const line: ChatLine = { id: `master:c${ev.chapter ?? 0}:${date}:${ev.id}`, date, season: w.season.id, speaker: { role: 'habit', name: mv.speaker }, text: mv.text, lineId: 'master', thread: 'master', spoils: null };
      w.chat.push(line);
      return OK;
    }
  }
}

/** Is this person one of the owner's own (a habit player, a former one, or a Brabo player)? Managers are only words. */
const isMine = (p: Person): boolean => !!p.habitId || !!p.former || (p.clubId === OWN && p.kind !== 'manager');

/** Words on a page. Reasons never carry the pack's text; only the world's own records are read, nothing but master is written. */
function applyFill(w: World, m: MasterState, ev: PackEvent, mv: Extract<Move, { type: 'fill' }>): Result {
  const put = (): Result => {
    const f: Fill = { field: mv.field, subject: mv.subject, value: mv.value, ...(mv.detail !== undefined ? { detail: mv.detail } : {}), on: ev.on, chapter: ev.chapter ?? m.chapter };
    m.fills = addFill(Array.isArray(m.fills) ? m.fills : [], f);
    return OK;
  };
  const kinds: Record<string, Person['kind'][]> = { quote: ['manager'], number: ['player', 'youth'], assists: ['player', 'youth'], stars: ['player', 'youth'], past: ['player', 'youth', 'manager'] };
  switch (mv.field) {
    case 'award':
    case 'trip': return put();
    case 'line': return norm(mv.subject) === OWN ? fail('may not touch Brabo') : w.clubs.has(mv.subject) ? put() : fail('no such club');
    default: {
      const all = [...w.people.values()].filter((p) => p.name === mv.subject && kinds[mv.field].includes(p.kind));
      if (!all.length) return fail('no such person');
      if (all.some(isMine)) return fail('may not touch Brabo');
      return put();
    }
  }
}

function release(w: World, boss: Person, date: DayKey): void {
  boss.kind = 'free';
  boss.sackedSeason = w.season.id;
  changeClub(boss, null, date);
  w.people.set(boss.id, boss);
}

function nameOf(club: string): string {
  if (club === OWN) return 'Brabo';
  try { return clubById(club).name; } catch { return club; }
}

/** The queued score for this match tonight, consumed; undefined when there is none. */
export function forcedScore(w: World, date: DayKey, comp: Comp, home: string, away: string): [number, number] | undefined {
  const cur = w.save.master;
  if (!cur?.queue?.length) return undefined;
  const i = cur.queue.findIndex((ev) => {
    const mv = ev.move;
    if (mv.type !== 'score' || ev.on !== date || touchesBrabo(mv)) return false;
    if (norm(mv.home) !== home || norm(mv.away) !== away) return false;
    return mv.comp === 'league' ? comp === 'league' : mv.comp === 'friendly' ? comp === 'friendly' : CUPS.has(comp);
  });
  if (i < 0) return undefined;
  const m = fresh(w)!;
  const [ev] = m.queue.splice(i, 1);
  log(m, ev, OK);
  w.save.master = m;
  const s = (ev.move as Extract<Move, { type: 'score' }>).score;
  return [s[0], s[1]];
}

/** The sum of live form moves for a club on a date. */
export function formDelta(w: World, club: string, date: DayKey): number {
  const forms = w.save.master ? { ...emptyMaster(), ...w.save.master }.forms : undefined;
  if (!forms?.length) return 0;
  let sum = 0;
  for (const f of forms) if (f.club === club && date < f.until) sum += f.delta;
  return sum;
}
