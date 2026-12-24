import { useId, useState, type CSSProperties } from 'react';
import { fmtInt } from '../domain/format';
import { MEAL_NAMES, MEALS, type Meal } from '../domain/types';
import { MEAL_COLOUR } from '../sheets/logArt';

const JAR = 'M22 6H94Q94 16 106 24Q112 30 112 42V180Q112 196 92 196H24Q4 196 4 180V42Q4 30 10 24Q22 16 22 6Z';
const BASE = 194;
const HIGH = 172;

/**
 * The jar (board 5, `jarSvg`): the day's calories fill it, one layer per meal from breakfast up, with the aim as a
 * band and the protein in a tube beside it. Each layer tall enough carries its meal's first letter.
 */
export function FoodJar({ kcal, byMeal, aimMin, aimMax, protein, proteinAim }: { kcal: number; byMeal: Record<Meal, number>; aimMin: number; aimMax: number; protein: number; proteinAim: number }) {
  const clip = useId();
  // A rise is shown once, from where the jar stood to where it stands now.
  const [was, setWas] = useState({ kcal, rise: 0 });
  const top = Math.max(Math.ceil((aimMax * 1.18) / 200) * 200, Math.ceil((kcal + 100) / 200) * 200);
  const y = (v: number) => BASE - (v / top) * HIGH;
  if (kcal !== was.kcal) setWas({ kcal, rise: kcal > was.kcal ? ((kcal - was.kcal) / top) * HIGH : 0 });

  let acc = 0;
  const layers = MEALS.filter((m) => byMeal[m] > 0).map((m) => {
    const y0 = y(acc);
    const bottom = acc ? y0 : 210;
    acc += byMeal[m];
    const y1 = y(acc);
    return { m, y1, bottom, tall: y0 - y1 };
  });
  const surface = y(acc);
  const said = MEALS.map((m) => `${MEAL_NAMES[m].toLowerCase()} ${byMeal[m] > 0 ? fmtInt(byMeal[m]) : 'not logged'}`).join(', ');
  const tube = protein > 0 ? Math.max(14, Math.min(1, protein / Math.max(1, proteinAim)) * HIGH) : 0;
  return (
    <svg className="tlg-jar" viewBox="0 0 154 200" role="img" aria-label={`${fmtInt(kcal)} kcal: ${said}. The aim is ${fmtInt(aimMin)} to ${fmtInt(aimMax)}. Protein ${Math.round(protein)} of ${proteinAim} g.`}>
      <defs><clipPath id={clip}><path d={JAR} /></clipPath></defs>
      <path d={JAR} fill="#1a1620" />
      <g clipPath={`url(#${clip})`}>
        <g key={was.kcal} className={was.rise ? 'tlg-lift' : undefined} style={{ '--d': `${Math.round(was.rise)}px` } as CSSProperties}>
          {layers.map((l) => (
            <g key={l.m}>
              <rect className="tlg-layer" data-meal={l.m} data-kcal={Math.round(byMeal[l.m])} x="0" y={l.y1} width="120" height={l.bottom - l.y1} fill={MEAL_COLOUR[l.m]} />
              <path d={`M0 ${l.y1}H120`} stroke="#1b1206" strokeWidth="2" />
              {l.tall >= 24 && <text x="98" y={l.y1 + l.tall / 2 + 8} textAnchor="middle" fontSize="15" fontWeight="800" fill="#1b1206" aria-hidden="true">{MEAL_NAMES[l.m][0]}</text>}
            </g>
          ))}
          {acc > 0 && <path className="tlg-wave" d={`M-160 ${surface + 1}q40 -9 80 0t80 0 80 0 80 0v9H-160Z`} fill={MEAL_COLOUR[layers[layers.length - 1].m]} />}
          {acc > 0 && [30, 58, 86].map((x, i) => <circle key={x} className="tlg-bub" style={{ '--d': `${i * 1.3}s`, '--r': `${Math.max(20, BASE - surface - 10)}px` } as CSSProperties} cx={x} cy={BASE - 8} r={2 + (i % 2)} fill="#fff" />)}
        </g>
        <path d="M15 40V172" stroke="#fff" strokeOpacity=".35" strokeWidth="5" strokeLinecap="round" />
      </g>
      <rect className="tlg-aim" x="4" y={y(aimMax)} width="108" height={y(aimMin) - y(aimMax)} fill="#a4f3cd" fillOpacity=".25" />
      <path d={`M4 ${y(aimMax)}H112M4 ${y(aimMin)}H112`} stroke="#a4f3cd" strokeWidth="2" strokeDasharray="6 5" />
      <path d={JAR} fill="none" stroke="#ffd9ae" strokeWidth="2.5" className="tlg-glow" />
      <rect x="126" y={BASE - HIGH} width="20" height={HIGH + 4} rx="10" fill="#1c1830" stroke="#c0a5ff" strokeWidth="2" />
      {tube > 0 && <rect className="tlg-glow" style={{ '--c': '#c0a5ff' } as CSSProperties} x="130" y={BASE + 1 - tube} width="12" height={tube} rx="6" fill="#c0a5ff" />}
      <path d={`M122 ${BASE - HIGH}H150`} stroke="#eee6ff" strokeWidth="2.5" />
    </svg>
  );
}
