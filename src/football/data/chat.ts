import type { ChatEvent } from '../story4/chat';
import type { Beat } from '../story4/types';
import type { Result } from '../types';

export interface ChatLineDef {
  id: string;
  on: ChatEvent['kind'];
  line?: Beat['line'];
  beat?: Beat['beat'];
  who: 'subject' | 'teammate' | 'captain' | 'old-captain' | 'staff' | 'mentor' | 'former';
  fits?: (event: ChatEvent) => boolean;
  text: string;
  reply?: string[];
  wayBack?: true;
}

type Words = [string, string, string];
type Replies = [string, string];

/** Each opener has its own bank id. The reply ids are shared across variations of that exchange. */
function exchange(
  id: string,
  event: Omit<ChatLineDef, 'id' | 'who' | 'text' | 'reply'>,
  who: ChatLineDef['who'],
  openers: Words,
  replies: Replies,
  opts: { first?: ChatLineDef['who']; second?: ChatLineDef['who']; extraReply?: string } = {},
): ChatLineDef[] {
  const reply = [`${id}-reply-1`, `${id}-reply-2`];
  return [
    ...openers.map((text, n) => ({
      ...event, id: `${id}-${n + 1}`, who, text,
      reply: opts.extraReply ? [opts.extraReply, ...reply] : reply,
    })),
    { ...event, id: reply[0], who: opts.first ?? 'teammate', text: replies[0] },
    { ...event, id: reply[1], who: opts.second ?? 'teammate', text: replies[1] },
  ];
}

function storyline(
  line: Beat['line'], beat: Beat['beat'], openers: Words, replies: Replies, wayBack?: true,
): ChatLineDef[] {
  return exchange(`${line}-${beat}`, { on: 'beat', line, beat, wayBack }, 'subject', openers, replies);
}

const match = (result: Result, openers: Words, replies: Replies) =>
  exchange(`match-${result.toLowerCase()}`, { on: 'match', fits: (e) => e.kind === 'match' && e.result === result },
    'teammate', openers, replies, { extraReply: 'match-callback' });

const captain = exchange('captain', { on: 'captain', fits: (e) => e.kind === 'captain' && !e.old }, 'captain', [
  'Right. Armband is on. Same peg as before.',
  'First night with the band. I will do the talking in the tunnel.',
  'Got the armband. Keeping the huddle short.',
], ['About time someone kept it short.', '{name} gets the first word, then we get on with it.']);

const handover = exchange('captain-handover', { on: 'captain', fits: (e) => e.kind === 'captain' && Boolean(e.old) }, 'old-captain', [
  'I left the armband on the bench for {name}. Good shift, everyone.',
  'My turn is done. {name} leads the walk out from here.',
  'The armband goes to {name}. That is a season well earned.',
], ['I will carry it into the next one.', 'Same work tomorrow. I will lead the huddle.'], { first: 'captain', second: 'captain' });

const staff = exchange('staff', { on: 'staff' }, 'staff', [
  '{report}', 'Fresh from the staff room. {report}', 'Just back in. {report}',
], ['Good to hear it from the source.', 'Right. That is going on the board.'], { second: 'captain' });

const mentor = exchange('mentor', { on: 'mentor', fits: (e) => e.kind === 'mentor' && e.done }, 'mentor', [
  '{name} got the hang of it today. We keep that rhythm.',
  'Worked with {name} today. The little things are coming along.',
  '{name} stayed with the drill. That was the work.',
], ['Saw the difference from this end of the room.', 'Same drill next time then.']);

const legendThreads: [string, string, string][] = [
  ['I still remember my first night in this room.', 'A round of applause for {name}. This club will remember.', 'I will make room for the photo by the shirts.'],
  ['Proud to see my name go up beside those names.', '{name} earned every bit of that place on the wall.', 'I am glad I shared a dressing room for this one.'],
  ['I never thought this shirt would mean so much to me.', 'The whole squad is proud of {name} tonight.', 'I hope the new lads hear how it all started.'],
];

const legends: ChatLineDef[] = legendThreads.flatMap(([opener, captain, teammate], i) => {
  const id = `legend-${i + 1}`;
  return [
    { id, on: 'legend', who: 'subject', text: opener, reply: [`${id}-captain`, `${id}-teammate`] },
    { id: `${id}-captain`, on: 'legend', who: 'captain', text: captain },
    { id: `${id}-teammate`, on: 'legend', who: 'teammate', text: teammate },
  ];
});

