/**
 * Design prototype: morning-reveal creatures drawn in Warli stars. Bodies are triangles,
 * heads circles, limbs lines and details dots; each figure draws itself, then its joints
 * light up as stars and its parts move gently. Sample creatures only.
 */

type Line = string | { d: string; c: 'acc' };
type Part = { anim: 'sway' | 'bob' | 'swish' | 'breathe'; origin: string; lines: Line[]; fills?: [number, number, number][]; stars?: [number, number][] };
export type Creature = { id: string; name: string; tier: 'everyday' | 'medium' | 'rare'; from?: string; main: string; acc: string; star: string; tint: string; note: string; seen: number; parts: Part[] };

const C = (cx: number, cy: number, r: number) => `M${cx - r} ${cy} a${r} ${r} 0 1 0 ${r * 2} 0 a${r} ${r} 0 1 0 ${-r * 2} 0`;

export const PEACOCK: Creature = {
  id: 'peacock', name: 'Indian peacock', tier: 'everyday', main: '#6fe0e8', acc: '#5b8cff', star: '#c8fbff', tint: 'peacock', seen: 4,
  note: 'Field note added: struts the full length of the field edge before it settles, as if measuring it.',
  parts: [
    { anim: 'sway', origin: '140px 122px', lines: ['M140 120 Q185 60 205 18', 'M140 120 Q200 82 228 62', 'M140 120 Q205 112 232 118', 'M140 120 Q198 145 222 170', 'M140 120 Q178 158 186 192',
      { d: C(205, 18, 6), c: 'acc' }, { d: C(228, 62, 6), c: 'acc' }, { d: C(232, 118, 6), c: 'acc' }, { d: C(222, 170, 6), c: 'acc' }, { d: C(186, 192, 6), c: 'acc' },
      'M172 72 L180 64 M186 92 L196 88 M190 128 L200 130 M182 152 L190 160'],
      fills: [[205, 18, 3], [228, 62, 3], [232, 118, 3], [222, 170, 3], [186, 192, 3]], stars: [[205, 18], [228, 62], [232, 118], [222, 170], [186, 192]] },
    { anim: 'breathe', origin: '115px 120px', lines: ['M88 120 L115 78 L142 120 Z', { d: 'M100 112 L108 100 L115 112 L122 100 L130 112', c: 'acc' }, 'M108 120 L100 162 L94 166 M122 120 L130 162 L136 166'],
      stars: [[88, 120], [142, 120], [115, 78], [94, 166], [136, 166]] },
    { anim: 'bob', origin: '115px 80px', lines: ['M115 78 Q112 64 115 52', C(115, 46, 7), 'M122 46 L130 48', { d: 'M111 39 L106 26 M115 38 L115 24 M119 39 L124 26', c: 'acc' }],
      fills: [[106, 26, 2.5], [115, 24, 2.5], [124, 26, 2.5], [117, 44, 1.6]], stars: [[106, 26], [115, 24], [124, 26]] },
  ],
};

export const NILGAI: Creature = {
  id: 'nilgai', name: 'Nilgai', tier: 'everyday', main: '#f0b77a', acc: '#f6e7c8', star: '#fff1d6', tint: 'nilgai', seen: 1,
  note: 'First sighting. Grazes at dawn near the fields. Bolts at nothing, then stops to stare at it.',
  parts: [
    { anim: 'swish', origin: '58px 95px', lines: ['M58 95 Q44 110 40 128', { d: 'M36 128 L40 136 L44 128', c: 'acc' }], stars: [[40, 136]] },
    { anim: 'breathe', origin: '105px 110px', lines: ['M58 90 L105 110 L58 130 Z', 'M152 90 L105 110 L152 130 Z', { d: 'M68 100 L68 120 M78 104 L78 116 M140 100 L140 120 M130 104 L130 116', c: 'acc' },
      'M70 128 L66 176 M84 122 L88 176 M128 122 L124 176 M142 128 L148 176'],
      stars: [[58, 90], [58, 130], [152, 90], [152, 130], [66, 176], [88, 176], [124, 176], [148, 176]] },
    { anim: 'bob', origin: '152px 92px', lines: ['M152 90 L174 56', C(178, 50, 9), 'M172 42 L166 26 M182 42 L190 27', { d: 'M168 46 L160 40 M188 46 L196 40', c: 'acc' }, { d: 'M164 70 L160 82 M168 66 L165 78', c: 'acc' }],
      fills: [[181, 49, 1.8]], stars: [[166, 26], [190, 27], [160, 40], [196, 40], [160, 82]] },
  ],
};

