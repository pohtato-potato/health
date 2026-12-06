import type { StoryFacts, StoryKind } from '../world/types';

export interface WorldPressLine {
  id: string;
  kind: StoryKind;
  text: string;
  needs: string[];
  fits?: (facts: StoryFacts, currentManagerId?: string) => boolean;
  tone: 'straight' | 'light';
}

function lines(
  kind: StoryKind,
  group: string,
  texts: string[],
  fits?: WorldPressLine['fits'],
  tone: WorldPressLine['tone'] = 'straight',
): WorldPressLine[] {
  return texts.map((text, index) => ({
    id: `world:${kind}:${group}:${index + 1}`,
    kind, text, fits, tone,
    needs: [...new Set(Array.from(text.matchAll(/\{(\w+)\}/g), (m) => m[1]))],
  }));
}

export const WORLD_PRESS: WorldPressLine[] = [
  ...lines('result', 'home-close', [
    '{home} edged {away}, {score}.',
    '{home} beat {away} by a single goal, {score}.',
    '{home} took a narrow {score} win over {away}.',
    '{home} finished a goal ahead of {away}, {score}.',
  ], (f) => f.kind === 'result' && f.score[0] - f.score[1] === 1),
  ...lines('result', 'home-clear', [
    '{home} beat {away} {score} at home.',
    '{home} took a clear home win over {away}, {score}.',
    '{home} won by {margin} goals against {away}, {score}.',
    '{home} finished {margin} clear of {away}, {score}.',
  ], (f) => f.kind === 'result' && f.score[0] - f.score[1] >= 2),
  ...lines('result', 'away-close', [
    '{away} edged {home} away from home, {score}.',
    '{away} took a one-goal win at {home}, {score}.',
    '{away} came away from {home} with a {score} win.',
    '{away} finished a goal ahead at {home}, {score}.',
  ], (f) => f.kind === 'result' && f.score[1] - f.score[0] === 1),
  ...lines('result', 'away-clear', [
    '{away} won away at {home}, {score}.',
    '{away} beat {home} by {margin} goals on the road, {score}.',
    '{away} took a clear away win at {home}, {score}.',
    '{away} finished {margin} clear at {home}, {score}.',
  ], (f) => f.kind === 'result' && f.score[1] - f.score[0] >= 2),
  ...lines('result', 'draw', [
    '{home} and {away} drew {score}.',
    '{home} and {away} drew, {score} at the whistle.',
    '{home} and {away} finished level at {score}.',
    '{home} and {away} could not be separated in a {score} draw.',
    'It ended level between {home} and {away}, {score}.',
  ], (f) => f.kind === 'result' && f.score[0] === f.score[1]),
  ...lines('result', 'upset-home', [
    '{home} upset {away} at home, {score}.',
    '{home} surprised {away} with a {score} home win.',
  ], (f) => f.kind === 'result' && f.upset && f.score[0] > f.score[1]),
  ...lines('result', 'upset-away', [
    '{away} upset {home} away from home, {score}.',
    '{away} sprang a surprise at {home}, winning {score}.',
  ], (f) => f.kind === 'result' && f.upset && f.score[1] > f.score[0]),

  ...lines('goals', 'hat-trick', [
    '{personId} scored a hat-trick for {clubId}.',
    '{clubId} had three goals from {personId}.',
    'A hat-trick for {personId} in {clubId} colours.',
  ], (f) => f.kind === 'goals' && f.count === 3),
  ...lines('goals', 'multiple', [
    '{personId} scored {count} for {clubId}.',
    '{clubId} had {count} goals from {personId}.',
    '{personId} was on the scoresheet {count} times for {clubId}.',
  ], (f) => f.kind === 'goals' && f.count >= 2),
  ...lines('goals', 'one', [
    '{personId} scored for {clubId}.',
    '{personId} was on the scoresheet for {clubId}.',
  ], (f) => f.kind === 'goals' && f.count === 1),
  ...lines('goals', 'milestone', [
    '{personId} reached {milestone} goals while playing for {clubId}.',
  ]),

  ...lines('transfer', 'move', [
    '{personId} moved from {from} to {to}.',
    '{to} signed {personId} from {from}.',
    '{from} saw {personId} leave for {to}.',
    '{personId} left {from} and joined {to}.',
    '{personId} swapped {from} for {to}.',
  ]),
  ...lines('transfer', 'big', [
    'A big move for {personId}, from {from} to {to}.',
    '{to} made a big signing in {personId}.',
  ], (f) => f.kind === 'transfer' && f.size === 'big'),
  ...lines('transfer', 'light', [
    'Time to change shirts. {personId} has joined {to} from {from}.',
    'New peg in the dressing room for {personId}, now at {to}.',
  ], undefined, 'light'),
  ...lines('deadline', 'move', [
    'Deadline day brought {personId} from {from} to {to}.',
    '{to} signed {personId} from {from} on deadline day.',
    '{personId} left {from} for {to} on deadline day.',
    'A deadline-day move to {to} for {personId}.',
    '{to} added {personId} on deadline day.',
  ]),
  ...lines('deadline', 'light', [
    'One more name on the deadline-day paperwork. {personId} joined {to}.',
    'Deadline-day address change for {personId}, from {from} to {to}.',
  ], undefined, 'light'),

  ...lines('sacking', 'change', [
    '{clubId} sacked {managerId}.',
    '{managerId} was dismissed by {clubId}.',
    '{clubId} dismissed manager {managerId}.',
    '{managerId} was sacked as {clubId} manager.',
    '{clubId} removed {managerId} as manager.',
    '{clubId} ended {managerId}’s spell in charge.',
    '{managerId} lost the manager’s job at {clubId}.',
  ]),
  ...lines('hiring', 'current', [
    '{currentManagerId} is in charge at {clubId} after the club’s appointment.',
    '{clubId} have {currentManagerId} in the manager’s seat.',
  ], (f, current) => f.kind === 'hiring' && f.managerId === current),
  ...lines('hiring', 'appointment', [
    '{clubId} appointed {managerId} as manager.',
    '{managerId} took the manager’s job at {clubId}.',
    '{clubId} named {managerId} to take charge.',
    '{managerId} was appointed to lead {clubId}.',
    '{clubId} chose {managerId} as manager.',
  ]),
  ...lines('retirement', 'career', [
    '{personId} retired at {age} after {apps} appearances.',
    '{personId} ended a playing career of {apps} appearances and {goals} goals.',
    'After {apps} appearances, {personId} retired from playing.',
    '{personId} retired at {age}, with {goals} career goals.',
    'At {age}, {personId} called time on a playing career.',
    '{personId} finished a playing career with {goals} goals in {apps} appearances.',
    '{personId} left the game as a player at {age}.',
  ]),
  ...lines('debut', 'first', [
    '{personId} made a {clubId} debut at {age}.',
    '{clubId} gave {age}-year-old {personId} a debut.',
    '{personId} played a first match for {clubId} at {age}.',
    'A first {clubId} appearance for {personId}, aged {age}.',
    'At {age}, {personId} made a first appearance for {clubId}.',
    '{personId} made a first senior appearance for {clubId}.',
  ]),

  ...lines('loan-in', 'arrival', [
    '{personId} joined Brabo on loan from {from}.',
    '{from} lent {personId} to Brabo for {days} days.',
    'A {days}-day Brabo loan for {personId} from {from}.',
    'Brabo brought in {personId} on loan from {from}.',
    '{personId} came to Brabo on a {days}-day loan.',
    '{personId} joined Brabo on loan to mentor {menteeHabit}.',
  ]),
  ...lines('breakthrough', 'form', [
    '{habitId} gained a point of form with {mentorId}’s help.',
    'A point of form for {habitId} after work with {mentorId}.',
    'Work with {mentorId} gave {habitId} a point of form.',
    '{mentorId} helped {habitId} gain a point of form.',
  ], (f) => f.kind === 'breakthrough' && f.gain === '+1'),
  ...lines('breakthrough', 'trait', [
    '{habitId} learned a trait with help from {mentorId}.',
    '{mentorId} helped {habitId} pick up a trait.',
    'A new trait for {habitId} after working with {mentorId}.',
  ], (f) => f.kind === 'breakthrough' && f.gain === 'trait'),
  ...lines('loan-out', 'return', [
    '{habitId} returned from {clubId} after {apps} loan appearances.',
    '{habitId} completed a loan at {clubId} with {goals} goals in {apps} appearances.',
    'The {clubId} loan ended for {habitId} after {apps} appearances.',
    '{habitId} finished a spell on loan at {clubId}.',
    'Back from {clubId}, {habitId} brought {brought}.',
    '{habitId} made {apps} appearances and scored {goals} times on loan at {clubId}.',
    'The loan at {clubId} is over for {habitId}.',
  ]),
  ...lines('signed', 'arrival', [
    'Brabo signed {personId}.',
    '{personId} joined Brabo on a permanent deal.',
    'A permanent move to Brabo for {personId}.',
    '{personId} became a Brabo player.',
    '{personId} signed for Brabo and was tied to {habitId}.',
    'Brabo added {personId} for {fee}.',
  ]),
  ...lines('re-tied', 'with-habit', [
    'Brabo tied {personId} to {habitId}.',
    '{personId} was linked to {habitId} at Brabo.',
    '{habitId} became {personId}’s link at Brabo.',
    'Brabo moved {personId}’s link from {from} to {habitId}.',
  ]),
  ...lines('re-tied', 'without-habit', [
    'Brabo removed {personId}’s habit link.',
    '{personId}’s habit link at Brabo was cleared.',
  ], (f) => f.kind === 're-tied' && !f.habitId),
  ...lines('facing', 'fixture', [
    'Brabo could face {personId} of {clubId} on {matchDate}.',
    '{personId} could line up for {clubId} against Brabo on {matchDate}.',
    'A possible meeting with {personId} when Brabo face {clubId} on {matchDate}.',
    '{clubId}’s {personId} could meet Brabo on {matchDate}.',
    'Brabo’s {matchDate} fixture with {clubId} could feature {personId}.',
    '{personId} has a possible reunion with Brabo on {matchDate}, this time with {clubId}.',
  ]),
  ...lines('mentor', 'done', [
    '{habitId} completed day {day} of work with {mentorId}.',
    '{mentorId} mentored {habitId} on day {day}.',
    'Day {day} of mentoring was completed by {habitId} with {mentorId}.',
    '{habitId} logged the work for day {day} with {mentorId}.',
  ], (f) => f.kind === 'mentor' && f.done),
  ...lines('mentor', 'missed', [
    '{habitId} missed day {day} of work with {mentorId}.',
    'Day {day} with {mentorId} went unlogged for {habitId}.',
  ], (f) => f.kind === 'mentor' && !f.done),
  ...lines('award', 'player-win', [
    '{id} was named player of the season in the division.',
    '{id} took the player of the season award.',
  ], (f) => f.kind === 'award' && f.award === 'player' && f.place === 1 && !f.period),
  ...lines('award', 'player-top', [
    '{id} finished in the top three for player of the season.',
    '{id} made the player of the season shortlist.',
  ], (f) => f.kind === 'award' && f.award === 'player' && f.place > 1 && !f.period),
  ...lines('award', 'boot-win', [
    '{id} won the Golden Boot.',
    '{id} finished the season as the top scorer of all.',
  ], (f) => f.kind === 'award' && f.award === 'boot' && f.place === 1 && !f.period),
  ...lines('award', 'boot-top', [
    '{id} finished in the top three for the Golden Boot.',
    '{id} was among the season’s three top scorers.',
  ], (f) => f.kind === 'award' && f.award === 'boot' && f.place > 1 && !f.period),
  ...lines('award', 'young-win', [
    '{id} was named young player of the season.',
    '{id} took the young player of the season award.',
  ], (f) => f.kind === 'award' && f.award === 'young' && f.place === 1 && !f.period),
  ...lines('award', 'young-top', [
    '{id} was in the top three for young player of the season.',
  ], (f) => f.kind === 'award' && f.award === 'young' && f.place > 1 && !f.period),
  ...lines('award', 'month-win', [
    '{id} was named player of the month.',
    '{id} took the month’s top award.',
  ], (f) => f.kind === 'award' && f.place === 1 && f.period === 'month'),
  ...lines('award', 'month-top', [
    '{id} was among the best three of the month.',
  ], (f) => f.kind === 'award' && f.place > 1 && f.period === 'month'),
];
