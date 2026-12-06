// The morning parcel and the ground at night (matchday spec §4, k-parcel, p3-shut, d-closed B, 12 Nov).
// The first Football open after 4 am shows the parcel: up to six tiles, each edged in its own colour, opened one at a
// time. After Close the day only packs and results are held for the morning; the table, squad and cup runs stay open.
import type { DayKey } from '../domain/dates';

export type TileKind = 'result' | 'world' | 'club' | 'squad' | 'chat' | 'table' | 'talks' | 'scout' | 'academy' | 'cast' | 'video' | 'research' | 'pack';
/** The order tiles open in. The result always leads. */
export const TILE_ORDER: TileKind[] = ['result', 'world', 'club', 'squad', 'chat', 'table', 'talks', 'scout', 'academy', 'cast', 'video', 'research', 'pack'];
export const PARCEL_MAX = 6;

/** Each tile's own edge colour (p3-shut) and its title. */
export const TILE: Record<TileKind, { ink: string; title: string }> = {
  result: { ink: '#ff7a1a', title: 'Last night' },
  world: { ink: '#7fd8c8', title: 'Around the world' },
  club: { ink: '#f2c46d', title: 'New at the club' },
  squad: { ink: '#93c3dc', title: 'Comings and goings' },
  chat: { ink: '#c2b2ff', title: 'From the dressing room' },
  table: { ink: '#7fd8c8', title: 'The treatment table' },
  talks: { ink: '#c8e86a', title: 'Target talks' },
  scout: { ink: '#8fdcb6', title: 'A scout is back' },
  academy: { ink: '#c2b2ff', title: 'The academy' },
  cast: { ink: '#f4aedb', title: 'A note for you' },
  video: { ink: '#93c3dc', title: 'The video room' },
  research: { ink: '#8fdcb6', title: 'Research came in' },
  pack: { ink: '#f2c46d', title: 'A pack is due' },
};

/** What came in overnight. */
export type ParcelInput = Partial<Record<TileKind, boolean>>;

export function parcelTiles(i: ParcelInput, day?: DayKey, switchOn?: DayKey): TileKind[] {
  return TILE_ORDER.filter((k) => i[k] && (k !== 'pack' || !day || !switchOn || day < switchOn)).slice(0, PARCEL_MAX);
}

/**
 * O41 11 (O42): what arrived at the club overnight is never silent. These news lines lead the parcel's "New at the
 * club" tile: trialists, a building or project finished, research done (and the staff it hires), a loan in, a new
 * era, the doctor's level, or a staff report.
 */
export const ARRIVAL_NEWS = /:(trials|built:|tech:|loan-in:|market-in:|era:|doctor|staff:)/;

/** The parcel shows once a logging day, on the first open after 4 am, and never while the ground is shut. */
export function parcelDue(opened: DayKey | undefined, today: DayKey, shut: boolean, tiles: TileKind[]): boolean {
  return opened !== today && !shut && tiles.length > 0;
}

/** The ground shuts from Close the day until the 4 am roll-over (the logging day is sealed). */
export function groundShut(day: { seal?: unknown } | undefined): boolean {
  return Boolean(day?.seal);
}

/** Held at night: packs and results only (d-closed B). Everything else stays open. */
export const HELD_AT_NIGHT = ['packs', 'results'] as const;
export function heldAtNight(what: string): boolean {
  return (HELD_AT_NIGHT as readonly string[]).includes(what);
}

/** "Six things came in" / "One thing came in". */
const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];
export const cameIn = (n: number) => `${WORDS[n] ?? n} ${n === 1 ? 'thing' : 'things'} came in`;
export const forTheMorning = (n: number) => (n <= 0 ? 'Packs and results wait for the morning' : `${WORDS[n] ?? n} ${n === 1 ? 'thing' : 'things'} for the morning`);

/** The research tile (ledger O40): the tour's and the museum's research paid on the day just played. */
export const PARCEL_RESEARCH = ['tour', 'museum'] as const;
export function parcelResearch<G extends { on: DayKey; why: string }>(gains: G[], yesterday: DayKey): G[] {
  return gains.filter((g) => g.on === yesterday && (PARCEL_RESEARCH as readonly string[]).includes(g.why));
}
