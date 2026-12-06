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

type Words = string[];
type Replies = string[];

/** Each opener has its own bank id. The reply ids are shared across variations of that exchange. */
function exchange(
  id: string,
  event: Omit<ChatLineDef, 'id' | 'who' | 'text' | 'reply'>,
  who: ChatLineDef['who'],
  openers: Words,
  replies: Replies,
  opts: { first?: ChatLineDef['who']; second?: ChatLineDef['who']; extraReply?: string[] } = {},
): ChatLineDef[] {
  const reply = replies.map((_, n) => `${id}-reply-${n + 1}`);
  return [
    ...openers.map((text, n) => ({
      ...event, id: `${id}-${n + 1}`, who, text,
      reply: opts.extraReply ? [...opts.extraReply, ...reply] : reply,
    })),
    ...replies.map((text, n): ChatLineDef => ({
      ...event, id: reply[n], who: (n % 2 === 0 ? opts.first : opts.second) ?? 'teammate', text,
    })),
  ];
}

function storyline(
  line: Beat['line'], beat: Beat['beat'], openers: Words, replies: Replies, wayBack?: true,
): ChatLineDef[] {
  return exchange(`${line}-${beat}`, { on: 'beat', line, beat, wayBack }, 'subject', openers, replies);
}

const CALLBACKS = ['match-callback', 'match-callback-2', 'match-callback-3'];

const match = (result: Result, openers: Words, replies: Replies) =>
  exchange(`match-${result.toLowerCase()}`, { on: 'match', fits: (e) => e.kind === 'match' && e.result === result },
    'teammate', openers, replies, { extraReply: CALLBACKS });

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
  'Notes from the staff room. {report}', 'Quick word from the staff. {report}', 'Staff bulletin. {report}',
    'Message from the staff room. {report}',
], [
  'Good to hear it from the source.', 'Right. That is going on the board.',
  'Noted. I will pass it round.', 'Thanks for the update. Back to work.',
], { second: 'captain' });

const mentor = exchange('mentor', { on: 'mentor', fits: (e) => e.kind === 'mentor' && e.done }, 'mentor', [
  '{name} got the hang of it today. We keep that rhythm.',
  'Worked with {name} today. The little things are coming along.',
  '{name} stayed with the drill. That was the work.',
  'Another session with {name}. It is sinking in.',
  '{name} listened and it showed.',
  'Good hour with {name}. Small steps, right direction.',
    '{name} picked up the new bit quickly today.',
], [
  'Saw the difference from this end of the room.', 'Same drill next time then.',
  'That sort of work never shows in the score, but it counts.', 'Always better with a mentor in the room.',
]);

