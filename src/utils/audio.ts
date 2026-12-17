let bgmCtx: AudioContext | null = null;
let bgmMasterGain: GainNode | null = null;
let bgmTimer: number | null = null;
let bgmActive = false;
const activeSfxContexts = new Set<AudioContext>();
const bgmStateListeners = new Set<(playing: boolean) => void>();

function notifyBgmListeners(): void {
  bgmStateListeners.forEach((cb) => {
    try {
      cb(bgmActive);
    } catch {
      // Ignore listener errors
    }
  });
}

export function subscribeBgmState(listener: (playing: boolean) => void): () => void {
  bgmStateListeners.add(listener);
  return () => {
    bgmStateListeners.delete(listener);
  };
}

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

export type SfxKind = 'rest' | 'penalty' | 'click' | 'levelup' | 'boss_hit' | 'boss_clear';

export function playSystemSfx(kind: SfxKind, muted: boolean): void {
  if (muted) return;
  if (typeof document !== 'undefined' && document.hidden) return;
  const Ctx = getAudioContextConstructor();
  if (!Ctx) return;

  try {
    const ctx = new Ctx();
    activeSfxContexts.add(ctx);
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const patternMap: Record<SfxKind, { notes: number[]; wave: OscillatorType; vol: number; step: number }> = {
      rest: { notes: [880, 1174.66, 1567.98], wave: 'square', vol: 0.42, step: 0.095 },
      penalty: { notes: [392, 329.63, 261.63, 196], wave: 'sawtooth', vol: 0.35, step: 0.11 },
      click: { notes: [660, 880], wave: 'triangle', vol: 0.18, step: 0.05 },
      levelup: { notes: [523.25, 659.25, 783.99, 1046.5], wave: 'triangle', vol: 0.36, step: 0.085 },
      boss_hit: { notes: [164.81, 220, 110], wave: 'sawtooth', vol: 0.32, step: 0.06 },
      boss_clear: { notes: [440, 554.37, 659.25, 880, 1108.73], wave: 'triangle', vol: 0.38, step: 0.08 }
    };

    const cfg = patternMap[kind];
    cfg.notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime + i * cfg.step;
      const dur = i === cfg.notes.length - 1 ? 0.22 : cfg.step * 0.9;

      osc.type = cfg.wave;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(cfg.vol, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    });

    window.setTimeout(() => {
      activeSfxContexts.delete(ctx);
      if (ctx.state !== 'closed') {
        ctx.close().catch(() => {});
      }
    }, 1000);
  } catch {
    // Ignore audio context autoplay errors silently
  }
}

export function stopSystemBgm(): void {
  bgmActive = false;
  if (bgmTimer !== null) {
    window.clearInterval(bgmTimer);
    bgmTimer = null;
  }
  if (bgmCtx) {
    const ctxToClose = bgmCtx;
    bgmCtx = null;
    if (ctxToClose.state === 'running') {
      ctxToClose.suspend().catch(() => {});
    }
    if (ctxToClose.state !== 'closed') {
      ctxToClose.close().catch(() => {});
    }
  }
  bgmMasterGain = null;
  notifyBgmListeners();
}

export function pauseAllAudioForBackground(): void {
  stopSystemBgm();
  activeSfxContexts.forEach((ctx) => {
    try {
      if (ctx.state === 'running') {
        ctx.suspend().catch(() => {});
      }
      if (ctx.state !== 'closed') {
        ctx.close().catch(() => {});
      }
    } catch {
      // Ignore cleanup errors
    }
  });
  activeSfxContexts.clear();
}

export function isBgmPlaying(): boolean {
  return bgmActive;
}

export function startSystemBgm(muted: boolean): boolean {
  if (muted) {
    stopSystemBgm();
    return false;
  }
  const Ctx = getAudioContextConstructor();
  if (!Ctx) return false;

  stopSystemBgm();

  try {
    bgmCtx = new Ctx();
    if (bgmCtx.state === 'suspended') {
      bgmCtx.resume().catch(() => {});
    }
    bgmMasterGain = bgmCtx.createGain();
    bgmMasterGain.gain.value = 0.16;
    bgmMasterGain.connect(bgmCtx.destination);

    bgmActive = true;
    notifyBgmListeners();
    const bassNotes = [55, 65.41, 73.42, 82.41];
    const leadNotes = [220, 261.63, 293.66, 329.63, 392.0, 329.63];
    let step = 0;

    const pulse = () => {
      if (!bgmActive || !bgmCtx || !bgmMasterGain) return;
      if (typeof document !== 'undefined' && document.hidden) {
        pauseAllAudioForBackground();
        return;
      }
      const now = bgmCtx.currentTime;

      const bassOsc = bgmCtx.createOscillator();
      const bassGain = bgmCtx.createGain();
      bassOsc.type = 'triangle';
      bassOsc.frequency.value = bassNotes[step % bassNotes.length];
      bassGain.gain.setValueAtTime(0.55, now);
      bassGain.gain.exponentialRampToValueAtTime(0.01, now + 1.3);
      bassOsc.connect(bassGain);
      bassGain.connect(bgmMasterGain);
      bassOsc.start(now);
      bassOsc.stop(now + 1.35);

      const leadOsc = bgmCtx.createOscillator();
      const leadGain = bgmCtx.createGain();
      leadOsc.type = 'sine';
      leadOsc.frequency.value = leadNotes[step % leadNotes.length];
      leadGain.gain.setValueAtTime(0.32, now);
      leadGain.gain.exponentialRampToValueAtTime(0.01, now + 1.15);
      leadOsc.connect(leadGain);
      leadGain.connect(bgmMasterGain);
      leadOsc.start(now);
      leadOsc.stop(now + 1.2);

      step += 1;
    };

    pulse();
    bgmTimer = window.setInterval(pulse, 1350);
    return true;
  } catch {
    stopSystemBgm();
    return false;
  }
}