export const TANUKI: Creature = {
  id: 'tanuki', name: 'Tanuki', tier: 'rare', from: 'Japan', main: '#ff9a62', acc: '#e6c47a', star: '#ffe3b0', tint: 'rare', seen: 1,
  note: 'A long way from home. Folk tales give it a leaf for changing shape. This one seems to have followed the smell of dinner.',
  parts: [
    { anim: 'swish', origin: '160px 142px', lines: ['M158 142 Q198 136 208 98 Q194 92 172 120', { d: 'M178 132 L184 124 M190 126 L194 116 M200 112 L204 104', c: 'acc' }], stars: [[208, 98], [184, 124]] },
    { anim: 'breathe', origin: '115px 130px', lines: ['M70 152 L115 74 L160 152 Z', { d: C(115, 128, 14), c: 'acc' }, 'M84 116 L60 122 L56 116 M146 116 L170 104 L176 108', 'M95 152 L90 182 M135 152 L140 182'],
      fills: [[115, 128, 8]], stars: [[70, 152], [160, 152], [60, 122], [176, 108], [90, 182], [140, 182]] },
    { anim: 'bob', origin: '115px 74px', lines: [C(115, 56, 22), 'M98 40 L90 20 L106 32 M132 40 L140 20 L124 32', { d: 'M97 56 L133 56 M101 62 L129 62', c: 'acc' }, 'M113 68 L117 68',
      { d: 'M108 32 Q115 14 126 22 Q120 30 108 32 M110 30 L122 23', c: 'acc' }],
      fills: [[106, 57, 2.4], [124, 57, 2.4]], stars: [[90, 20], [140, 20], [126, 22]] },
  ],
};

/** One creature: the drawing, its stars, its idle motion and the burst of colour as it lights. */
export function CreatureFigure({ c }: { c: Creature }) {
  let n = 0;
  const burst = Array.from({ length: 18 }, (_, k) => {
    const a = (k / 18) * Math.PI * 2;
    const d = 90 + (k % 3) * 28;
    return { dx: Math.cos(a) * d, dy: Math.sin(a) * d, col: k % 2 ? c.main : c.acc };
  });
  return (
    <div className="rv-fig" aria-hidden="true">
      <svg viewBox="0 0 240 200" className="rv-creature">
        {c.parts.map((p, pi) => (
          <g key={pi} className={`rv-part rv-${p.anim}`} style={{ transformOrigin: p.origin }}>
            {p.lines.map((l, li) => (
              <path key={li} d={typeof l === 'string' ? l : l.d} className="rv-ln" stroke={typeof l === 'string' ? c.main : c.acc} style={{ animationDelay: `${n++ * 0.12}s` }} />
            ))}
            {(p.fills ?? []).map(([x, y, r], fi) => (
              <circle key={`f${fi}`} cx={x} cy={y} r={r} className="rv-fill" fill={c.acc} />
            ))}
            {(p.stars ?? []).map(([x, y], si) => (
              <circle key={`s${si}`} cx={x} cy={y} r={si % 2 ? 2.4 : 3.2} className="rv-st" fill={c.star} style={{ filter: `drop-shadow(0 0 5px ${c.main})`, animationDelay: `${2 + si * 0.09}s, ${3.4 + si * 0.2}s` }} />
            ))}
          </g>
        ))}
      </svg>
      {burst.map((b, k) => (
        <i key={k} className="rv-spark" style={{ background: b.col, boxShadow: `0 0 10px ${c.main}`, ['--dx' as string]: `${b.dx}px`, ['--dy' as string]: `${b.dy}px` }} />
      ))}
    </div>
  );
}
