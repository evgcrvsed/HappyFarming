// Звуки: короткие через WebAudio, музыка и фон потоком, чтобы не занимать память телефона.
import { heavy } from './net.ts';

interface Snd { id: string; title: string; group: string; files: string[]; loop?: boolean; vol: number }
declare const SOUNDS: Snd[];                 // список с адресами вписывает сборка (tools/build.ts)
export interface SoundOpts { sound: boolean; music: boolean; nature: boolean }
/** Громкость трёх видов звука, от 0 до 1. */
export type Levels = Record<keyof SoundOpts, number>;

const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];

/** Длинная дорожка: играет через тег audio, начало и конец плавные. */
class Stream {
  el = new Audio();
  gain: GainNode;
  private want = 0;
  constructor(ctx: AudioContext, out: AudioNode) {
    this.el.preload = 'auto';
    this.gain = ctx.createGain(); this.gain.gain.value = 0;
    ctx.createMediaElementSource(this.el).connect(this.gain).connect(out);
  }
  open(url: string, loop: boolean) { if (!this.el.src.endsWith(url)) this.el.src = url; this.el.loop = loop; }
  to(v: number, sec: number, ctx: AudioContext) {
    if (v === this.want) return;
    this.want = v;
    const g = this.gain.gain, t = ctx.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(v, t + sec);
  }
}

/** Что сейчас за окном, всё 0..1: от этого зависит фон. */
export interface Mood { zoom: number; eve: number; night: number; rain: number; snow: number; warm: number }

/** Дождь, зимний ветер и ночные сверчки: их проще и легче сыграть самим, чем качать файлами. */
class Air {
  private rain: GainNode; private wind: GainNode; private song: GainNode; private next = 2; private t = 0;
  constructor(ctx: AudioContext, out: AudioNode) {
    const len = ctx.sampleRate * 3, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    for (let i = 0, n = ctx.sampleRate / 4; i < n; i++) d[i] = d[i] * Math.sqrt(i / n) + d[len - 1 - i] * Math.sqrt(1 - i / n);      // чтобы не было слышно стыка
    const noise = (rate: number, ...chain: [BiquadFilterType, number, number][]) => {
      const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.loop = true; s.playbackRate.value = rate; g.gain.value = 0;
      let n: AudioNode = s; for (const [type, f, q] of chain) { const x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; n.connect(x); n = x; }
      n.connect(g).connect(out); s.start(); return g;
    };
    this.rain = noise(1, ['highpass', 700, .4], ['lowpass', 6200, .3], ['peaking', 2400, .7]); this.wind = noise(.5, ['lowpass', 420, .8], ['highpass', 90, .4]);
    this.song = ctx.createGain(); this.song.gain.value = 0; this.song.connect(out);
  }
  tick(dt: number, m: Mood, on: boolean, ctx: AudioContext) {
    this.t += dt;
    const t = this.t, v = on ? .7 + .3 * m.zoom : 0, to = (g: GainNode, x: number) => { g.gain.value += (x - g.gain.value) * Math.min(1, dt * 1.2); };
    to(this.rain, m.rain * .11 * v * (.9 + .1 * Math.sin(t * .7))); to(this.wind, m.snow * .26 * v * (.55 + .45 * Math.sin(t * .31) * Math.sin(t * .13 + 1)));
    to(this.song, m.night * m.warm * (1 - m.rain) * v);
    if ((this.next -= dt) > 0 || this.song.gain.value < .05) return;
    this.next = .7 + Math.random() * 1.5;
    const f = 3900 + Math.random() * 700, start = ctx.currentTime + .03, o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner?.(), n = 2 + Math.floor(Math.random() * 3);
    o.frequency.value = f; g.gain.value = 0;
    for (let i = 0; i < n; i++) { const a = start + i * .075; g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(.02, a + .014); g.gain.linearRampToValueAtTime(0, a + .05); }
    if (p) { p.pan.value = Math.random() * 1.6 - .8; o.connect(g).connect(p).connect(this.song); } else o.connect(g).connect(this.song);
    o.start(start); o.stop(start + n * .075 + .1);
  }
}

export class Sound {
  private list = new Map<string, Snd>(SOUNDS.map(s => [s.id, s]));
  private ctx: AudioContext | null = null;
  private main!: GainNode;
  private buf = new Map<string, Promise<AudioBuffer | null>>();
  private last = new Map<string, number>();
  private before = new Map<string, string>();
  private voices = 0;
  private amb: Stream | null = null; private air: Air | null = null;
  private music: Stream | null = null;
  private track = 0; private rest = 6; private order: string[] = [];
  opts: SoundOpts = { sound: true, music: true, nature: true };
  private level: Levels = { sound: 1, music: 1, nature: 1 };
  private bus: Record<keyof SoundOpts, GainNode> | null = null;

  /** Ползунки громкости. Ухо слышит половину громкости не там, где половина числа, отсюда степень. */
  loud(v: Levels) {
    this.level = { ...v };
    if (this.ctx && this.bus) for (const k of ['sound', 'music', 'nature'] as const) this.bus[k].gain.setTargetAtTime(v[k] ** 1.7, this.ctx.currentTime, .04);
  }

