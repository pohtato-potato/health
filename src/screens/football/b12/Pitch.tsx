import { inkOn, kitOf } from '../../../football/look/colours';
import { ROW_GAP } from '../../../football/look/lineup';
import type { Position } from '../../../football/world/types';

/**
 * The pitch of the Football pages: 68 × 105, seen from above, own goal at the bottom. Ported from board 12's builder.
 * On a 340 px page the pitch is 308 px wide, a unit is 4.53 px, so the names (3.2 units) are 14.5 px.
 */
export interface PitchPlayer {
  id: string; x: number; y: number; num: number; name: string; star?: boolean;
  /** A habit player: his name is a habit's, never cut to a surname. */
  whole?: boolean;
}

const ZONE: Record<Position, { y: number; h: number; word: string }> = {
  GK: { y: 84, h: 21, word: 'the goalkeeper' },
  DF: { y: 60, h: 24, word: 'defence' },
  MF: { y: 33, h: 27, word: 'midfield' },
  FW: { y: 0, h: 33, word: 'attack' },
};

const NAME_SIZE = 3.2; // units: 14.5 px on the 308 px pitch of a 340 px page
const CHAR_W = 0.6 * NAME_SIZE; // a letter, as a share of the type size
const PLATE_H = 4.4;
const PLATE_PAD = 3;
const MAX_CHARS = 10;
/** The shirt mark is drawn at 0.75 so that five in a line (11.3 apart) do not touch. */
const SHIRT_SCALE = 0.75;
const SHIRT = { top: -4.6 * SHIRT_SCALE, bottom: 5 * SHIRT_SCALE, half: 7 * SHIRT_SCALE };
/** Name plates sit this far from the shirt's edge: level 0 beside it, level 1 one plate further. */
const PLATE_GAP = [1, 1 + PLATE_H + 0.2] as const;
const PARTICLES = new Set(['van', 'von', 'de', 'da', 'di', 'del', 'der', 'den', 'dos', 'du', 'le', 'la', 'el', 'al', 'ten', 'ter']);

/** A surname: the last word, with any lower-case particle before it ("van Dijk"); long ones end in an ellipsis. */
export function surnameOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  let i = words.length - 1;
  while (i > 0 && PARTICLES.has(words[i - 1])) i--;
  const s = words.slice(Math.max(i, 0)).join(' ');
  return s.length > MAX_CHARS ? `${s.slice(0, MAX_CHARS - 1)}…` : s;
}

export interface Box { x: number; y: number; w: number; h: number }
export interface Placed { player: PitchPlayer; label: string; shirt: Box; plate: Box }

/**
 * Shirts and name plates in pitch units. A row's players, left to right, take alternate plate heights so that five in a
 * line never touch. The upper row of a split line puts its plates above its shirts, so the two rows keep clear of each
 * other. (Eleven in a normal shape never overlaps; an odd shape of six in a line may reach its neighbours.)
 */
export function layoutPitch(players: PitchPlayer[]): Placed[] {
  const rows = new Map<number, PitchPlayer[]>();
  for (const p of players) rows.set(p.y, [...(rows.get(p.y) ?? []), p]);
  const out = new Map<PitchPlayer, Placed>();
  for (const [y, row] of rows) {
    const above = rows.has(y + ROW_GAP);
    [...row].sort((a, b) => a.x - b.x).forEach((player, j) => {
      const label = player.whole ? player.name.trim() : surnameOf(player.name);
      const w = label.length * CHAR_W + PLATE_PAD;
      const gap = PLATE_GAP[j % 2];
      const py = above ? y + SHIRT.top - gap - PLATE_H : y + SHIRT.bottom + gap;
      out.set(player, {
        player, label,
        shirt: { x: player.x - SHIRT.half, y: y + SHIRT.top, w: SHIRT.half * 2, h: SHIRT.bottom - SHIRT.top },
        plate: { x: player.x - w / 2, y: py, w, h: PLATE_H },
      });
    });
  }
  return players.map((p) => out.get(p)!);
}

