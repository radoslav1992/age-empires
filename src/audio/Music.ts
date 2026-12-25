import type { Era } from '../game/types';

/** A note of a tune: when it starts and how long it lasts, both in beats, and its step on the scale. */
interface Note { at: number; long: number; step: number }
interface Bar { chord: number; tune?: Note[]; second?: boolean; arp?: boolean; pad?: boolean; drums?: number; last?: boolean }
type Reed = 'bone' | 'aulos' | 'recorder';
interface Style {
  bpm: number;
  /** Beats in a bar, and the steps of the scale that make a chord. */
  beats: number; root: number; scale: number[]; triad: number[];
  /** Chords by scale step, one a bar, for the two halves of a piece. */
  verse: number[][]; bridge: number[][];
  rhythms: number[][];
  reed: Reed; pluck: 'log' | 'lyre' | 'harp' | 'lute';
  /** Chord notes to pluck on each half beat. A dot rests. */
  arp: string[];
  /** One sign for each half beat: Boom, tap, rattle. */
  drums: string[];
}

const DORIAN = [0, 2, 3, 5, 7, 9, 10], AEOLIAN = [0, 2, 3, 5, 7, 8, 10], IONIAN = [0, 2, 4, 5, 7, 9, 11];

const STYLES: Record<Era, Style> = {
  // Bone flute, log drum and rattle on five notes.
  0: {
    bpm: 76, beats: 4, root: 55, scale: [0, 2, 4, 7, 9], triad: [0, 2, 3], verse: [[0, 0, 4, 0], [0, 3, 4, 0], [0, 4, 3, 0]], bridge: [[3, 3, 4, 3], [4, 4, 0, 3]],
    rhythms: [[2, 1, 1], [1.5, 0.5, 2], [1, 1, 2], [3, 1], [0.5, 0.5, 1, 2]], reed: 'bone', pluck: 'log', arp: ['0.2.3.2.', '0..23.2.', '0.3.2..3'], drums: ['B..t..t.', 'B.rtB.t.', 'B.rtBrtr'],
  },
  // Lyre and double pipe.
  1: {
    bpm: 84, beats: 4, root: 50, scale: DORIAN, triad: [0, 2, 4], verse: [[0, 6, 3, 0], [0, 3, 6, 0], [0, 2, 6, 0]], bridge: [[3, 0, 6, 4], [2, 3, 0, 6]],
    rhythms: [[1, 1, 1, 1], [1.5, 0.5, 1, 1], [2, 1, 1], [1, 0.5, 0.5, 2], [1, 2, 1]], reed: 'aulos', pluck: 'lyre', arp: ['01232123', '0.232.12', '01.23.21'], drums: ['B.....t.', 'B..tB.t.', 'B.ttB.tr'],
  },
  // Harp, recorder and a drone, in a rocking six.
  2: {
    bpm: 168, beats: 6, root: 52, scale: AEOLIAN, triad: [0, 2, 4], verse: [[0, 6, 5, 0], [0, 2, 6, 0], [0, 5, 6, 0]], bridge: [[2, 6, 0, 4], [5, 2, 6, 4]],
    rhythms: [[3, 2, 1], [2, 1, 2, 1], [2, 1, 1, 1, 1], [3, 3], [1, 1, 1, 3]], reed: 'recorder', pluck: 'harp', arp: ['0.1.2.3.2.1.', '0...2.3...2.', '0.2.3.2.1.2.'], drums: ['B.....t.....', 'B...t.B...t.', 'B...t.B.t.r.'],
  },
  // Lute and viols dancing a galliard.
  3: {
    bpm: 104, beats: 3, root: 55, scale: IONIAN, triad: [0, 2, 4], verse: [[0, 3, 4, 0], [0, 4, 5, 0], [0, 5, 3, 0]], bridge: [[5, 4, 3, 4], [3, 0, 1, 4]],
    rhythms: [[1, 1, 1], [1.5, 0.5, 1], [2, 1], [1, 0.5, 0.5, 1], [0.5, 0.5, 0.5, 0.5, 1]], reed: 'recorder', pluck: 'lute', arp: ['0.2.3.', '012321', '0.1232'], drums: ['B.....', 'B.t.t.', 'B.trtr'],
  },
};
/** Drums, a low drone and a figure that will not sit still. */
const WAR: Pick<Style, 'beats' | 'scale' | 'triad' | 'verse' | 'arp' | 'drums'> = { beats: 4, scale: DORIAN, triad: [0, 2, 4], verse: [[0, 0, 6, 0], [0, 5, 6, 0]], arp: ['0.0.10.2', '00.0.0.1'], drums: ['B.tBt.B.', 'BttBtrBt'] };

const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/**
 * Plays music that is made up on the spot: every piece gets a tune of its own, built from a motif that comes back, so it can be hummed.
 * Between two pieces there is a while of quiet.
 */
