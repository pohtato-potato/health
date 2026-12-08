import { clubById } from '../../../../football/data/load';
import { kitOf, kitVars } from '../../../../football/look/colours';
import { MOOD_NAME } from '../../../../football/market/market';
import { CrestPlate } from '../Parts';
import { SponsorMark } from './Window';

const nameOf = (id: string) => { try { return clubById(id).name; } catch { return id; } };

/** The two crests across the table: the other club's colours on the left half, Brabo's on the right. No club found: its name in words, no crest. */
export function TalkTable({ club, who, brand }: { club?: string; who: string; brand?: string }) {
  return (
    <div className="b12-table" style={{ '--a': club ? kitOf(club).k : '#3a3f5c', '--b': kitOf('brabo').k } as React.CSSProperties}>
      <div className="b12-table-side">
        {brand ? <SponsorMark brand={brand} size={84} /> : club ? <CrestPlate id={club} size={84} /> : null}
        <b>{brand ?? (club ? nameOf(club) : who)}</b>
      </div>
      <i className="b12-table-v" aria-hidden="true">v</i>
      <div className="b12-table-side">
        <CrestPlate id="brabo" size={84} />
        <b>Brabo United</b>
      </div>
    </div>
  );
}

/** What was said across the table: the director as his club's crest, and his words. */
export function Said({ club, who, line, brand }: { club?: string; who: string; line: string; brand?: string }) {
  return (
    <section className="b12-said" style={club ? kitVars(club) : undefined} aria-label="What was said">
      {brand ? <SponsorMark brand={brand} size={46} /> : club ? <CrestPlate id={club} size={46} /> : null}
      <div>
        <b>{brand ? `${brand} say` : `${who}’s director`}</b>
        <p>{/^“.*”$/s.test(line) ? line : `“${line}”`}</p>
      </div>
    </section>
  );
}

/** Five steps from Walked out to Keen, the current one filled up to and named in words. */
export function MoodMeter({ mood, who }: { mood: number; who: string }) {
  const at = Math.max(0, Math.min(MOOD_NAME.length - 1, Math.round(mood)));
  return (
    <section className="b12-mood" aria-label="Mood">
      <p className="b12-mood-now">{who}’s mood: <b>{MOOD_NAME[at]}</b></p>
      <ol className="b12-mood-steps">
        {MOOD_NAME.map((name, i) => (
          <li key={name} className={i <= at ? 'b12-on' : undefined} aria-current={i === at ? 'step' : undefined}>
            <i aria-hidden="true" />
            <span>{name}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
