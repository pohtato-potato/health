/** Today's doses along the day, 6 am to midnight, and the drawn bottle for each medicine (board 5). */
import { fmtTime } from '../../domain/format';

const FROM = 360, SPAN = 1080;
const at = (m: number) => Math.max(0, Math.min(1, (m - FROM) / SPAN));
const x = (m: number) => 24 + at(m) * 306;
const y = (m: number) => 150 - Math.sin(Math.PI * at(m)) * 112;
const clock = (m: number) => fmtTime(new Date(2000, 0, 1, Math.floor(m / 60), m % 60).getTime());

export function DayArc({ doses, now = new Date() }: { doses: { key: string; name: string; at: number; taken: boolean }[]; now?: Date }) {
  const minute = now.getHours() * 60 + now.getMinutes();
  const arc = Array.from({ length: 37 }, (_, i) => `${x(FROM + i * 30)},${y(FROM + i * 30).toFixed(1)}`).join(' ');
  const sorted = [...doses].sort((a, b) => a.at - b.at);
  return (
    <svg className="yo-chart" viewBox="0 0 354 196" role="img" aria-label={`Today’s doses along the day. ${sorted.map((d) => `${d.name} at ${clock(d.at)}, ${d.taken ? 'taken' : 'not taken'}`).join('; ')}. Now ${clock(minute)}`}>
      <path d="M10 150H344" stroke="#7da5c4" strokeWidth="2" />
      <polyline points={arc} fill="none" stroke="#9fd8ff" strokeWidth="3" strokeDasharray="2 8" strokeLinecap="round" />
      {/* Before 6 am there is no place for Now on this line. */}
      {minute >= FROM && (
        <>
          <path d={`M${x(minute)} 26V150`} stroke="#fff" strokeWidth="2" />
          <text x={Math.max(24, Math.min(330, x(minute)))} y="19" textAnchor="middle" fontSize="18" fontWeight="800" fill="#fff">Now</text>
        </>
      )}
      {sorted.map((d, i) => {
        // Doses at the same time sit one above the other.
        const stack = sorted.slice(0, i).filter((o) => Math.abs(x(o.at) - x(d.at)) < 24).length;
        const a = x(d.at), b = y(d.at) - stack * 28;
        return (
          <g key={d.key}>
            <circle cx={a} cy={b} r="13" fill={d.taken ? '#a4f3cd' : '#10202e'} stroke="#a4f3cd" strokeWidth="3" />
            {d.taken && <path d={`M${a - 6} ${b}l4 4 8-9`} stroke="#06261a" strokeWidth="3" fill="none" />}
          </g>
        );
      })}
      <text x="10" y="176" fontSize="18" fill="#dbeeff">6 am</text>
      <text x="177" y="176" textAnchor="middle" fontSize="18" fill="#dbeeff">3 pm</text>
      <text x="344" y="176" textAnchor="end" fontSize="18" fill="#dbeeff">Midnight</text>
    </svg>
  );
}

/** A bottle whose level is the stock. Stock not logged: an empty dashed bottle. */
export function Bottle({ level }: { level?: number }) {
  const h = 76 * Math.max(0, level ?? 0);
  return (
    <svg className="yo-bottle" viewBox="0 0 60 108" aria-hidden="true">
      <rect x="17" y="2" width="26" height="14" rx="3" fill="#cfe8ff" />
      <rect x="7" y="18" width="46" height="86" rx="14" fill="#10253a" stroke="#cfe8ff" strokeWidth="2.5" strokeDasharray={level === undefined ? '6 5' : undefined} />
      {h > 0 && (
        <g className="yo-liquid">
          <rect x="11" y={100 - h} width="38" height={h} rx={Math.min(9, h / 2)} fill="#7fd8ff" />
          <rect x="11" y={100 - h} width="38" height={Math.min(4, h)} fill="#e8fbff" />
        </g>
      )}
    </svg>
  );
}
