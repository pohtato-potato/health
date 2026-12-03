import { Component, type ReactNode } from 'react';
import { go } from '../router';

interface Props {
  children: ReactNode;
  fallback: (reset: () => void) => ReactNode;
  /** When this changes, the boundary lets go of the error and tries its children again. */
  resetKey?: string | number;
  onError?: (error: unknown) => void;
}
interface State { failed: boolean }

/** Catches a render crash below it so one broken screen cannot blank the whole app. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };
  static getDerivedStateFromError(): State { return { failed: true }; }
  componentDidCatch(error: unknown) { this.props.onError?.(error); }
  componentDidUpdate(prev: Props) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) this.reset();
  }
  reset = () => { this.setState({ failed: false }); };
  render() { return this.state.failed ? this.props.fallback(this.reset) : this.props.children; }
}

/** The fallback for a whole screen. */
export function RouteFallback({ reset }: { reset: () => void }) {
  return (
    <div className="page" role="alert">
      <h1 className="sf">This screen hit a problem</h1>
      <button type="button" className="btn" onClick={reset}>Try again</button>
      <button type="button" className="btn ghost" onClick={() => { reset(); go('/today', undefined, { replace: true }); }}>Back to Today</button>
    </div>
  );
}

/** A whole-screen boundary that resets when the route changes. */
export function RouteBoundary({ path, params, children }: { path: string; params?: URLSearchParams; children: ReactNode }) {
  return <ErrorBoundary resetKey={`${path}?${params?.toString() ?? ''}`} fallback={(reset) => <RouteFallback reset={reset} />}>{children}</ErrorBoundary>;
}
