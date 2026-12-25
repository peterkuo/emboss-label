'use strict';

// Synthesized mechanical foley for the rotary embossing label maker.
// Zero external audio files. Zero silent keep-alive oscillators.
(() => {
  let ctx = null;
  let noiseBuf = null;
  let enabled = true;
  let lastClickAt = 0;

  function ensureContext() {
    if (!enabled) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) {
      try {
        ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (!noiseBuf) {
      const len = Math.floor(ctx.sampleRate * 0.12);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let seed = 0x5f3759df;
      for (let i = 0; i < len; i++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        data[i] = (seed / 0xffffffff) * 2 - 1;
      }
    }
    return ctx;
  }

  function burstNoise(c, now, startOffset, duration, filterType, freq, q, gainPeak, endFreq) {
    const source = c.createBufferSource();
    source.buffer = noiseBuf;
    const filter = c.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, now + startOffset);
    filter.frequency.setValueAtTime(freq, now + startOffset);
    if (endFreq && endFreq !== freq) {
      filter.frequency.exponentialRampToValueAtTime(endFreq, now + startOffset + duration);
    }
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, now + startOffset);
    g.gain.linearRampToValueAtTime(gainPeak, now + startOffset + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
    source.connect(filter);
    filter.connect(g);
    g.connect(c.destination);
    source.start(now + startOffset);
    source.stop(now + startOffset + duration + 0.01);
  }

  function tonePop(c, now, startOffset, duration, freqStart, freqEnd, gainPeak, type = 'triangle') {
    const osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now + startOffset);
    if (freqEnd && freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(freqEnd, now + startOffset + duration);
    }
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, now + startOffset);
    g.gain.linearRampToValueAtTime(gainPeak, now + startOffset + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(now + startOffset);
    osc.stop(now + startOffset + duration + 0.015);
  }

  // Crisp ratchet detent "ka" when turning the wheel slot by slot
  function click(pitchJitter = 0) {
    const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowPerf - lastClickAt < 26) return;
    lastClickAt = nowPerf;
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    const p = 1 + (pitchJitter || (Math.random() - 0.5) * 0.08);
    burstNoise(c, now, 0, 0.014, 'bandpass', 2700 * p, 4.2, 0.16);
    tonePop(c, now, 0, 0.012, 1180 * p, 520 * p, 0.06, 'square');
  }

  // Heavy lever emboss punch + vinyl stress snap + spring return tick
  function stamp() {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    tonePop(c, now, 0, 0.052, 175, 58, 0.24, 'triangle');
    burstNoise(c, now, 0, 0.022, 'bandpass', 1550, 1.8, 0.26, 650);
    burstNoise(c, now, 0.008, 0.015, 'highpass', 3400, 1.2, 0.11);
    // Subtle return spring click
    tonePop(c, now, 0.065, 0.016, 860, 420, 0.045, 'triangle');
    burstNoise(c, now, 0.065, 0.01, 'bandpass', 2200, 3.0, 0.06);
  }

  // Crisp metal blade shear "ka-cha!" + hollow plastic lever snap
  function cut() {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    burstNoise(c, now, 0, 0.048, 'highpass', 2900, 1.4, 0.26, 6200);
    burstNoise(c, now, 0.024, 0.036, 'bandpass', 4200, 2.8, 0.28, 1900);
    tonePop(c, now, 0.026, 0.048, 290, 82, 0.22, 'sawtooth');
    tonePop(c, now, 0.095, 0.032, 195, 96, 0.12, 'triangle');
  }

  // Soft advance / backspace feed tick
  function feed(reverse = false) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    const f = reverse ? 1320 : 1780;
    burstNoise(c, now, 0, 0.016, 'bandpass', f, 3.2, 0.11);
    tonePop(c, now, 0, 0.018, reverse ? 480 : 620, reverse ? 290 : 380, 0.05, 'triangle');
  }

  function setEnabled(flag) {
    enabled = Boolean(flag);
    if (!enabled && ctx && ctx.state === 'running') {
      ctx.suspend().catch(() => {});
    }
  }

  function suspend() {
    if (ctx && ctx.state === 'running') {
      ctx.suspend().catch(() => {});
    }
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') suspend();
    });
  }

  if (typeof window !== 'undefined') {
    window.EmbossSound = { click, stamp, cut, feed, setEnabled, suspend };
  }
  if (typeof module !== 'undefined') {
    module.exports = { click, stamp, cut, feed, setEnabled, suspend };
  }
})();
