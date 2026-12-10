export class GameSound {
  constructor() {
    this.muted = false;
    try { this.muted = localStorage.getItem('starbox-muted') === 'true'; } catch { /* Keep audio optional. */ }
  }

  unlock() {
    if (this.muted) return;
    const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Context) return;
    try {
      this.context ??= new Context();
      if (this.context.state === 'suspended') this.context.resume().catch(() => {});
    } catch { /* Browsers may deny audio until another user gesture. */ }
  }

  toggle() {
    this.muted = !this.muted;
    try { localStorage.setItem('starbox-muted', String(this.muted)); } catch { /* Optional preference. */ }
    this.unlock();
    return this.muted;
  }

  play(kind) {
    if (this.muted || this.context?.state !== 'running') return;
    const tones = { place: [440, 660], activate: [660, 990], reject: [220, 130], rotate: [520, 740], group: [330, 880] };
    const frequencies = tones[kind];
    if (!frequencies) return;
    const context = this.context;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const time = context.currentTime;
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(frequencies[0], time);
    oscillator.frequency.exponentialRampToValueAtTime(frequencies[1], time + 0.13);
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(0.045, time + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.17);
    oscillator.connect(gain).connect(context.destination);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    oscillator.start(time);
    oscillator.stop(time + 0.18);
  }
}

export const sound = new GameSound();