const L = { fill: 'none', stroke: 'rgba(255,255,255,.62)', strokeWidth: 0.45 } as const;
const DOT = 'rgba(255,255,255,.7)';
const GOAL = { fill: 'none', stroke: 'rgba(255,255,255,.5)', strokeWidth: 0.4 } as const;

function Ground() {
  return (
    <>
      {Array.from({ length: 15 }, (_, i) => <rect key={i} x="0" y={i * 7} width="68" height="7" fill={i % 2 ? '#1d4a33' : '#1a4430'} />)}
      <rect x=".5" y=".5" width="67" height="104" {...L} />
      <line x1=".5" y1="52.5" x2="67.5" y2="52.5" {...L} />
      <circle cx="34" cy="52.5" r="9.15" {...L} />
      <circle cx="34" cy="52.5" r=".6" fill={DOT} />
      <rect x="13.84" y=".5" width="40.32" height="16.5" {...L} />
      <rect x="24.84" y=".5" width="18.32" height="5.5" {...L} />
      <rect x="13.84" y="88" width="40.32" height="16.5" {...L} />
      <rect x="24.84" y="99" width="18.32" height="5.5" {...L} />
      <circle cx="34" cy="11.5" r=".6" fill={DOT} />
      <circle cx="34" cy="93.5" r=".6" fill={DOT} />
      <path d="M26.7 17A9.15 9.15 0 0 0 41.3 17" {...L} />
      <path d="M26.7 88A9.15 9.15 0 0 1 41.3 88" {...L} />
      <rect x="30.34" y="-1.2" width="7.32" height="1.7" {...GOAL} />
      <rect x="30.34" y="104.5" width="7.32" height="1.7" {...GOAL} />
    </>
  );
}

/** The pitch, with the players' shirts and surnames when given. `zone` lights one band and says which in words. */
export function Pitch({ players = [], club, zone, className }: { players?: PitchPlayer[]; club: string; zone?: Position; className?: string }) {
  const kit = kitOf(club);
  const ink = inkOn(kit.k);
  const word = zone ? ZONE[zone].word : null;
  return (
    <figure className="b12-pitchfig">
      <svg className={className ? `b12-pitch ${className}` : 'b12-pitch'} viewBox="-1 -2 70 109" role="group" aria-label={word ? `A football pitch, ${word} lit` : 'A football pitch'}>
        <Ground />
        {zone && <rect className="b12-zone" x="0" y={ZONE[zone].y} width="68" height={ZONE[zone].h} />}
        {layoutPitch(players).map(({ player: p, label, plate }) => (
          <g key={p.id} className={p.star ? 'b12-star' : undefined}>
            <title>{`${p.name}, number ${p.num}${p.star ? ', the one to watch' : ''}`}</title>
            <g transform={`translate(${p.x} ${p.y}) scale(${SHIRT_SCALE})`}>
              <path d="M-3.4-4.6-5.4-3.8-7-1.8l1.4 1.8 1-.6V5h9.2V-.6l1 .6L7-1.8 5.4-3.8 3.4-4.6c-.4.9-1.8 1.4-3.4 1.4s-3-.5-3.4-1.4Z" fill={kit.k} stroke={kit.t} strokeWidth=".4" />
              <text className="b12-pn" y="2.6" textAnchor="middle" fontSize="4.4" fontWeight="800" fill={ink}>{p.num}</text>
            </g>
            <rect className="b12-plate-bg" x={plate.x} y={plate.y} width={plate.w} height={plate.h} rx="1.2" fill="rgba(8,7,16,.88)" />
            <text className="b12-pname" x={p.x} y={plate.y + plate.h - 1.15} textAnchor="middle" fontSize={NAME_SIZE} fill="#fff">{label}</text>
          </g>
        ))}
      </svg>
      {word && <figcaption className="b12-pitchcap b12-sr">The lit band is {word}.</figcaption>}
    </figure>
  );
}

