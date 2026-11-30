// Match sound (call 11), all synthesised with Web Audio: a crowd bed, the kick, the net, the whistle, a swell and a groan.
// Nothing here runs at import time: `startMatchSound` must be called from the owner's tap, because browsers block autoplay.
export interface MatchSound {
  level(gain: number, ms?: number): void;
  kick(): void;
  net(): void;
  whistle(n?: number): void;
  /** `rest` is the gain to settle back to (the crowd's own level for the current momentum). */
  swell(rest: number): void;
  groan(rest: number): void;
  /** Stops every node and closes the context. */
  close(): void;
}

export function startMatchSound(): MatchSound | undefined {
  const Ctor: typeof AudioContext | undefined = typeof window === 'undefined' ? undefined : window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return undefined;
  let ac: AudioContext;
  try { ac = new Ctor(); } catch { return undefined; }
  void ac.resume();
  const len = ac.sampleRate * 2, noise = ac.createBuffer(1, len, ac.sampleRate), d = noise.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const live = new Set<AudioScheduledSourceNode>();
  const play = (n: AudioScheduledSourceNode, t: number, stop: number) => {
    live.add(n);
    n.onended = () => live.delete(n);
    n.start(t);
    n.stop(stop);
  };
  const bed = ac.createBufferSource(); bed.buffer = noise; bed.loop = true;
  const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.6;
  const g = ac.createGain(); g.gain.value = 0;
  bed.connect(bp).connect(g).connect(ac.destination);
  bed.start();
  let closed = false;
  const to = (p: AudioParam, v: number, t: number) => p.linearRampToValueAtTime(v, t);
  return {
    level(v, ms = 400) { if (closed) return; const t = ac.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); to(g.gain, v, t + ms / 1000); },
    kick() {
      if (closed) return;
      const t = ac.currentTime, o = ac.createOscillator(), gg = ac.createGain();
      o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
      gg.gain.setValueAtTime(0.5, t); gg.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      o.connect(gg).connect(ac.destination); play(o, t, t + 0.2);
    },
    net() {
      if (closed) return;
      const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), gg = ac.createGain();
      s.buffer = noise; f.type = 'highpass'; f.frequency.value = 1800;
      gg.gain.setValueAtTime(0.35, t); gg.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      s.connect(f).connect(gg).connect(ac.destination); play(s, t, t + 0.4);
    },
    whistle(n = 1) {
      if (closed) return;
      for (let k = 0; k < n; k++) {
        const t = ac.currentTime + k * 0.42, last = k === n - 1;
        const o = ac.createOscillator(), l = ac.createOscillator(), lg = ac.createGain(), gg = ac.createGain();
        o.frequency.value = 2900; l.frequency.value = 28; lg.gain.value = 140;
        l.connect(lg).connect(o.frequency);
        gg.gain.setValueAtTime(0, t); to(gg.gain, 0.12, t + 0.02);
        gg.gain.setValueAtTime(0.12, t + (last ? 0.55 : 0.25)); to(gg.gain, 0, t + (last ? 0.62 : 0.3));
        o.connect(gg).connect(ac.destination); play(o, t, t + 0.7); play(l, t, t + 0.7);
      }
    },
    swell(rest) {
      if (closed) return;
      const t = ac.currentTime;
      g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t);
      to(g.gain, Math.max(rest, 0.55), t + 0.25); bp.frequency.linearRampToValueAtTime(900, t + 0.3);
      to(g.gain, rest, t + 2.2); bp.frequency.linearRampToValueAtTime(520, t + 2.2);
    },
    groan(rest) {
      if (closed) return;
      const t = ac.currentTime;
      g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t);
      bp.frequency.linearRampToValueAtTime(260, t + 0.3); to(g.gain, Math.max(rest, 0.3), t + 0.2);
      to(g.gain, rest, t + 1.6); bp.frequency.linearRampToValueAtTime(520, t + 1.8);
    },
    close() {
      if (closed) return;
      closed = true;
      for (const n of live) { try { n.stop(); } catch { /* already stopped */ } }
      live.clear();
      try { bed.stop(); } catch { /* already stopped */ }
      bed.disconnect(); g.disconnect();
      void ac.close().catch(() => {});
    },
  };
}