export const CHAT_BANK: ChatLineDef[] = [
  ...storyline('streak', 'open', [
    '{n} days on the bounce. The boots are barely dry.',
    'That makes {n} straight. Starting to feel like a routine.',
    '{n} in a row. Left my kit on the same peg every time.',
  ], ['Might as well put a name on that peg.', '{name} has been keeping that peg warm.']),
  ...storyline('streak', 'milestone', [
    '{n} straight now. The kit bag knows the way.',
    'That is {n} without a gap. It felt a long way off at five.',
    'Made it to {n} days. A few of those were a grind.',
  ], ['The hard ones count double in this room.', '{name} kept turning up. It adds up.']),
  ...storyline('streak', 'ended', [
    'Run is over. I can start another one when I am ready.',
    'A breather tonight. I will be back at my peg soon.',
    'That was a good run. Next one starts with one day.',
  ], ['That run still counts.', 'The peg will be there.']),
  ...storyline('slump', 'open', [
    'Quiet week for me. One steady day is enough to start back.',
    'Lost a bit of rhythm. I can pick it up with a short session.',
    'I have been in and out. I will get back to it one day at a time.',
  ], ['I will save a peg for the first day back.', 'Small start sounds right. We can build from there.'], true),
  ...storyline('slump', 'back', [
    'Found my rhythm again. It came back a bit at a time.',
    'Back in the swing of it this week. Feels familiar again.',
    'The small days got me going. This week felt like mine again.',
  ], ['Good to see {name} back at that peg.', 'Those little days did their job.']),
  ...storyline('best', 'open', [
    'New best today. I am keeping that one.',
    'Past my old best at last. Feels good to say it.',
    'Put up a new best. Had to look twice.',
  ], ['Saw that, {name}. Well earned.', 'That one can go on the board.']),
  ...storyline('pushing', 'closing', [
    'Nearly level with fourth. I am keeping my boots close.',
    'That fourth spot is getting closer. I can feel it.',
    'One good stretch and I am in the mix for fourth.',
  ], ['Fourth has started looking over a shoulder.', 'Keep those boots by the door, {name}.']),
  ...storyline('pushing', 'took', [
    'Made the four. I will find room for the boots.',
    'Fourth spot is mine tonight. Took a while to get here.',
    'Name is in the four. Been waiting to see that.',
  ], ['Leave a bit of room on the bench.', 'Earned it, {name}.']),
  ...storyline('arrival', 'open', [
    'First day in. Still working out which peg is free.',
    'Signed this morning. Good to get the boots on.',
    'New shirt feels right. Learning the names next.',
  ], ['Spare peg by the door. Welcome in, {name}.', 'First tea is on the house.']),
  ...storyline('arrival', 'settled', [
    'Two weeks in. I know where the tea is now.',
    'First fortnight done. Starting to feel like my room too.',
    'Two weeks already. Even found my own peg.',
  ], ['Sounds like {name} is staying then.', 'That peg was waiting.']),
  ...mentor,
  ...exchange('mentor-quiet', { on: 'mentor', fits: (e) => e.kind === 'mentor' && !e.done }, 'mentor', [
    '{name} and I can pick up the drill next time.',
    'I will keep the drill set up for {name}.',
    'Plenty of time for another go with {name}.',
  ], ['The cones can stay out.', 'I will leave a ball by the bibs.']),
  ...staff,
  ...captain,
  ...handover,
  ...exchange('near-legend', { on: 'near-legend' }, 'teammate', [
    '{name} is getting close to a legend mark. Been a long shift.',
    'That legend mark is in sight for {name} now.',
    '{name} is nearly there. The old hands are keeping count.',
  ], ['Still a bit to do. We will be here for it.', 'The room will know when it happens.']),
  ...legends,
  ...exchange('former-goal', { on: 'former-goal' }, 'former', [
    'Scored for {club} tonight. Felt like old times.',
    'Got one for {club}. Still hear this room when it goes in.',
    'On the scoresheet at {club}. Thought the old room might like that.',
  ], ['The old room heard.', 'Good to see {name} on the scoresheet again.']),
  ...match('W', ['{score} against {opp}. Took it.', 'Beat {opp} {score}. That is the result.', '{score}. A win over {opp}.'],
    ['Take the win and get some rest.', 'Good. Onto the next one.']),
  ...match('D', ['{score} with {opp}. Finished level.', 'Drew {score} with {opp}.', '{score} against {opp}. A draw.'],
    ['Fair enough. We go again.', 'Level at the whistle. That is where it stays.']),
  ...match('L', ['{score} against {opp}. We lost.', 'Lost {score} to {opp}.', '{score}. {opp} took it.'],
    ['That one is done. Back to work next time.', 'We will look at it together.']),
  {
    id: 'match-callback', on: 'match', who: 'teammate', text: '{callback}',
    fits: (e) => e.kind === 'match' && Boolean(e.callback),
  },
  ...exchange('old-self', { on: 'old-self' }, 'teammate', [
    '{month} has an Old Self now. Feels like opening an old kit bag.',
    'That {month} side is on the board. I remember those shirts.',
    '{month} got a team of its own. Good to see that lot together again.',
  ], ['Feels like yesterday from this end of the bench.', 'Save that shirt. It has earned a peg.']),
  ...exchange('era', { on: 'era' }, 'teammate', [
    'They are calling that stretch {era}. I remember the noise in here.',
    '{era} gets a page of its own. Those were good days to be in this room.',
    '{era}. There is a whole rack of shirts behind that name.',
  ], ['Some of those shirts still fit.', 'Glad the old days have a place in the book.']),
];
