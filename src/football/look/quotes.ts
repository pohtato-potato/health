import { hashSeed } from '../rng';

/**
 * Made-up managers' lines for the Football pages (the owner asked for them). Dry, human football talk about Brabo or a
 * match; nothing about people's lives, bodies, money or beliefs. A page picks one with `quoteFor`: the same line for a
 * manager all day, and never two the same on one page.
 */
export type QuoteSituation = 'won' | 'drawn' | 'lost' | 'soon' | 'never' | 'general';
export const QUOTE_SITUATIONS: readonly QuoteSituation[] = ['won', 'drawn', 'lost', 'soon', 'never', 'general'];

export const QUOTE_BANK: Record<QuoteSituation, readonly string[]> = {
  // His side won the last meeting.
  won: [
    'We beat Brabo last time. Nobody has asked me to enjoy it.',
    'Last time against Brabo we got it right. Getting it right twice is the hard part.',
    'Brabo gave us a game and we took the three points. I will take that every time.',
    'A win against Brabo, and I could still list ten things we did badly.',
    'We won it last time, so I expect Brabo to arrive with a plan.',
  ],
  // Level at the last meeting.
  drawn: [
    'A draw with Brabo last time. Fair, if you ask me, and nobody did.',
    'We shared the points with Brabo. Both dressing rooms thought they deserved more.',
    'One point from Brabo. I will take it, but I would rather have had three.',
    'It finished level with Brabo. These matches tend to settle themselves late.',
    'A draw with Brabo is not a bad result and it is not a good one.',
  ],
  // His side lost the last meeting.
  lost: [
    'Brabo beat us last time. I have watched it back, and I would rather not say how often.',
    'We lost to Brabo, and the fault was ours, not theirs. We know what to fix.',
    'Brabo got the better of us last time. We do not plan to let that stand.',
    'Brabo were sharper than us on the day. I told the players so, calmly.',
    'Last time Brabo took the points. This time we would like them back.',
  ],
  // The next match is against Brabo.
  soon: [
    'Brabo are next, and they will want it as much as we do. So the preparation is simple.',
    'We play Brabo soon. I have a team in mind and I am keeping it to myself.',
    'There is a Brabo match coming up. We have trained for it like any other, which is the point.',
    'Brabo next. No grand speeches: we do the basics well and see what happens.',
    'The Brabo game is close now. Everyone who should be available is, and that is all I will say.',
  ],
  // Never met.
  never: [
    'We have never met Brabo, so I am relying on what I have seen on video.',
    'Brabo? I know the name, not the team. I would like to change that.',
    'No history between us and Brabo yet. A first meeting is a clean sheet for everyone.',
    'I have not faced Brabo. I am told they are well organised, which is the usual warning.',
    'We have not played Brabo before, so I will keep my opinions until after the match.',
  ],
  // Anything else: no club, or only matches the owner has not watched.
  general: [
    'I take every match the same way: pick the team, set the plan, and wait for it to go wrong.',
    'Brabo have been busy, and the league table does not lie for long.',
    'A manager\'s week is short. Monday you review, Friday you pick, Saturday you find out.',
    'Teams like Brabo make you earn it, and I respect that.',
    'Football is a simple game that people keep making complicated. I try to keep it simple.',
    'We train, we pick, we play, and we talk about the match afterwards. The rest is for the people with notebooks.',
    'You are never as good as the last win or as bad as the last loss. I say that to the players every week.',
    'I say the same before every match: we respect everybody and we fear nobody.',
    'The league is long, and a match like the one against Brabo is only a part of it.',
  ],
};

/**
 * One line for a manager on a day. The same manager, situation and day always give the same line; lines in `taken`
 * (already on the page) are skipped, the situation's own first, then the general ones. With everything taken the first
 * pick is returned, so a page always has a line.
 */
export function quoteFor(manager: string, situation: QuoteSituation, seed: string, taken: readonly string[] = []): string {
  const own = QUOTE_BANK[situation];
  const first = own[hashSeed(manager, situation, seed) % own.length];
  if (!taken.includes(first)) return first;
  const offset = hashSeed(manager, situation, seed);
  for (const pool of situation === 'general' ? [own] : [own, QUOTE_BANK.general]) {
    for (let i = 0; i < pool.length; i++) {
      const line = pool[(offset + i) % pool.length];
      if (!taken.includes(line)) return line;
    }
  }
  return first;
}

/**
 * Which situation fits: `meetings` are Brabo's watched results against his club, from Brabo's side (a Brabo loss is
 * a win for him); `soon` says the next match is against him. `undefined` (no club, or only meetings the owner has not
 * watched) is general: never "never met". Unwatched matches must not be passed in.
 */
export function situationOf(meetings: { date: string; result: 'W' | 'D' | 'L' }[] | undefined, soon: boolean): QuoteSituation {
  if (soon) return 'soon';
  if (!meetings) return 'general';
  const last = [...meetings].sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!last) return 'never';
  return last.result === 'L' ? 'won' : last.result === 'D' ? 'drawn' : 'lost';
}
