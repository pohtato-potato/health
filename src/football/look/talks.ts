import { CLUBS, clubById } from '../data/load';
import { WORLD_CLUBS } from '../data/world';
import { fillFor } from '../master/fills';
import type { FbSave } from '../store/tables';

/** Loan talks (board 12): the club across the table, and the words said before the replies. */

const known = (id: string): boolean => { try { clubById(id); return true; } catch { return false; } };

/**
 * The club on the other side of a talk. Its id sits in the talk's own id (`ars:doku`, or `sign:...` for a signing);
 * failing that, the name it is called by. Nothing found: undefined, and the page simply shows no crest.
 */
export function clubOfTalk(talk: string, who?: string): string | undefined {
  for (const part of talk.split(':')) if (part && part !== 'sign' && known(part)) return part;
  const name = who?.trim();
  if (!name) return undefined;
  return [...WORLD_CLUBS, ...CLUBS].find((c) => c.name === name)?.id;
}

export type MoodBand = 'low' | 'mid' | 'high';
/** Walked out and Cold are low, Wary is mid, Warming and Keen are high. */
export const moodBand = (mood: number): MoodBand => (mood <= 1 ? 'low' : mood === 2 ? 'mid' : 'high');

/** The director's words. None names a figure or promises anything: the terms speak for themselves. */
export const TALK_LINES: Record<'open' | 'hit' | 'miss', Record<MoodBand, string[]>> = {
  open: {
    low: ['We are in no hurry to talk about this.', 'You will have to give us a reason to listen.'],
    mid: ['We will hear you out. That is all I will say for now.', 'Tell us what you have in mind.'],
    high: ['We have heard good things about you.', 'We would like to find a way to make this work.'],
  },
  hit: {
    low: ['That is better. Do not push your luck.', 'Fine. Do not expect it to be easy from here.'],
    mid: ['That is fair. I can live with that.', 'Good. That is a sensible thing to ask.'],
    high: ['You make it easy for us. Go on.', 'Happily. We are close now.'],
  },
  miss: {
    low: ['No. And I would think carefully before asking again.', 'That is not going to happen.'],
    mid: ['I cannot say yes to that. Try something else.', 'Not like that. Find another way.'],
    high: ['Not that, but we are still talking.', 'A pity, but I will not close the door.'],
  },
};

function pick(lines: string[], seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (Math.imul(h, 31) + seed.charCodeAt(i)) >>> 0;
  return lines[h % lines.length];
}

/**
 * What the director says before the replies. Round one: the storymaster's line for that club, if it has given one.
 * Otherwise a line from the bank, by the last reply (accepted or turned down) and the mood. The same talk and round
 * always draw the same line.
 */
export function talkLine(o: { save: Pick<FbSave, 'master' | 'lastPlayed'> | undefined; club: string | undefined; talk: string; round: number; mood: number; lastHit?: boolean }): string {
  if (o.round === 1 && o.save && o.club) {
    const said = fillFor(o.save, 'line', o.club)?.value.trim();
    if (said) return said;
  }
  const kind = o.lastHit === undefined ? 'open' : o.lastHit ? 'hit' : 'miss';
  return pick(TALK_LINES[kind][moodBand(o.mood)], `${o.talk}:${o.round}`);
}
