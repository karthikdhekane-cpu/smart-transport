/**
 * SOS Emergency Alarm — Web Audio API
 * Generates a realistic emergency siren programmatically.
 * No external audio files required.
 */

let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let oscillators: OscillatorNode[] = [];
let lfoNode: OscillatorNode | null = null;
let lfoGain: GainNode | null = null;
let isPlaying = false;
let cleanupTimer: ReturnType<typeof setTimeout> | null = null;

function getCtx(): AudioContext {
  if (!audioCtx || audioCtx.state === 'closed') {
    audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
  }
  return audioCtx;
}

/** Prime the browser audio context in a real pointer/key gesture, without audio. */
export function prepareSosAudio(): void {
  if (typeof window === 'undefined') return;
  try {
    const ctx = getCtx();
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
  } catch { /* Audio is optional; incident reporting must remain available. */ }
}

export function startSosAlarm(volume = 0.85): void {
  if (isPlaying || typeof window === "undefined") return;
  const ctx = getCtx();
  isPlaying = true;
  if (ctx.state === 'suspended') void ctx.resume().catch(() => stopSosAlarm());

  masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0, ctx.currentTime);
  masterGain.gain.linearRampToValueAtTime(volume, ctx.currentTime + 0.15);
  masterGain.connect(ctx.destination);

  // LFO for siren sweep effect
  lfoNode = ctx.createOscillator();
  lfoGain = ctx.createGain();
  lfoNode.type = 'sine';
  lfoNode.frequency.value = 0.9; // sweep rate
  lfoGain.gain.value = 180;      // sweep depth in Hz
  lfoNode.connect(lfoGain);

  // Primary siren tone
  const osc1 = ctx.createOscillator();
  osc1.type = 'sawtooth';
  osc1.frequency.value = 880;
  lfoGain.connect(osc1.frequency);

  // Harmonic layer
  const osc2 = ctx.createOscillator();
  osc2.type = 'square';
  osc2.frequency.value = 660;
  lfoGain.connect(osc2.frequency);

  // Blend gain
  const blend1 = ctx.createGain();
  blend1.gain.value = 0.55;
  const blend2 = ctx.createGain();
  blend2.gain.value = 0.25;

  // Distortion for urgency
  const waveshaper = ctx.createWaveShaper();
  const curve = makeDistortionCurve(60);
  // Type assertion for compatibility
  (waveshaper as any).curve = curve;
  waveshaper.oversample = '4x';

  osc1.connect(blend1);
  osc2.connect(blend2);
  blend1.connect(waveshaper);
  blend2.connect(waveshaper);
  waveshaper.connect(masterGain);

  // Pulse amplitude modulation (beep pattern)
  const pulseOsc = ctx.createOscillator();
  pulseOsc.type = 'square';
  pulseOsc.frequency.value = 3.5; // 3.5 pulses/sec
  const pulseGain = ctx.createGain();
  pulseGain.gain.value = 0.3;
  pulseOsc.connect(pulseGain);
  pulseGain.connect(masterGain.gain);

  lfoNode.start();
  osc1.start();
  osc2.start();
  pulseOsc.start();

  oscillators = [osc1, osc2, pulseOsc];


}

export function stopSosAlarm(): void {
  if (!isPlaying || !audioCtx || !masterGain || cleanupTimer) return;

  const ctx = audioCtx;
  const gain = masterGain;

  // Smooth fade out
  gain.gain.cancelScheduledValues(ctx.currentTime);
  gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime);
  gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.3);

  cleanupTimer = setTimeout(() => {
    oscillators.forEach(o => { try { o.stop(); } catch {} try { o.disconnect(); } catch {} });
    try { lfoNode?.stop(); } catch {}
    try { lfoNode?.disconnect(); } catch {}
    lfoGain?.disconnect();
    gain.disconnect();
    oscillators = [];
    lfoNode = null;
    lfoGain = null;
    masterGain = null;
    isPlaying = false;
    cleanupTimer = null;
  }, 350);
}

export function isSosPlaying(): boolean {
  return isPlaying;
}

function makeDistortionCurve(amount: number) {
  const n = 256;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((Math.PI + amount) * x) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}

/** Vibrate device if supported */
export function triggerVibration(): void {
  if ('vibrate' in navigator) {
    navigator.vibrate([300, 100, 300, 100, 500, 200, 300, 100, 300]);
  }
}