const legendThreads: [string, string, string][] = [
  ['I still remember my first night in this room.', 'A round of applause for {name}. This club will remember.', 'I will make room for the photo by the shirts.'],
  ['Proud to see my name go up beside those names.', '{name} earned every bit of that place on the wall.', 'I am glad I shared a dressing room for this one.'],
  ['I never thought this shirt would mean so much to me.', 'The whole squad is proud of {name} tonight.', 'I hope the new lads hear how it all started.'],
  ['First time I saw the wall, I thought it was for someone else.', 'Hats off to {name}. That wall just got a new name on it.', 'Plenty of nights went into that. Glad I was around for them.'],
  ['A name on the wall is the best thing a night shift can earn.', '{name} has done something that outlasts every season here.', 'Whoever comes next will read that name and know what it took.'],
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
    '{n} days running and the bag never got unpacked.',
    'Day {n} of the run. The kit is still warm from yesterday.',
    '{n} straight. Nobody asked, I just kept turning up.',
    '{n} days and counting. The peg has my name on it.',
  ], [
    'Might as well put a name on that peg.', '{name} has been keeping that peg warm.',
    'A run like that gets noticed round here.', 'Slow and steady. Suits this room.',
  ]),
  ...storyline('streak', 'milestone', [
    '{n} straight now. The kit bag knows the way.',
    'That is {n} without a gap. It felt a long way off at five.',
    'Made it to {n} days. A few of those were a grind.',
    '{n} days. I counted every one of them.',
    'Reached {n} straight. The routine runs itself now.',
    '{n} without a gap. Tired legs, full diary.',
    '{n} days with no gap. Worth every early start.',
  ], [
    'The hard ones count double in this room.', '{name} kept turning up. It adds up.',
    'Long stretch to hold. Well kept.', 'Not many get that far.',
  ]),
  ...storyline('streak', 'ended', [
    'Run is over. I can start another one when I am ready.',
    'A breather tonight. I will be back at my peg soon.',
    'That was a good run. Next one starts with one day.',
    'The run stopped tonight. It was a good one.',
    'Gap tonight. The streak is spent but the work is banked.',
    'Run ended. A short rest and then back to it.',
    'The run is done. Boots go by the door for now.',
  ], [
    'That run still counts.', 'The peg will be there.',
    'Rest is part of the job too.', 'It stopped. The work did not.',
  ]),
  ...storyline('slump', 'open', [
    'Quiet week for me. One steady day is enough to start back.',
    'Lost a bit of rhythm. I can pick it up with a short session.',
    'I have been in and out. I will get back to it one day at a time.',
    'Not much to show this week. One small day will do for a restart.',
    'The week got away from me. A short session gets it going again.',
    'Slipped a little lately. A single easy day is the way back.',
    'Drifted a bit this week. One light day is a fair start back.',
  ], [
    'I will save a peg for the first day back.', 'Small start sounds right. We can build from there.',
    'The door is open whenever {name} is ready.', 'One easy day and the week looks different.',
  ], true),
  ...storyline('slump', 'back', [
    'Found my rhythm again. It came back a bit at a time.',
    'Back in the swing of it this week. Feels familiar again.',
    'The small days got me going. This week felt like mine again.',
    'Back on the peg this week. It took a few small days.',
    'The rhythm is coming back. Not rushing it.',
    'Picked it up again. The small days did the job.',
    'Easing back in. A little each day is enough.',
  ], [
    'Good to see {name} back at that peg.', 'Those little days did their job.',
    'Welcome back to the routine, {name}.', 'Steady return. That is how it is done.',
  ]),
  ...storyline('best', 'open', [
    'New best today. I am keeping that one.',
    'Past my old best at last. Feels good to say it.',
    'Put up a new best. Had to look twice.',
  ], ['Saw that, {name}. Well earned.', 'That one can go on the board.']),
  ...storyline('pushing', 'closing', [
    'Nearly level with fourth. I am keeping my boots close.',
    'That fourth spot is getting closer. I can feel it.',
    'One good stretch and I am in the mix for fourth.',
    'Right behind the four now. Boots are laced.',
    'Fourth is within reach. Putting the work in.',
    'Close enough to touch the four. Not letting up.',
    'Within a whisker of the four. Not easing off.',
  ], [
    'Fourth has started looking over a shoulder.', 'Keep those boots by the door, {name}.',
    'Whoever holds fourth should check behind.', 'Good push, {name}. Keep it going.',
  ]),
  ...storyline('pushing', 'took', [
    'Made the four. I will find room for the boots.',
    'Fourth spot is mine tonight. Took a while to get here.',
    'Name is in the four. Been waiting to see that.',
    'In the four at last. The wait was worth it.',
    'Got the spot. Now to hold it.',
    'Made the four tonight. The boots stay on.',
    'Four is mine for now. Working to keep it.',
  ], [
    'Leave a bit of room on the bench.', 'Earned it, {name}.',
    'Hold it now, {name}.', 'Somebody has to make room. Fair play.',
  ]),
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
    'Nothing set with {name} today. Back at it soon.',
    'No session with {name} this time. The cones are waiting.',
    'Quiet day with {name}. The next one will be better.',
    'Skipped the drill with {name}. We pick it up next time.',
  ], [
    'The cones can stay out.', 'I will leave a ball by the bibs.',
    'Fair enough. Rest days have a use too.', 'The drill will keep.',
  ]),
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
    'Another for {club}. The old room still feels close.',
    'Found the net at {club}. Wanted this room to know.',
    'Goal at {club} tonight. It took me right back.',
    'Scored at {club} again. Good to be on the pitch.',
  ], [
    'The old room heard.', 'Good to see {name} on the scoresheet again.',
    'Always glad when one of ours scores.', 'The old shirt still suits {name}.',
  ]),
  ...match('W', [
    '{score} against {opp}. Took it.', 'Beat {opp} {score}. That is the result.', '{score}. A win over {opp}.',
    'Got past {opp}, {score}. Proper night.', '{score} over {opp}. We take it.',
    'We beat {opp}, {score}. Straight win.', 'Win against {opp}, {score}. Plain and simple.',
    'Done and dusted: {score} against {opp}. A win.',
  ], [
    'Take the win and get some rest.', 'Good. Onto the next one.',
    'Fair result. Rest up.', 'Good win. Not getting carried away.',
  ]),
  ...match('D', [
    '{score} with {opp}. Finished level.', 'Drew {score} with {opp}.', '{score} against {opp}. A draw.',
    'Level at {score} with {opp}. Neither side blinked.', 'Shared it with {opp}, {score}.',
    'No winner against {opp}. {score}.', '{score} with {opp}. We take the draw.',
    'Finished {score} against {opp}. Honours even.',
  ], [
    'Fair enough. We go again.', 'Level at the whistle. That is where it stays.',
    'Not the worst. We move on.', 'A draw is a draw. The next one is what counts.',
  ]),
  ...match('L', [
    '{score} against {opp}. We lost.', 'Lost {score} to {opp}.', '{score}. {opp} took it.',
    'Beaten by {opp}, {score}. No excuses.', '{opp} won it {score}. We were second best.',
    'Lost to {opp}, {score}. That hurt.', 'Went down {score} against {opp}. Own it.',
    'Not our night. {opp} took it, {score}.',
  ], [
    'That one is done. Back to work next time.', 'We will look at it together.',
    'Shake it off and go again.', 'Own it and move on.',
  ]),
  ...['{callback}', 'For the record. {callback}', 'Remember that one. {callback}'].map((text, n): ChatLineDef => ({
    id: CALLBACKS[n], on: 'match', who: 'teammate', text,
    fits: (e) => e.kind === 'match' && Boolean(e.callback),
  })),
  ...exchange('old-self', { on: 'old-self' }, 'captain', [
    '{month}’s lot are a proper side.',
    'That {month} side is on the board. I remember those shirts.',
    '{month} got a team of its own. Good to see that lot together again.',
  ], ['Feels like yesterday from this end of the bench.', 'Save that shirt. It has earned a peg.']),
  ...exchange('era', { on: 'era' }, 'teammate', [
    'They are calling that stretch {era}. I remember the noise in here.',
    '{era} gets a page of its own. Those were good days to be in this room.',
    '{era}. There is a whole rack of shirts behind that name.',
  ], ['Some of those shirts still fit.', 'Glad the old days have a place in the book.']),
];