export class Music {
  private era: Era = 0;
  private war = false;
  private playing = false;
  private bars: Bar[] = [];
  private arp = '';
  private next = 0;
  private bus!: GainNode;
  private out: GainNode;
  private room: ConvolverNode;
  private strings = new Map<string, AudioBuffer>();
  private waves: Record<Reed, PeriodicWave>;

  constructor(private ctx: BaseAudioContext, to: AudioNode, private noise: AudioBuffer) {
    this.out = ctx.createGain();
    this.out.gain.value = 0.28;
    this.out.connect(to);
    // A stone hall: noise that dies away.
    const n = Math.floor(ctx.sampleRate * 1.9), hall = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = hall.getChannelData(c); let low = 0; for (let i = 0; i < n; i++) d[i] = low += (Math.random() * 2 - 1 - low) * (0.65 - 0.5 * (i / n)); for (let i = 0; i < n; i++) d[i] *= (1 - i / n) ** 3.2; }
    this.room = ctx.createConvolver();
    this.room.buffer = hall;
    const wet = ctx.createGain();
    wet.gain.value = 0.5;
    this.room.connect(wet).connect(this.out);
    const wave = (h: number[]) => ctx.createPeriodicWave(new Float32Array(h.length + 1), new Float32Array([0, ...h]));
    this.waves = { bone: wave([1, 0.1, 0.05, 0.01]), recorder: wave([1, 0.05, 0.22, 0.02, 0.05]), aulos: wave([1, 0.6, 0.5, 0.35, 0.22, 0.14, 0.09, 0.05]) };
  }

  /** Changes to the music of an age, or of a battle. */
  scene(era: Era, war: boolean): void {
    if (era === this.era && war === this.war) return;
    this.era = era;
    this.war = war;
    if (this.playing) { this.stop(war ? 0.4 : 1.5); this.start(war ? 0.3 : 2); }
  }

  start(delay = 1.5): void {
    this.playing = true;
    this.bars = [];
    this.next = this.ctx.currentTime + delay;
    this.bus = this.ctx.createGain();
    this.bus.connect(this.out);
    this.bus.connect(this.room);
  }

  stop(fade = 0.6): void {
    if (!this.playing) return;
    this.playing = false;
    const { bus } = this, t = this.ctx.currentTime;
    bus.gain.setValueAtTime(1, t);
    bus.gain.linearRampToValueAtTime(0, t + fade);
    setTimeout(() => bus.disconnect(), fade * 1000 + 200);
  }

  /** Call often. Writes the next bar shortly before it is due. */
  tick(now = this.ctx.currentTime): void {
    if (!this.playing || now < this.next - 0.5) return;
    // The computer slept, or the page was in the background.
    if (now > this.next + 0.2) this.next = now + 0.1;
    if (!this.bars.length) {
      this.bars = this.war ? this.march() : this.compose();
      this.arp = pick(this.style.arp);
    }
    const bar = this.bars.shift()!, { beats, bpm } = this.style;
    this.play(bar, this.next, 60 / bpm);
    this.next += (beats * 60) / bpm;
    if (!this.bars.length && !this.war) this.next += 9 + Math.random() * 14;
  }

  private get style(): Style {
    const s = STYLES[this.era];
    return this.war ? { ...s, ...WAR, bpm: 112, root: 50 } : s;
  }

  // --- Composing -------------------------------------------------------------------

  private compose(): Bar[] {
    const s = this.style, verse = pick(s.verse), bridge = pick(s.bridge);
    const a = this.phrase(verse, s.scale.length, 0), b = this.phrase(bridge, s.scale.length + 2, s.triad[2]);
    const part = (chords: number[], tune: Note[][], more: Partial<Bar>): Bar[] => chords.map((chord, i) => ({ chord, tune: tune[i], arp: true, ...more }));
    const alone = (n: number, more: Partial<Bar>): Bar[] => Array.from({ length: n }, (_, i) => ({ chord: verse[i], arp: true, ...more }));
    return [
      ...alone(2, {}),
      ...part(verse, a, { drums: 1 }), ...part(verse, this.vary(a), { drums: 1, pad: true }),
      ...part(bridge, b, { drums: 2, pad: true }), ...part(verse, a, { drums: 2, pad: true, second: true }),
      ...alone(4, { drums: 3 }),
      ...part(bridge, this.vary(b), { drums: 2, pad: true }), ...part(verse, this.vary(a), { drums: 1, pad: true, second: true }),
      { chord: 0, pad: true, last: true },
    ];
  }

  private march(): Bar[] {
    return pick(WAR.verse).flatMap((chord, i) => [{ chord, arp: true, pad: true, drums: 2 + (i % 2) }]);
  }

  /** Four bars. The first bar's motif returns in the second on another chord, the third answers it, the fourth comes to rest `end` steps above the root. */
  private phrase(chords: number[], from: number, end: number): Note[][] {
    const { rhythms, scale, triad, beats } = this.style, n = scale.length;
    const motif = pick(rhythms), answer = pick(rhythms.filter((r) => r !== motif));
    const moves = motif.map(() => pick([-1, 1, 1, -1, 2, -2, 0])), back = answer.map(() => pick([-1, -1, 1, -2]));
    const near = (step: number, chord: number) => {
      let best = step, gap = 99;
      for (let o = -n; o <= 3 * n; o += n) for (const t of triad) { const d = Math.abs(chord + t + o - step); if (d < gap) { gap = d; best = chord + t + o; } }
      return best;
    };
    let step = from + pick([0, 1, 2]);
    const bar = (rhythm: number[], turns: number[], chord: number): Note[] => {
      let at = 0;
      return rhythm.map((long, i) => {
        // Strong beats and long notes belong to the chord. The others walk between them.
        if (i) step += turns[i];
        if (!i || long >= beats / 2) step = near(step, chord);
        if (step > from + n + 1) step -= 3; else if (step < from - 3) step += 3;
        const note = { at, long, step };
        at += long;
        return note;
      });
    };
    const out = [bar(motif, moves, chords[0]), bar(motif, moves, chords[1]), bar(answer, back, chords[2])];
    const home = Math.round((step - end) / n) * n + end, lead = step === home ? 1 : Math.sign(step - home);
    out.push([{ at: 0, long: beats / 3, step: home + lead }, { at: beats / 3, long: beats * 0.62, step: home }]);
    return out;
  }

  /** The same tune with a few passing notes. */
  private vary(tune: Note[][]): Note[][] {
    return tune.map((bar, i) => bar.flatMap((n, j) => {
      const then = bar[j + 1];
      if (i === 3 || !then || n.long < 1 || Math.random() < 0.55) return [n];
      const between = Math.abs(then.step - n.step) === 2 ? (then.step + n.step) / 2 : n.step + pick([1, -1]);
      return [{ ...n, long: n.long / 2 }, { at: n.at + n.long / 2, long: n.long / 2, step: between }];
    }));
  }

  // --- Playing ---------------------------------------------------------------------

  private play(b: Bar, t: number, beat: number): void {
    const s = this.style, n = s.scale.length;
    const midi = (step: number) => s.root + s.scale[((step % n) + n) % n] + 12 * Math.floor(step / n);
    const chord = [...s.triad, n].map((d) => b.chord + d), late = () => Math.random() * 0.012;
    if (b.last) {
      [chord[0] - n, ...chord].forEach((c, i) => this.pluck(t + i * 0.09, midi(c), 0.5));
      if (this.era > 1) this.viol(t, midi(0) - 12, beat * s.beats * 1.3, 0.1);
      return;
    }
    if (b.arp) {
      [...this.arp].forEach((c, i) => { if (c !== '.') this.pluck(t + (i * beat) / 2 + late(), midi(chord[+c]) - (this.war ? 12 : 0), i ? 0.26 + Math.random() * 0.08 : 0.42); });
      this.pluck(t + late(), midi(chord[0]) - 12, 0.4);
    }
    if (b.pad) {
      const long = beat * s.beats, soft = this.war ? 0.09 : 0.06;
      if (this.war || this.era === 2) { this.viol(t, s.root - 12, long, soft); this.viol(t, midi(b.chord) - (this.war ? 0 : 12), long, soft * 0.7); }
      else if (this.era === 3) for (const c of [chord[0] - n, chord[1], chord[2]]) this.viol(t, midi(c), long, soft * 0.75);
      else if (this.era === 1) this.viol(t, midi(chord[0]) - 12, long, soft * 0.8);
      else this.reed(t, midi(chord[0]) - 12, long, 0.05, 'bone');
    }
    for (const note of b.tune ?? []) {
      const at = t + note.at * beat + late(), long = note.long * beat;
      this.reed(at, midi(note.step), long, 0.15, s.reed);
      if (b.second && note.long >= 1) this.reed(at, midi(note.step - (n === 5 ? 3 : 2)), long, 0.07, s.reed);
    }
    if (b.drums) [...s.drums[Math.min(s.drums.length, b.drums) - 1]].forEach((d, i) => { if (d !== '.') this.drum(t + (i * beat) / 2 + late(), d, this.war ? 1 : 0.55); });
  }

  private env(t: number, level: number, attack: number, hold: number, release: number): GainNode {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + attack);
    g.gain.setValueAtTime(level, t + Math.max(attack, hold));
    g.gain.linearRampToValueAtTime(0, t + Math.max(attack, hold) + release);
    g.connect(this.bus);
    return g;
  }

  /** A plucked string: a burst of noise going round a loop as long as the note's wave. Every third note is worked out, the rest are played from it. */
  private pluck(t: number, midi: number, vol: number): void {
    const kind = this.style.pluck, base = Math.round(midi / 3) * 3, key = `${kind}${base}`;
    let buffer = this.strings.get(key);
    if (!buffer) {
      const rate = 22_050, [soft, ring, seconds] = { log: [0.86, 0.965, 0.5], lyre: [0.45, 0.994, 1.5], harp: [0.62, 0.997, 2], lute: [0.35, 0.99, 1.2] }[kind];
      const period = Math.round(rate / hz(base)), n = Math.floor(rate * seconds), data = new Float32Array(n);
      let low = 0;
      for (let i = 0; i < period; i++) data[i] = low += (Math.random() * 2 - 1 - low) * (1 - soft);
      const mean = data.subarray(0, period).reduce((a, b) => a + b, 0) / period;
      let peak = 0;
      for (let i = 0; i < period; i++) peak = Math.max(peak, Math.abs(data[i] -= mean));
      for (let i = 0; i < period; i++) data[i] /= peak;
      for (let i = period; i < n; i++) data[i] = ring * 0.5 * (data[i - period] + data[Math.max(0, i - period - 1)]);
      for (let i = 0; i < n; i++) data[i] *= Math.min(1, i / 30, (n - i) / 2000);
      buffer = this.ctx.createBuffer(1, n, rate);
      buffer.copyToChannel(data, 0);
      this.strings.set(key, buffer);
    }
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), rate = buffer.sampleRate;
    s.buffer = buffer;
    s.playbackRate.value = (hz(midi) * Math.round(rate / hz(base))) / rate;
    g.gain.value = vol;
    s.connect(g).connect(this.bus);
    s.start(t);
  }

  private reed(t: number, midi: number, long: number, vol: number, kind: Reed): void {
    const c = this.ctx, o = c.createOscillator(), shake = c.createOscillator(), depth = c.createGain(), end = t + long + 0.15;
    const g = this.env(t, vol * (kind === 'aulos' ? 0.6 : 1), 0.05, long * 0.86, 0.11);
    o.setPeriodicWave(this.waves[kind]);
    // Slides into the note a little, and trembles once it is held.
    o.frequency.setValueAtTime(hz(midi) * 0.985, t);
    o.frequency.linearRampToValueAtTime(hz(midi), t + 0.05);
    shake.frequency.value = 4.8 + Math.random() * 0.6;
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(long > 0.5 ? 11 : 3, t + Math.max(0.25, long * 0.6));
    shake.connect(depth).connect(o.detune);
    o.connect(g);
    for (const x of [o, shake]) { x.start(t); x.stop(end); }
    const breath = c.createBufferSource(), f = c.createBiquadFilter(), b = this.env(t, vol * (kind === 'bone' ? 0.3 : 0.14), 0.02, long * 0.7, 0.1);
    breath.buffer = this.noise;
    breath.loop = true;
    f.type = 'bandpass';
    f.frequency.value = hz(midi) * 2;
    f.Q.value = 2.5;
    breath.connect(f).connect(b);
    breath.start(t, Math.random() * 0.5);
    breath.stop(end);
  }

  private viol(t: number, midi: number, long: number, vol: number): void {
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = Math.min(1500, hz(midi) * 5);
    f.connect(this.env(t, vol, Math.min(0.5, long / 3), long * 0.85, 0.5));
    for (const d of [-6, 5]) {
      const o = this.ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = hz(midi);
      o.detune.value = d;
      o.connect(f);
      o.start(t);
      o.stop(t + long * 0.85 + 0.6);
    }
  }

  private drum(t: number, kind: string, vol: number): void {
    const c = this.ctx, skin = kind !== 'r', g = c.createGain(), long = kind === 'B' ? 0.42 : skin ? 0.13 : 0.07;
    g.gain.setValueAtTime(vol * (kind === 'B' ? 0.75 : skin ? 0.22 : 0.07), t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + long);
    g.connect(this.bus);
    if (skin) {
      const o = c.createOscillator();
      o.frequency.setValueAtTime(kind === 'B' ? 118 : 265, t);
      o.frequency.exponentialRampToValueAtTime(kind === 'B' ? 62 : 190, t + long * 0.5);
      o.connect(g);
      o.start(t);
      o.stop(t + long);
    }
    const s = c.createBufferSource(), f = c.createBiquadFilter(), n = c.createGain();
    s.buffer = this.noise;
    f.type = skin ? 'lowpass' : 'highpass';
    f.frequency.value = skin ? 900 : 6000;
    n.gain.value = skin ? 0.35 : 1;
    s.connect(f).connect(n).connect(g);
    s.start(t, Math.random() * 0.5, long);
  }
}
