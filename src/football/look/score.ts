/** A score never breaks across two lines ("0–" then "4"): the digits and the dash are joined with word joiners (U+2060). */

const WJ = '\u2060';
const NBSP = '\u00a0';

/** "0–4" as one unbreakable piece. */
export const joinScore = (a: number | string, b: number | string): string => `${a}${WJ}–${WJ}${b}`;

// A number of up to three digits, a dash or hyphen (with or without a space either side), a number: not part of a date.
const SCORE = /(?<![\d–-])(\d{1,3})(\s?[–-]\s?)(\d{1,3})(?![\d–-])/g;

/** Every score in a line of text, joined. A dash between words, or inside a date, is left as it was. */
export function joinScores(text: string): string {
  return text.replace(SCORE, (_, a: string, dash: string, b: string) => `${a}${WJ}${dash.replace(/\s/g, NBSP)}${WJ}${b}`);
}
