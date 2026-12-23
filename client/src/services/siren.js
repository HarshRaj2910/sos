/**
 * Zero-dependency Web Audio API emergency siren synthesizer.
 * Note: browsers block autoplay audio until the user interacts once (clicks "Enable Sound").
 */
let audioCtx = null;
let stopTimer = null;
let activeOsc = null;

function ensureContext() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) {
      audioCtx = new Ctx();
    }
  }
  return audioCtx;
}

export function unlockSirenAudio() {
  const ctx = ensureContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return Boolean(ctx);
}

export function stopSiren() {
  if (stopTimer) {
    clearTimeout(stopTimer);
    stopTimer = null;
  }
  if (activeOsc) {
    try {
      activeOsc.stop();
      activeOsc.disconnect();
    } catch {
      // Oscillator may already be stopped
    }
    activeOsc = null;
  }
}

export function playSiren({ durationMs = 4500 } = {}) {
  try {
    const ctx = ensureContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    stopSiren();

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    gain.gain.value = 0.14;

    const now = ctx.currentTime;
    const cycles = Math.max(1, Math.floor(durationMs / 600));
    for (let i = 0; i < cycles; i++) {
      const start = now + i * 0.6;
      osc.frequency.setValueAtTime(660, start);
      osc.frequency.linearRampToValueAtTime(980, start + 0.3);
      osc.frequency.linearRampToValueAtTime(660, start + 0.6);
    }

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    activeOsc = osc;

    stopTimer = setTimeout(() => {
      stopSiren();
    }, durationMs);

    return true;
  } catch {
    return false;
  }
}
