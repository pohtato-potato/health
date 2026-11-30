import { Painting } from '../../ui/Painting';

const PLATES = ['walk-plains-day', 'walk-plains-night'];

export function ArtCheck() {
  return (
    <div className="page art-check">
      <style>{'.art-check img{width:100%;height:auto;display:block}'}</style>
      <h1>Art check</h1>
      {PLATES.map((id) => (
        <figure key={id} style={{ margin: '0 0 16px' }}>
          <Painting id={id} alt={id} />
          <figcaption style={{ fontSize: 12 }}>{id}</figcaption>
        </figure>
      ))}
      <figure style={{ margin: 0 }}>
        <Painting
          id="missing-on-purpose"
          fallback={
            <svg viewBox="0 0 200 60" width="100%" role="img" aria-label="fallback">
              <rect x="1" y="1" width="198" height="58" fill="none" stroke="currentColor" />
              <text x="100" y="35" textAnchor="middle" fontSize="14" fill="currentColor">fallback</text>
            </svg>
          }
        />
        <figcaption style={{ fontSize: 12 }}>missing-on-purpose</figcaption>
      </figure>
    </div>
  );
}
