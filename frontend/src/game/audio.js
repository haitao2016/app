// 星海征途 - Web Audio API 自合成音效 + 程序化 BGM
// 无需任何外部音频资源,纯 OscillatorNode + GainNode 合成

let ctx = null;
let masterGain = null;
let bgmNodes = null;
let muted = false;

const ensureCtx = () => {
  if (ctx) return ctx;
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
    masterGain = ctx.createGain();
    masterGain.gain.value = muted ? 0 : 0.5;
    masterGain.connect(ctx.destination);
  } catch { return null; }
  return ctx;
};

export const isMuted = () => muted;

export const setMuted = (m) => {
  muted = !!m;
  if (masterGain) masterGain.gain.setValueAtTime(muted ? 0 : 0.5, ctx.currentTime);
};

const beep = (freq, dur = 0.08, type = 'sine', vol = 0.3, slideTo = null) => {
  const c = ensureCtx();
  if (!c) return;
  const now = c.currentTime;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
  }
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(vol, now + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(g);
  g.connect(masterGain);
  osc.start(now);
  osc.stop(now + dur + 0.02);
};

const noiseBurst = (dur = 0.15, vol = 0.25, hp = 600) => {
  const c = ensureCtx();
  if (!c) return;
  const now = c.currentTime;
  const buf = c.createBuffer(1, c.sampleRate * dur, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  }
  const src = c.createBufferSource();
  src.buffer = buf;
  const filter = c.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = hp;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(masterGain);
  src.start(now);
};

// Sound effects
export const sfxFire     = () => beep(880, 0.05, 'square', 0.10, 600);
export const sfxHit      = () => beep(220, 0.08, 'sawtooth', 0.18, 100);
export const sfxExplode  = () => { noiseBurst(0.25, 0.3, 200); beep(80, 0.3, 'sine', 0.2, 30); };
export const sfxPickup   = () => beep(1200, 0.1, 'triangle', 0.15, 1800);
export const sfxHijack   = () => { beep(180, 0.4, 'sawtooth', 0.2, 1400); setTimeout(() => beep(900, 0.15, 'sine', 0.15, 1800), 200); };
export const sfxLevelUp  = () => { beep(523, 0.1, 'triangle', 0.2); setTimeout(() => beep(659, 0.1, 'triangle', 0.2), 100); setTimeout(() => beep(784, 0.18, 'triangle', 0.25), 200); };
export const sfxClick    = () => beep(720, 0.04, 'sine', 0.1);
export const sfxBossSpawn= () => { beep(60, 0.6, 'sawtooth', 0.3, 110); noiseBurst(0.5, 0.2, 80); };
export const sfxRelay    = () => { beep(440, 0.15, 'sine', 0.18); setTimeout(() => beep(660, 0.2, 'sine', 0.2), 100); };
export const sfxClone    = () => { beep(880, 0.05, 'square', 0.15); setTimeout(() => beep(1320, 0.08, 'square', 0.18), 50); };
export const sfxDeath    = () => { beep(330, 0.5, 'sawtooth', 0.3, 50); noiseBurst(0.6, 0.3, 100); };
export const sfxVictory  = () => {
  const notes = [523, 659, 784, 1047];
  notes.forEach((f, i) => setTimeout(() => beep(f, 0.2, 'triangle', 0.25), i * 120));
};

// BGM: layered drone with slow LFO
export const startBGM = () => {
  const c = ensureCtx();
  if (!c || bgmNodes) return;
  const now = c.currentTime;
  const masterBgm = c.createGain();
  masterBgm.gain.value = 0.08;
  masterBgm.connect(masterGain);

  // Bass drone
  const bass = c.createOscillator();
  bass.type = 'sine';
  bass.frequency.value = 55;
  // Pad
  const pad = c.createOscillator();
  pad.type = 'sawtooth';
  pad.frequency.value = 110;
  const padFilter = c.createBiquadFilter();
  padFilter.type = 'lowpass';
  padFilter.frequency.value = 400;
  const padGain = c.createGain();
  padGain.gain.value = 0.25;

  // High shimmer
  const shimmer = c.createOscillator();
  shimmer.type = 'triangle';
  shimmer.frequency.value = 660;
  const shimmerGain = c.createGain();
  shimmerGain.gain.value = 0.06;

  // LFO on shimmer freq
  const lfo = c.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.value = 0.18;
  const lfoGain = c.createGain();
  lfoGain.gain.value = 80;
  lfo.connect(lfoGain);
  lfoGain.connect(shimmer.frequency);

  bass.connect(masterBgm);
  pad.connect(padFilter);
  padFilter.connect(padGain);
  padGain.connect(masterBgm);
  shimmer.connect(shimmerGain);
  shimmerGain.connect(masterBgm);

  bass.start(now);
  pad.start(now);
  shimmer.start(now);
  lfo.start(now);

  bgmNodes = { bass, pad, shimmer, lfo, masterBgm };
};

export const stopBGM = () => {
  if (!bgmNodes || !ctx) return;
  try {
    bgmNodes.bass.stop();
    bgmNodes.pad.stop();
    bgmNodes.shimmer.stop();
    bgmNodes.lfo.stop();
  } catch { /* noop */ }
  bgmNodes = null;
};

// Resume on user gesture (autoplay policy)
export const resumeAudio = () => {
  const c = ensureCtx();
  if (c && c.state === 'suspended') c.resume();
};
