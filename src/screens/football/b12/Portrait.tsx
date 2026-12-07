import { kitVars } from '../../../football/look/colours';
import { portraitId } from '../../../football/look/portraits';
import { Painting } from '../../../ui/Painting';
import { CrestPlate, Shirt } from './Parts';

/** The shirt in the empty frame, big enough to carry its number at 14 px. */
const SHIRT_SIZE = 112;

/**
 * A person's painting, 4:5, loaded only when it scrolls near (never warmed or preloaded). With none, or if it fails to
 * load, a manager gets his club's crest and a player his shirt, on the club's colour: never a broken image.
 */
export function Portrait({ name, club, manager, num, className }: { name: string; club: string; manager?: boolean; num?: number; className?: string }) {
  const empty = manager ? <CrestPlate id={club} size={84} /> : <Shirt id={club} num={num} size={SHIRT_SIZE} />;
  return (
    <div className={['b12-portrait', className].filter(Boolean).join(' ')} style={kitVars(club)}>
      <Painting id={portraitId(name)} alt={name ? `Portrait of ${name}` : ''} className="b12-portrait-img" fallback={<span className="b12-portrait-empty">{empty}</span>} />
    </div>
  );
}
