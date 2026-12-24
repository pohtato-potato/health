import { STOP_WORDS, type StopKind } from '../content/types';

/** A place's kind, or a city. Each has a drawing and a word, so none is told by colour or shape alone. */
export type PlaceKind = StopKind | 'city';

export const KIND_WORDS: Record<PlaceKind, string> = { ...STOP_WORDS, city: 'City' };

export const KIND_PATHS: Record<PlaceKind, string> = {
  river: '<path d="M6 40q10-9 20 0t20 0 20 0 20 0M6 54q10-9 20 0t20 0 20 0 20 0M18 68q10-9 20 0t20 0 14 0"/><path d="M46 30V12l16 9-16 5"/>',
  fort: '<path d="M10 80V38h10v8h10v-8h10V22h12v16h10v8h10v-8h10v42zM40 80V64q6-9 12 0v16M46 22V8l11 5-11 4"/>',
  wildlife: '<path d="M46 50c-12 0-20 10-20 19 0 7 7 9 20 9s20-2 20-9c0-9-8-19-20-19z"/><ellipse cx="22" cy="44" rx="6" ry="9"/><ellipse cx="37" cy="29" rx="6" ry="10"/><ellipse cx="55" cy="29" rx="6" ry="10"/><ellipse cx="70" cy="44" rx="6" ry="9"/>',
  food: '<path d="M10 48h72c0 20-14 32-36 32S10 68 10 48zM30 38c-5-7 5-11 0-18M46 38c-5-7 5-13 0-22M62 38c-5-7 5-11 0-18"/>',
  border: '<path d="M18 82V20M74 82V20M10 20h72v14H10zM46 82V52M36 60l10-10 10 10"/>',
  strange: '<path d="M46 8l8 26 28 10-28 10-8 28-8-28-28-10 28-10zM74 12v12M68 18h12M16 66v10M11 71h10"/>',
  city: '<path d="M8 82V46h16v36M24 82V30h18v52M42 82V18l10-8 10 8v64M62 82V40h20v42M4 82h84"/>',
};
