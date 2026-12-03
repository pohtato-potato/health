// Tonight's hero (art-led redesign, spec 5): their ground's painting edge to edge behind the sub-tabs, both crests in its
// night sky, the chance as one big figure in the result inks, the away end glowing with it. One design for every night
// (no drawn poster or split, no player cut-out). A night with no painting yet (a home night before the club has moved to
// its ground) gets a plain night ground in the crest plate's colours: never an empty box, never a later painting.
// Pure view: everything it shows comes in as props, so it renders without the router or the database.
import type { CSSProperties } from 'react';
import type { Result } from '../../football/types';
import { paintingUrl } from '../../ui/Painting';
import { RESULT_INK } from '../../ui/inks';
import { WakeArt } from './WakeArt';

export interface HeroSide {
  name: string;
  /** The crest's svg markup. */
  crest: string;
  /** League position, when both clubs are in the same table. */
  pos?: number;
  /** Last results, oldest first. */
  form?: Result[];
  ink: string;
}

export interface HeroProps {
  us: HeroSide;
  /** Missing when the opponent is drawn on the night. */
  them?: HeroSide;
  /** The fixture as words: "League · Day 19 of 42 · away". */
  where: string;
  /** "Top-of-the-table clash", only when it is one. */
  tag?: string;
  /** Win, draw and loss in 100, and whether it is still a usual night's guess. */
  chance?: { p: [number, number, number]; usual: boolean };
  shine?: boolean;
  /** The painting behind the hero (an id in ART). Without one the plain night ground shows. */
  art?: string;
  /** A painting is coming but its inputs (rings, built stages) are not in yet: the shell shows, no ground yet. */
  artPending?: boolean;
  /** Today's rings, for the "2 of 4 closed" label under a painting that wakes. */
  rings?: { closed: number; of: number };
}

export const ordinal = (n: number) => {
  const t = n % 100, s = t >= 11 && t <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
  return `${n}${s}`;
};

const standing = (s: HeroSide) => [s.pos ? ordinal(s.pos) : undefined, s.form?.length ? s.form.slice(-3).join(' ') : undefined].filter(Boolean).join(' · ');
const chanceWords = (p: [number, number, number]) => `${p[0]}% win, ${p[1]}% draw, ${p[2]}% loss`;
const themName = (them?: HeroSide) => them?.name ?? 'Drawn on the night';

/** How bright the away end glows (0 to 1): a floor so it is always lit, then the win chance. Static. */
export const awayGlow = (winPercent: number) => Math.round((0.18 + (0.62 * Math.min(100, Math.max(0, winPercent))) / 100) * 100) / 100;

function Crest({ s, className }: { s?: HeroSide; className?: string }) {
  return s
    ? <span className={`lth-cr ${className ?? ''}`} dangerouslySetInnerHTML={{ __html: s.crest }} />
    : <span className={`lth-cr lth-unknown ${className ?? ''}`} aria-hidden="true" />;
}

/** The plain night ground: the crest plate's near-black, a static glow of moonlight and the touchline. */
function NightGround() {
  return <div className="lth-nightsky" aria-hidden="true" />;
}

function Side({ s, name, className }: { s?: HeroSide; name: string; className?: string }) {
  return (
    <div className="lth-sd" style={{ ['--g' as string]: s?.ink ?? RESULT_INK.draw }}>
      <Crest s={s} className={className} />
      <b className={`lth-nm${name.length > 12 ? ' long' : ''}`}>{name}</b>
      {s && standing(s) && <small>{standing(s)}</small>}
    </div>
  );
}

export function TonightHero({ us, them, where, tag, chance, shine, art: wanted, artPending, rings }: HeroProps) {
  // An id with no painting behind it is no painting.
  const art = wanted && paintingUrl(wanted) ? wanted : undefined;
  const painted = Boolean(art || artPending);
  // Only paintings that wake carry the rings label.
  const wakes = Boolean(art && /-(r\d|dark|half|full)$/.test(art));
  const [comp, ...rest] = where.split(' · ');
  const label = `${where}: ${us.name} v ${themName(them)}`;
  return (
    <section className="lth-wrap" aria-label={label}>
      <div className={`scene lth-hero ${painted ? 'lth-painted' : 'lth-plain'}`}>
        {art ? <WakeArt id={art} fallback={<NightGround />} /> : painted ? <div className="lth-art" /> : <NightGround />}
        <span className="lth-shade" aria-hidden="true" />
        {chance && <i className="lth-awayend" aria-hidden="true" style={{ ['--glow' as string]: awayGlow(chance.p[0]) } as CSSProperties} />}
        <div className="lth-face">
          <Side s={us} name={us.name} className={shine ? 'mo-shine' : undefined} />
          <div className="lth-vv" aria-hidden="true"><span>v</span></div>
          <Side s={them} name={themName(them)} />
        </div>
        <div className="lth-pbot">
          {tag && <span className="lth-tag">{tag}</span>}
          {wakes && rings ? <small className="lth-lbl">{rings.closed} of {rings.of} closed</small> : artPending && <small className="lth-lbl" aria-hidden="true" style={{ visibility: 'hidden' }}>0 of 4 closed</small>}
          {chance && (
            <div className="lth-pc" role="img" aria-label={chanceWords(chance.p)}>
              <span className="lth-win"><b className="fig lth-big" style={{ color: RESULT_INK.win }}>{chance.p[0]}%</b><span>to win</span></span>
              <span className="lth-split">
                <span style={{ color: RESULT_INK.draw }}><b className="fig">{chance.p[1]}%</b> draw</span>
                <span style={{ color: RESULT_INK.loss }}><b className="fig">{chance.p[2]}%</b> loss</span>
              </span>
            </div>
          )}
          {chance && <p className="lth-cap">{chance.usual ? 'On a usual night' : 'Tonight’s chance, as it stands'}</p>}
          <p className="lth-where">{comp}{rest.length > 0 && <span>{rest.join(' · ')}</span>}</p>
        </div>
      </div>
    </section>
  );
}
