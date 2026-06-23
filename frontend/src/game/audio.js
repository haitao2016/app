// audio.js - Audio management module
// 音频管理模块

export class AudioManager {
  constructor(game) {
    this.game = game;
    this.enabled = true;
    this.volume = 0.5;
    this.sounds = {};
    this.audioContext = null;
  }

  // Initialize audio context (must be called from user interaction)
  init() {
    try {
      this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) {
      console.warn('Audio not supported:', e);
      this.enabled = false;
    }
  }

  // Play a sound effect
  play(name, options = {}) {
    if (!this.enabled || !this.audioContext) return;

    // Generate simple beep for sound effects
    const oscillator = this.audioContext.createOscillator();
    const gainNode = this.audioContext.createGain();

    const config = this.getSoundConfig(name);
    if (!config) return;

    oscillator.type = config.type || 'sine';
    oscillator.frequency.setValueAtTime(config.freq, this.audioContext.currentTime);

    const volume = (options.volume || config.volume || 0.3) * this.volume;
    gainNode.gain.setValueAtTime(volume, this.audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.001, this.audioContext.currentTime + (config.duration || 0.1));

    oscillator.connect(gainNode);
    gainNode.connect(this.audioContext.destination);

    oscillator.start();
    oscillator.stop(this.audioContext.currentTime + (config.duration || 0.1));
  }

  getSoundConfig(name) {
    const SOUNDS = {
      shoot: { type: 'square', freq: 800, duration: 0.05, volume: 0.2 },
      hit: { type: 'sawtooth', freq: 200, duration: 0.1, volume: 0.3 },
      explosion: { type: 'sawtooth', freq: 100, duration: 0.3, volume: 0.4 },
      pickup: { type: 'sine', freq: 1200, duration: 0.1, volume: 0.3 },
      levelup: { type: 'sine', freq: 600, duration: 0.2, volume: 0.3 },
      death: { type: 'sawtooth', freq: 80, duration: 0.5, volume: 0.5 },
      ui_click: { type: 'sine', freq: 1000, duration: 0.05, volume: 0.2 },
    };
    return SOUNDS[name];
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, vol));
  }

  toggle() {
    this.enabled = !this.enabled;
  }
}
