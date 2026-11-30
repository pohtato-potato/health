import { useState, type ReactNode } from 'react';
import { ART } from '../art/manifest';

export function paintingUrl(id: string): string | null {
  const e = Object.prototype.hasOwnProperty.call(ART, id) ? ART[id] : undefined;
  return e ? import.meta.env.BASE_URL + e.src : null;
}

export function Painting({ id, alt = '', className, fallback, eager }: { id: string; alt?: string; className?: string; fallback?: ReactNode; eager?: boolean }): ReactNode {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const entry = Object.prototype.hasOwnProperty.call(ART, id) ? ART[id] : undefined;
  const url = paintingUrl(id);
  if (!entry || !url || failed) return fallback ?? null;
  const cls = ['painting', className, loaded ? 'on' : ''].filter(Boolean).join(' ');
  return (
    <img
      ref={(img) => { if (img && img.complete && img.naturalWidth > 0) setLoaded(true); }}
      className={cls}
      src={url}
      alt={alt}
      width={entry.w}
      height={entry.h}
      loading={eager ? undefined : 'lazy'}
      decoding="async"
      onLoad={() => setLoaded(true)}
      onError={() => setFailed(true)}
    />
  );
}
