import { addDays, type DayKey } from '../../domain/dates';
import { CHAT_BANK, type ChatLineDef } from '../data/chat';
import { hashSeed, pick, rng } from '../rng';
import type { Comp, Result } from '../types';
import type { Beat, ChatLine, Speaker } from './types';

export type ChatEvent = { weight: number; spoils: string | null } & (
  | { kind: 'beat'; beat: Beat; name: string; signing?: boolean }
  | { kind: 'mentor'; mentor: string; name: string; done: boolean }
  | { kind: 'staff'; id: string; name: string; role: string; text: string }
  | { kind: 'captain'; new: string; old?: string | null; oldId?: string }
  | { kind: 'near-legend'; name: string; what: string }
  | { kind: 'legend'; id: string; name: string; real: boolean }
  | { kind: 'former-goal'; name: string; club: string }
  | { kind: 'match'; matchId: string; opp: string; score: readonly [number, number]; result: Result; comp: Comp; callback?: string }
  | { kind: 'old-self'; month: string }
  | { kind: 'era'; name: string }
);

interface ChatOptions {
  date: DayKey;
  season: number;
  seed: number;
  used: { id: string; date: DayKey }[];
  cast: { teammates: Speaker[]; staff: Speaker[]; captain?: Speaker };
}

function eventName(event: ChatEvent): string {
  switch (event.kind) {
    case 'captain': return event.new;
    case 'match': return event.opp;
    case 'old-self': return event.month;
    default: return event.name;
  }
}

function factsOf(event: ChatEvent): Record<string, string | undefined> {
  const name = eventName(event);
  switch (event.kind) {
    case 'beat': return { name, n: event.beat.n?.toString() };
    case 'mentor': return { name, by: event.mentor };
    case 'staff': return { name, staff: event.name, report: event.text };
    case 'captain': return { name, by: event.old ?? undefined };
    case 'former-goal': return { name, club: event.club };
    // Spoken scores put the winner first ("lost 2–1"), as football talk does.
    case 'match': return { name, opp: event.opp, score: (event.result === 'L' ? [...event.score].reverse() : event.score).join('–'), callback: event.callback };
    case 'old-self': return { name, month: event.month };
    case 'era': return { name, era: event.name };
    default: return { name };
  }
}

function sameSpeaker(a: Speaker, b: Speaker): boolean {
  return a.ref != null && b.ref != null ? a.ref === b.ref : a.name === b.name;
}

function speakersFor(def: ChatLineDef, event: ChatEvent, cast: ChatOptions['cast']): Speaker[] {
  switch (def.who) {
    case 'subject':
      if (event.kind === 'legend') return [{ role: event.real ? 'real' : 'habit', name: event.name, ref: event.id }];
      return event.kind === 'beat' ? [{ role: event.signing ? 'signing' : 'habit', name: event.name, ref: event.beat.habitId }] : [];
    case 'teammate': return cast.teammates.filter((p) => {
      if (event.kind === 'legend') return !sameSpeaker(p, { role: 'habit', name: event.name, ref: event.id });
      if (event.kind === 'beat' && p.ref === event.beat.habitId) return false;
      return event.kind === 'match' || event.kind === 'old-self' || event.kind === 'era' || p.name !== eventName(event);
    });
    case 'captain':
      if (event.kind === 'captain' && cast.captain?.name !== event.new) return [{ role: 'captain', name: event.new }];
      if (event.kind === 'legend' && (!cast.captain || cast.captain.ref === event.id)) {
        return cast.teammates.filter((p) => p.ref !== event.id).map((p) => ({ ...p, role: 'captain' }));
      }
      if (event.kind === 'old-self' && !cast.captain) return cast.teammates;
      return cast.captain ? [cast.captain] : [];
    case 'old-captain': return event.kind === 'captain' && event.old
      ? [{ role: 'captain', name: event.old, ref: event.oldId }] : [];
    case 'staff':
      if (event.kind === 'staff') {
        return [cast.staff.find((p) => p.ref === event.id) ?? { role: 'staff', name: event.name, ref: event.id }];
      }
      return cast.staff;
    case 'mentor': return event.kind === 'mentor' ? [{ role: 'mentor', name: event.mentor }] : [];
    case 'former': return event.kind === 'former-goal' ? [{ role: 'former', name: event.name, club: event.club }] : [];
  }
}

