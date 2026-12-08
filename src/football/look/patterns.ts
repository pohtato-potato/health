/**
 * The pattern of each club's traditional home shirt, for the sticker album. Written by hand: `world.json` is generated.
 * Drawn from the club's two colours: --k (main) and --t (trim).
 *   plain   one colour, --k
 *   stripes vertical stripes, --k and --t
 *   hoops   horizontal hoops
 *   halves  left half --k, right half --t
 *   sash    a diagonal band of --t across --k
 *   sleeves --k body, --t sleeves
 *   band    one broad vertical band of --t down the middle of --k
 * Kinds are the shirt's cut; which colour is the body follows the data, not the shirt (see the report for the clubs where
 * those differ).
 */
export type Pattern = 'plain' | 'stripes' | 'hoops' | 'halves' | 'sash' | 'sleeves' | 'band';

export const PATTERNS: Record<string, Pattern> = {
  // Division 1
  ars: 'sleeves', bay: 'plain', psg: 'band', bar: 'stripes', mci: 'plain', rma: 'plain',
  bri: 'stripes', liv: 'plain', int: 'stripes', bou: 'stripes', avl: 'sleeves', che: 'plain',
  // Division 2
  'ct-ben': 'plain', bvb: 'plain', 'ct-bru': 'stripes', com: 'plain', eve: 'plain', tot: 'plain',
  usg: 'plain', atm: 'stripes', bre: 'stripes', rom: 'plain', lee: 'plain', 'ct-spo': 'hoops',
  // Division 3
  new: 'stripes', mun: 'plain', 'ct-por': 'stripes', nfo: 'plain', ful: 'plain', lev: 'plain',
  bod: 'plain', rbl: 'plain', juv: 'stripes', vfb: 'plain', bet: 'stripes',
  // Division 4
  'ct-psv': 'stripes', laz: 'plain', scf: 'plain', ips: 'plain', sun: 'stripes', hul: 'stripes',
  'ct-gal': 'halves', cov: 'plain', acm: 'stripes', nap: 'plain', cry: 'stripes', asm: 'halves',
  // Division 5
  'ct-sla': 'halves', vil: 'plain', losc: 'plain', 'ct-oly': 'stripes', 'ct-fen': 'stripes', ol: 'plain',
  fer: 'plain', aja: 'band', rcl: 'plain', bol: 'stripes', om: 'plain', rso: 'stripes',
  // Division 6
  twe: 'plain', tsg: 'plain', ath: 'stripes', pfc: 'plain', ren: 'plain', aek: 'plain',
  'ct-fey': 'halves', pao: 'plain', and: 'plain', ray: 'sash', bjk: 'stripes', ata: 'stripes',
  // Division 7
  gnk: 'plain', tfc: 'plain', svw: 'plain', scb: 'plain', 'ct-din': 'plain', sge: 'plain',
  m05: 'plain', rcc: 'plain', 'ct-cop': 'plain', rcs: 'plain', b29: 'plain', az: 'plain',
  // Division 8
  kaa: 'plain', lec: 'plain', ala: 'stripes', mbr: 'plain', sev: 'plain', sou: 'stripes',
  vcf: 'plain', ts: 'stripes', fio: 'plain', fca: 'stripes', rafc: 'plain',
};

/** A club's pattern; plain when it has none, and for any id at all. */
export const patternOf = (id: string): Pattern => (Object.prototype.hasOwnProperty.call(PATTERNS, id) ? PATTERNS[id] : 'plain');

/** A CSS `background` for the club's pattern, from --k and --t (set them with `kitVars`). */
export function patternCss(id: string): string {
  switch (patternOf(id)) {
    case 'stripes': return 'repeating-linear-gradient(90deg, var(--k) 0 14px, var(--t) 14px 28px)';
    case 'hoops': return 'repeating-linear-gradient(180deg, var(--k) 0 14px, var(--t) 14px 28px)';
    case 'halves': return 'linear-gradient(90deg, var(--k) 0 50%, var(--t) 50% 100%)';
    case 'sash': return 'linear-gradient(135deg, var(--k) 0 36%, var(--t) 36% 64%, var(--k) 64% 100%)';
    case 'sleeves': return 'linear-gradient(90deg, var(--t) 0 18%, var(--k) 18% 82%, var(--t) 82% 100%)';
    case 'band': return 'linear-gradient(90deg, var(--k) 0 34%, var(--t) 34% 66%, var(--k) 66% 100%)';
    default: return 'var(--k)';
  }
}
