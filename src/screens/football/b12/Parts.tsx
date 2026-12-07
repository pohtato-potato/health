import { Children, type ReactNode } from 'react';
import { clubCrestHtml } from '../../../football/art/crest';
import { clubById } from '../../../football/data/load';
import { BAND_COLOUR, inkOn, kitOf, kitVars, type Band } from '../../../football/look/colours';
import { useOwnCrest } from '../../../football/look/ownCrest';
import { OWN } from '../../../football/store/season';

/** The small shared parts of the Football pages (board 12). Colours come from `football/look/colours`. */

export type PlateSize = 30 | 46 | 58 | 84;

/** A crest on its night plate, centred, at 76% of the plate. A club we cannot draw leaves the plate empty. */
function Plate({ id, size, svg }: { id: string; size: PlateSize; svg: string }) {
  return <span className={`b12-plate crest-ground b12-p${size}`} style={kitVars(id)} dangerouslySetInnerHTML={{ __html: svg }} />;
}

const crestOf = (id: string, size: PlateSize, own?: Parameters<typeof clubCrestHtml>[2]): string => {
  try { return clubCrestHtml(clubById(id === 'brabo' ? OWN : id), Math.round(size * 0.76), own); } catch { return ''; /* unknown club */ }
};

/** Brabo's plate reads the owner's own crest, so no caller has to hand it over; until it is read the plate is empty. */
function OwnPlate({ id, size }: { id: string; size: PlateSize }) {
  const own = useOwnCrest();
  return <Plate id={id} size={size} svg={own ? crestOf(id, size, own) : ''} />;
}

/** A crest on its night plate. Brabo's is the owner's own crest (`own` overrides it); never a default shield. */
export function CrestPlate({ id, size, own }: { id: string; size: PlateSize; own?: Parameters<typeof clubCrestHtml>[2] }) {
  if (id === OWN || id === 'brabo') return own ? <Plate id={id} size={size} svg={crestOf(id, size, own)} /> : <OwnPlate id={id} size={size} />;
  return <Plate id={id} size={size} svg={crestOf(id, size, own)} />;
}

/** A number needs a shirt this wide to stay at 14 px. */
export const SHIRT_NUMBER_MIN = 32;

/** The home shirt in the club's colours, with its number when it fits. `colour` replaces the main colour (trim goes dark). */
export function Shirt({ id, num, size, colour }: { id: string; num?: number; size: number; colour?: string }) {
  const kit = kitOf(id);
  const main = colour ?? kit.k;
  const trim = colour ? '#0d0f20' : kit.t;
  const showNum = num != null && size >= SHIRT_NUMBER_MIN;
  return (
    <svg className="b12-shirt" width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <path d="M14 3 8 5.5 1.5 12l5 6.5L10 16.5V37h20V16.5l3.5 2 5-6.5L32 5.5 26 3c-1.2 3-3.4 4.4-6 4.4S15.2 6 14 3Z" fill={main} stroke={trim} strokeWidth="1.6" />
      <path d="M14 3c1.2 3 3.4 4.4 6 4.4S24.8 6 26 3" fill="none" stroke={trim} strokeWidth="2.2" />
      {showNum && <text x="20" y="29" textAnchor="middle" fontWeight="800" fontSize={560 / size} fill={inkOn(main)} className="b12-shirt-n">{num}</text>}
    </svg>
  );
}

const RESULT_WORD = { W: 'Won', D: 'Drew', L: 'Lost' } as const;
/** A result as its letter on its colour, with the word as its label: never colour alone. */
export function ResultChip({ r }: { r: 'W' | 'D' | 'L' }) {
  return <span className={`b12-res b12-res-${r.toLowerCase()}`} role="img" aria-label={RESULT_WORD[r]}>{r}</span>;
}

const KEYS = {
  mark: [['gr', '9 and up'], ['gd', '7 to 9'], ['ok', '6 to 7'], ['pr', 'under 6']],
  rating: [['gr', '82 and up'], ['gd', '78 to 81'], ['ok', 'under 78']],
} as const satisfies Record<string, readonly (readonly [Band, string])[]>;

/** The key under a coloured number: what each colour means, in words. */
export function BandKey({ kind }: { kind: 'mark' | 'rating' }) {
  return (
    <div className="b12-key" role="list">
      {KEYS[kind].map(([band, words]) => (
        <span key={band} role="listitem"><i className="b12-swatch" style={{ background: BAND_COLOUR[band] }} />{words}</span>
      ))}
    </div>
  );
}

/**
 * A name on a solid slab in the club's colour: never on a face. `children` is the line under the name. `hideName` hides
 * the name itself from a screen reader, for a page that names the person in a heading of its own.
 */
export function NameSlab({ id, first, last, hideName, children }: { id: string; first?: string; last: string; hideName?: boolean; children?: ReactNode }) {
  const hidden = hideName ? { 'aria-hidden': true as const } : {};
  return (
    <div className="b12-slab" style={kitVars(id)}>
      {first ? <span {...hidden}>{first}</span> : null}
      <b className="b12-slab-n" {...hidden}>{last}</b>
      {children != null && children !== false ? <div className="b12-slab-m">{children}</div> : null}
    </div>
  );
}

/** Children rise and fade once on mount, 60 ms apart; the eighth and every later one share the last step. */
export const ARRIVE_STEP_MS = 60;
export const ARRIVE_MAX_INDEX = 8;
export function Arrive({ children }: { children: ReactNode }) {
  return (
    <>
      {Children.toArray(children).map((child, i) => (
        <div key={i} className="b12-rise" style={{ animationDelay: `${Math.min(i, ARRIVE_MAX_INDEX) * ARRIVE_STEP_MS}ms` }}>{child}</div>
      ))}
    </>
  );
}
