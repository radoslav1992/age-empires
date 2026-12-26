import type { Era } from '../game/types';
import { Music } from './Music';

export type Sound = 'click' | 'build' | 'done' | 'coin' | 'supplies' | 'clash' | 'hit' | 'arrow' | 'shot' | 'step' | 'era' | 'quest' | 'error' | 'victory' | 'defeat' | 'shower' | 'sail' | 'bell';

const KEY = 'aoe.muted', MUSIC = 'aoe.music';

/** Every sound is synthesised on demand with the Web Audio API. */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private noise!: AudioBuffer;
  private last = new Map<Sound, number>();
  private chimeStep = 0;
  private chimeAt = 0;
  private music: Music | null = null;
  private age: Era = 0;
  private war = false;
  muted = localStorage.getItem(KEY) === '1';
  /** Whoever had turned the sound off before there was music does not want any. */
  musicOn = (localStorage.getItem(MUSIC) ?? (this.muted ? '0' : '1')) === '1';

  constructor() {
    // Browsers only allow audio after a gesture; iOS may also suspend it later.
    const unlock = () => this.unlock();
    for (const type of ['pointerdown', 'touchend', 'keydown']) window.addEventListener(type, unlock, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => void (document.hidden ? this.ctx?.suspend() : this.ctx?.resume()));
  }

  toggleMusic(): boolean {
    this.musicOn = !this.musicOn;
    localStorage.setItem(MUSIC, this.musicOn ? '1' : '0');
    if (this.musicOn) this.music?.start(0.2);
    else this.music?.stop();
    return this.musicOn;
  }

  /** Picks the music for where the player is. */
  scene(era: Era, war: boolean): void {
    this.age = era;
    this.war = war;
    this.music?.scene(era, war);
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    localStorage.setItem(KEY, this.muted ? '1' : '0');
    if (this.ctx) this.out.gain.setTargetAtTime(this.muted ? 0 : 0.55, this.ctx.currentTime, 0.02);
    return this.muted;
  }

  play(s: Sound): void {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - (this.last.get(s) ?? -1) < 0.035) return;
    this.last.set(s, now);
    this[s](now);
  }

  private unlock(): void {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      const comp = this.ctx.createDynamicsCompressor();
      this.out = this.ctx.createGain();
      this.out.gain.value = this.muted ? 0 : 0.55;
      this.out.connect(comp).connect(this.ctx.destination);
      this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const music = (this.music = new Music(this.ctx, comp, this.noise));
      music.scene(this.age, this.war);
      if (this.musicOn) music.start();
      setInterval(() => { if (this.ctx!.state === 'running') music.tick(); }, 200);
    }
    if (this.ctx.state !== 'running') void this.ctx.resume();
  }

  // --- Voices ----------------------------------------------------------------------

  private tone(t: number, freq: number, dur: number, vol: number, type: OscillatorType = 'sine', to?: number, attack = 0.004): void {
    const c = this.ctx!;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private hiss(t: number, dur: number, vol: number, freq: number, type: BiquadFilterType = 'bandpass', q = 1, to?: number): void {
    const c = this.ctx!;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise;
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.out);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.02);
  }

  private brass(t: number, freq: number, dur: number, vol: number): void {
    const c = this.ctx!;
    const f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(500, t);
    f.frequency.linearRampToValueAtTime(2600, t + 0.08);
    f.frequency.linearRampToValueAtTime(1100, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.04);
    g.gain.setValueAtTime(vol, t + dur * 0.6);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    f.connect(g).connect(this.out);
    for (const d of [-5, 5]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = freq;
      o.detune.value = d;
      o.connect(f);
      o.start(t);
      o.stop(t + dur + 0.02);
    }
  }

  // --- Sounds ----------------------------------------------------------------------

  private click(t: number): void { this.tone(t, 620, 0.05, 0.12, 'triangle', 420); }
  private error(t: number): void { this.tone(t, 190, 0.12, 0.18, 'square', 150); this.tone(t + 0.1, 150, 0.16, 0.18, 'square', 110); }
  private build(t: number): void {
    this.tone(t, 150, 0.2, 0.7, 'sine', 48);
    this.hiss(t, 0.12, 0.35, 900, 'lowpass');
    this.tone(t + 0.13, 230, 0.07, 0.25, 'triangle', 140);
    this.hiss(t + 0.13, 0.05, 0.2, 1800);
  }
  private done(t: number): void { [523, 659, 784].forEach((f, i) => this.tone(t + i * 0.07, f, 0.3, 0.16, 'triangle')); }
  private coin(t: number): void {
    // Rapid harvests climb a pentatonic scale, so a sweep plays a little run.
    this.chimeStep = t - this.chimeAt < 0.6 ? (this.chimeStep + 1) % 10 : 0;
    this.chimeAt = t;
    const f = 988 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19, 21][this.chimeStep] / 12);
    this.tone(t, f, 0.12, 0.16, 'square', f);
    this.tone(t + 0.06, f * 1.5, 0.34, 0.14, 'sine');
    this.tone(t + 0.06, f * 3.01, 0.16, 0.05, 'sine');
  }
  private supplies(t: number): void { this.tone(t, 320, 0.09, 0.3, 'triangle', 200); this.hiss(t, 0.06, 0.2, 1400); this.tone(t + 0.08, 420, 0.1, 0.25, 'triangle', 280); }
  private shower(t: number): void { for (let i = 0; i < 16; i++) { const f = 1200 + Math.random() * 1500; this.tone(t + i * 0.05, f, 0.22, 0.08, 'sine'); this.tone(t + i * 0.05, f * 2.7, 0.09, 0.03, 'sine'); } }
  private clash(t: number): void {
    for (const f of [1310, 2217, 3170, 4423]) this.tone(t, f * (0.96 + Math.random() * 0.08), 0.28, 0.08, 'square', f * 0.97, 0.001);
    this.hiss(t, 0.09, 0.4, 4200, 'highpass');
    this.tone(t, 120, 0.1, 0.35, 'sine', 60);
  }
  private hit(t: number): void { this.tone(t, 170, 0.1, 0.45, 'sine', 70); this.hiss(t, 0.06, 0.25, 1200); }
  private arrow(t: number): void { this.hiss(t, 0.24, 0.3, 3200, 'bandpass', 3, 900); this.tone(t, 260, 0.05, 0.15, 'triangle', 120); }
  private shot(t: number): void { this.hiss(t, 0.05, 0.9, 2600, 'highpass'); this.hiss(t, 0.42, 0.55, 1500, 'lowpass', 1, 180); this.tone(t, 150, 0.2, 0.7, 'sine', 42); this.hiss(t + 0.09, 0.5, 0.09, 700, 'lowpass'); }
  private step(t: number): void { this.hiss(t, 0.05, 0.12, 420, 'lowpass'); }
  private bell(t: number): void { for (const o of [0, 0.24]) for (const [f, v] of [[1175, 0.13], [2820, 0.05], [4110, 0.025]]) this.tone(t + o, f, 0.9, v, 'sine', undefined, 0.002); }
  private sail(t: number): void {
    this.bell(t);
    // The sail fills, then water runs along the hull.
    this.hiss(t + 0.35, 0.16, 0.3, 500, 'lowpass');
    for (const [o, f] of [[0.55, 900], [1.15, 700], [1.8, 800]]) this.hiss(t + o, 0.75, 0.11, f, 'bandpass', 0.8, f * 0.45);
  }
  private quest(t: number): void { [659, 784, 988, 1319].forEach((f, i) => this.tone(t + i * 0.08, f, 0.36, 0.13, 'triangle')); }
  private era(t: number): void {
    const seq: [number, number, number][] = [[0, 262, 0.16], [0.17, 262, 0.1], [0.28, 262, 0.1], [0.4, 392, 0.34], [0.76, 330, 0.18], [0.95, 392, 0.18], [1.15, 523, 1.1]];
    for (const [o, f, d] of seq) { this.brass(t + o, f, d, 0.13); this.brass(t + o, f * 1.5, d, 0.06); }
    this.brass(t + 1.15, 659, 1.1, 0.09);
    for (const o of [0, 0.4, 1.15]) { this.tone(t + o, 98, 0.4, 0.5, 'sine', 55); this.hiss(t + o, 0.2, 0.2, 300, 'lowpass'); }
    this.hiss(t + 1.15, 1.2, 0.12, 7000, 'highpass');
  }
  private victory(t: number): void { [[0, 392], [0.14, 523], [0.28, 659], [0.42, 784]].forEach(([o, f], i) => this.brass(t + o, f, i === 3 ? 0.8 : 0.18, 0.13)); }
  private defeat(t: number): void { [[0, 330], [0.26, 294], [0.52, 220]].forEach(([o, f], i) => this.brass(t + o, f, i === 2 ? 0.9 : 0.28, 0.11)); }
}