  /** Браузер разрешает звук только после первого касания, поэтому зовём это из каждого нажатия. */
  unlock() {
    if (this.ctx) { if (this.ctx.state !== 'running' && !document.hidden) this.ctx.resume(); return; }
    try { this.ctx = new AudioContext({ latencyHint: 'interactive' }); } catch { return; }
    const ctx = this.ctx, soft = ctx.createDynamicsCompressor();
    soft.threshold.value = -14; soft.ratio.value = 5;
    this.main = ctx.createGain(); this.main.gain.value = .9;
    this.main.connect(soft).connect(ctx.destination);
    const bus = (k: keyof SoundOpts) => { const g = ctx.createGain(); g.gain.value = this.level[k] ** 1.7; g.connect(this.main); return g; };
    this.bus = { sound: bus('sound'), music: bus('music'), nature: bus('nature') };
    ctx.resume();
    for (const s of this.list.values()) if (s.group === 'ui' || s.group === 'farmer') s.files.forEach(f => this.load(f));
    this.amb = new Stream(ctx, this.bus.nature); this.music = new Stream(ctx, this.bus.music); this.air = new Air(ctx, this.bus.nature);
    this.begin(); for (const g of this.wanted) this.prepare(g);
  }
  private begin() {
    const day = this.list.get('amb_day');
    if (this.amb && day) { this.amb.open(day.files[0], true); if (this.opts.nature) this.amb.el.play().catch(() => {}); }
    this.order = [...this.list.values()].filter(s => s.group === 'music').map(s => s.id).sort(() => Math.random() - .5);
  }
  private load(url: string): Promise<AudioBuffer | null> {
    let p = this.buf.get(url);
    if (!p) { p = heavy(async () => (await fetch(url)).arrayBuffer()).then(b => this.ctx!.decodeAudioData(b)).catch(() => { this.buf.delete(url); return null; }); this.buf.set(url, p); }
    return p;
  }
  private wanted = new Set<string>();
  /** Загружает заранее все звуки одного вида: в быстрой игре опоздавший звук хуже, чем никакого. Если звук браузер ещё не разрешил, сделаем это, как только разрешит. */
  prepare(group: string) { this.wanted.add(group); if (this.ctx) for (const s of this.list.values()) if (s.group === group) s.files.forEach(f => this.load(f)); }
  /** pan: -1 слева, 1 справа. rate - во сколько раз быстрее и выше. */
  async play(id: string, vol = 1, pan = 0, kind: 'sound' | 'nature' = 'sound', rate = 0) {
    const s = this.list.get(id), ctx = this.ctx, now = performance.now();
    if (!s || !ctx || !this.bus || !this.opts[kind] || ctx.state !== 'running' || vol < .02 || this.voices > 16) return;
    if (now - (this.last.get(id) ?? -1e9) < (id === 'step' ? 130 : id === 'coin' ? 70 : 45)) return;
    this.last.set(id, now);
    let file = pick(s.files);
    if (s.files.length > 1 && file === this.before.get(id)) file = s.files[(s.files.indexOf(file) + 1) % s.files.length];
    this.before.set(id, file);
    const b = await this.load(file);
    if (!b || performance.now() - now > 700) return;                       // долго грузился: момент уже прошёл
    const src = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner?.();
    src.buffer = b;
    if (rate) src.playbackRate.value = rate; else if (s.group !== 'ui' && s.group !== 'snake') src.playbackRate.value = .95 + Math.random() * .1;
    g.gain.value = s.vol * vol;
    if (p) { p.pan.value = Math.max(-1, Math.min(1, pan)); src.connect(g).connect(p).connect(this.bus[kind]); } else src.connect(g).connect(this.bus[kind]);
    this.voices++;
    src.onended = () => { this.voices--; };
    src.start();
  }
  /** Каждый кадр: фон и музыка. */
  tick(dt: number, mood: Mood) {
    const ctx = this.ctx;
    if (!ctx || !this.amb || !this.music) return;
    const a = this.amb, m = this.music, v = this.list.get('amb_day')?.vol ?? 1;
    if (this.opts.nature && a.el.paused && ctx.state === 'running') a.el.play().catch(() => {});
    this.air?.tick(dt, mood, this.opts.nature, ctx);
    // птицы поют днём и в тепле: в дождь, зимой и ночью почти замолкают
    a.to(this.opts.nature ? Math.round(v * (.34 + .1 * mood.zoom) * (1 - mood.eve * .35) * (1 - mood.night * .8) * (1 - mood.rain * .7) * (1 - mood.snow * .75) * 20) / 20 : 0, 1.5, ctx);
    if (!this.opts.nature && a.gain.gain.value < .01 && !a.el.paused) a.el.pause();
    if (!this.opts.music) { m.to(0, .6, ctx); if (!m.el.paused && m.gain.gain.value < .01) m.el.pause(); return; }
    if (m.el.paused || m.el.ended) {
      if (m.el.src && !m.el.ended && m.el.currentTime > 0) { m.el.play().catch(() => {}); m.to(this.vol(), 1.5, ctx); return; }
      if ((this.rest -= dt) > 0) return;
      const id = this.order[this.track++ % Math.max(1, this.order.length)], s = this.list.get(id);
      this.rest = 25 + Math.random() * 30;                                  // между мелодиями слышно ферму
      if (s) { m.open(s.files[0], false); m.el.currentTime = 0; m.to(0, 0, ctx); m.el.play().then(() => m.to(this.vol(), 3, ctx)).catch(() => {}); }
    }
  }
  private vol() { return this.list.get(this.order[(this.track - 1 + this.order.length) % Math.max(1, this.order.length)] ?? '')?.vol ?? .5; }
  sleep() { this.amb?.el.pause(); this.music?.el.pause(); this.ctx?.suspend(); }
  wake() { this.ctx?.resume(); }
}
