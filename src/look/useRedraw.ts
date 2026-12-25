import { useEffect, useState, type RefObject } from 'react';

/**
 * Phones can take a page's graphics away while it is in the background. The number changes when that happens and
 * again when they come back: an effect that depends on it stops drawing, then sets the canvas up afresh.
 */
export function useRedraw(ref: RefObject<HTMLCanvasElement | null>): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    // Without preventDefault the browser never gives the graphics back.
    const lost = (e: Event) => { e.preventDefault(); setN((x) => x + 1); };
    const restored = () => setN((x) => x + 1);
    cv.addEventListener('webglcontextlost', lost);
    cv.addEventListener('webglcontextrestored', restored);
    return () => { cv.removeEventListener('webglcontextlost', lost); cv.removeEventListener('webglcontextrestored', restored); };
  }, []);
  return n;
}
