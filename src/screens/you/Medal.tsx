import type { AchDef } from '../../domain/achievements';

/** Each kind of badge has its own shape (design board 5): outline, inner line, and where its word sits. */
const SHAPE = {
  stone: ['M14 96V42C14 19 30 5 50 5s36 14 36 37v54Z', 'M22 90V43c0-18 12-30 28-30s28 12 28 30v47', 64],
  plate: ['M50 3a47 47 0 1 1 0 94 47 47 0 0 1 0-94Z', 'M50 12a38 38 0 1 1 0 76 38 38 0 0 1 0-76ZM50 20a7 7 0 1 1 0 14 7 7 0 0 1 0-14Z', 61],
  bowl: ['M4 34h92c0 34-18 56-34 59v4H38v-4C22 90 4 68 4 34ZM30 26c0-8 9-12 6-21M52 26c0-8 9-12 6-21', 'M13 43h74', 68],
  moon: ['M66 5C55 14 49 27 50 41c1 20 18 34 45 27C87 85 70 96 50 96 24 96 4 76 4 50S30 3 66 5Z', 'M46 14C24 18 12 33 12 50c0 21 17 38 38 38 12 0 22-4 29-12', 66],
  crest: ['M50 3 93 14v36c0 25-18 40-43 48C25 90 7 75 7 50V14Z', 'M50 12 84 21v29c0 19-13 31-34 39-21-8-34-20-34-39V21Z', 54],
  hex: ['M50 2 92 26v48L50 98 8 74V26Z', 'M50 12l33 19v38L50 88 17 69V31Z', 56],
} as const;
const OF: Partial<Record<AchDef['cat'], keyof typeof SHAPE>> = { steps: 'stone', india: 'stone', training: 'plate', strength: 'plate', food: 'bowl', water: 'bowl', sleep: 'moon', nights: 'moon', streaks: 'crest' };

/** The number on a badge: the first one in what it was for, kept short. None leaves a star. */
export function medalFace(def: AchDef): string {
  const n = typeof def.desc === 'string' ? /\d[\d,.]*/.exec(def.desc)?.[0].replace(/[,.]+$/, '') : undefined;
  if (!n) return '';
  const v = Number(n.replace(/,/g, ''));
  return v >= 1e6 ? `${v / 1e6}m` : v >= 1e4 ? `${v / 1e3}k` : n;
}

/** A gold badge in the shape of its kind. Decoration: the words beside it say what it is. */
export function Medal({ def, got = true, size = 84 }: { def?: AchDef; got?: boolean; size?: number }) {
  const [out, inner, y] = SHAPE[(def && OF[def.cat]) ?? 'hex'];
  const face = !got ? '?' : def ? medalFace(def) : '';
  return (
    <svg className="yo-medal" viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
      <defs>
        <linearGradient id="yo-gold" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stopColor="#fff4c4" /><stop offset=".4" stopColor="#ffd25a" /><stop offset=".68" stopColor="#e0a128" /><stop offset="1" stopColor="#ffe08a" /></linearGradient>
        <linearGradient id="yo-shine" x1="0" y1="0" x2="1" y2="1"><stop offset=".3" stopColor="#fff" stopOpacity="0" /><stop offset=".45" stopColor="#fff" stopOpacity=".55" /><stop offset=".6" stopColor="#fff" stopOpacity="0" /></linearGradient>
      </defs>
      <path d={out} fill="url(#yo-gold)" stroke="#fff0b8" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      <path d={inner} fill="none" stroke="#7a5200" strokeWidth="2" strokeLinejoin="round" opacity=".7" />
      <path d={out.split('M').slice(0, 2).join('M')} fill="url(#yo-shine)" />
      {face
        ? <text x="50" y={y} textAnchor="middle" fontSize={face.length > 4 ? 19 : 23} fill="#2e1d00">{face}</text>
        : <path transform={`translate(50 ${y - 8}) scale(1.15)`} d="M0-14l4.200 8.600 9.500 1.300-6.900 6.600 1.700 9.400L0 7.500l-8.500 4.400 1.700-9.400-6.900-6.600 9.500-1.300z" fill="#7a5200" />}
    </svg>
  );
}
