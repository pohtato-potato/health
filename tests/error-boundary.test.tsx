import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ErrorBoundary, RouteFallback } from '../src/ui/ErrorBoundary';

// The tests run without a DOM, so the boundary's own steps are driven by hand.
function boundary(resetKey?: string) {
  const onError = vi.fn();
  const b = new ErrorBoundary({ children: 'kid', fallback: (r) => `fallback:${typeof r}`, resetKey, onError });
  b.setState = (s: unknown) => { b.state = { ...b.state, ...(s as object) }; };
  return { b, onError };
}

describe('the error boundary', () => {
  it('shows its children until one throws, then the fallback', () => {
    const { b, onError } = boundary();
    expect(b.render()).toBe('kid');
    b.state = ErrorBoundary.getDerivedStateFromError();
    expect(b.render()).toBe('fallback:function');
    b.componentDidCatch(new Error('x'));
    expect(onError).toHaveBeenCalledOnce();
  });
  it('Try again (reset) brings the children back', () => {
    const { b } = boundary();
    b.state = ErrorBoundary.getDerivedStateFromError();
    b.reset();
    expect(b.render()).toBe('kid');
  });
  it('a changed resetKey resets; the same key does not', () => {
    const { b } = boundary('a');
    b.state = ErrorBoundary.getDerivedStateFromError();
    b.componentDidUpdate({ ...b.props, resetKey: 'a' });
    expect(b.state.failed).toBe(true);
    b.componentDidUpdate({ ...b.props, resetKey: 'b' });
    expect(b.state.failed).toBe(false);
  });
  it('the route fallback says what happened and offers both ways out', () => {
    const h = renderToStaticMarkup(<RouteFallback reset={() => {}} />);
    expect(h).toContain('This screen hit a problem');
    expect(h).toContain('Try again');
    expect(h).toContain('Back to Today');
  });
});