const bank = new Map(CHAT_BANK.map((def) => [def.id, def]));
const replyIds = new Set(CHAT_BANK.flatMap((def) => def.reply ?? []));
const openers = CHAT_BANK.filter((def) => !replyIds.has(def.id));
const addressesOwnerOrAsks = /\b(?:you|your|you['’]re)\b|\?/i;

/** Frequent kinds may repeat after a week; rare ones keep the long thirty-day rule. */
const FREQUENT_LINES = new Set<string>(['streak', 'slump', 'pushing']);
const FREQUENT_EVENTS = new Set<string>(['match', 'staff', 'mentor', 'former-goal']);
const windowOf = (def: ChatLineDef): number =>
  (def.on === 'beat' ? FREQUENT_LINES.has(def.line ?? '') : FREQUENT_EVENTS.has(def.on)) ? 7 : 31;

export function chatDay(events: ChatEvent[], o: ChatOptions): ChatLine[] {
  // A line is out while its last use is newer than the window (a rare line: 30 days back; a frequent one: 6).
  const last = new Map<string, DayKey>();
  for (const line of o.used) {
    if (line.date <= o.date && (last.get(line.id) ?? '') < line.date) last.set(line.id, line.date);
  }
  const today = new Set<string>();
  const resting = (def: ChatLineDef): boolean => {
    const seen = last.get(def.id);
    return seen !== undefined && seen > addDays(o.date, -windowOf(def));
  };
  const sorted = [...events].sort((a, b) =>
    b.weight - a.weight || a.kind.localeCompare(b.kind) || eventName(a).localeCompare(eventName(b)),
  );
  const random = rng(hashSeed(String(o.seed), o.date, 'chat'));
  const lines: ChatLine[] = [];
  let threads = 0;

  for (const event of sorted) {
    if (threads >= 2) break;
    const facts = factsOf(event);
    const thread = `${o.date}:t${threads}`;
    const spoken: Speaker[] = [];

    // A legend's send-off may repeat a reply line rather than lose its thread.
    const speak = (defs: ChatLineDef[], repeat = false): ChatLineDef | undefined => {
      const available = defs.flatMap((def) => {
        if (today.has(def.id) || (!repeat && resting(def)) || def.on !== event.kind || def.fits?.(event) === false) return [];
        if (event.kind === 'beat' &&
            ((def.line && def.line !== event.beat.line) || (def.beat && def.beat !== event.beat.beat))) return [];
        const text = def.text.replace(/\{(\w+)\}/g, (placeholder, key: string) => facts[key] ?? placeholder);
        if (/\{\w+\}/.test(text) || addressesOwnerOrAsks.test(text)) return [];
        const speakers = speakersFor(def, event, o.cast).filter((p) => !spoken.some((s) => sameSpeaker(s, p)));
        return speakers.length ? [{ def, text, speakers }] : [];
      });
      if (!available.length) return undefined;
      const { def, text, speakers } = pick(random, available);
      const speaker = pick(random, speakers);
      today.add(def.id);
      spoken.push(speaker);
      lines.push({
        id: `${o.date}:chat:${lines.length}`, date: o.date, season: o.season, speaker, text,
        lineId: def.id, spoils: event.spoils, thread,
      });
      return def;
    };

    // An event with nothing left to open with gives its slot to the next one.
    const opener = speak(openers);
    if (!opener) continue;
    threads++;
    if (opener.reply) {
      const replies = opener.reply.map((id) => bank.get(id)!);
      if (event.kind === 'legend') {
        for (const reply of replies) speak([reply], true);
      } else {
        const callbacks = replies.filter((def) => def.id.startsWith('match-callback'));
        if (speak(callbacks) || speak(replies)) speak(replies);
      }
    }
  }
  return lines;
}
