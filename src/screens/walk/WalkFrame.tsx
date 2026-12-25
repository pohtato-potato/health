import type { CSSProperties, ReactNode } from 'react';
import type { AuroraTint } from '../../walk/page';
import './map/walk-map.css';
import './map/walk-pages.css';

/** The shell of a Walk page behind the map: the same dark ground, letters and buttons, with the light of the region or route. */
export function WalkFrame({ tint, className = '', style, children, as: Tag = 'div' }: { tint: AuroraTint; className?: string; style?: CSSProperties; children: ReactNode; as?: 'div' | 'main' }) {
  const glow = tint['--lv-a'];
  // The tint goes in as a custom property, so a worn theme's own light (kit.css, :root[data-themed]) still wins.
  const light = { '--walk-glow': glow } as CSSProperties;
  return (
    <Tag className={`page wkp walk3 walk${className ? ` ${className}` : ''}`} style={{ ...light, ...style }}>
      {children}
    </Tag>
  );
}
