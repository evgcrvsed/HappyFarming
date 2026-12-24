// Времена года. Год идёт по кругу от 0 до 16: по четыре рисунка на сезон, а между соседними рисунками ещё по три смешанных.
// Поэтому за сезон дерево меняется 16 раз: где-то пожелтело, где-то облетело, где-то лёг снег.
import { Container, Geometry, GlProgram, Mesh, MeshGeometry, RenderTexture, Shader, State, Texture, type Renderer } from 'pixi.js';
import type { Art, Rec } from './assets.ts';
import type { Wind } from './shaders.ts';

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
export type Season = typeof SEASONS[number];
/** Где бродит год, если время года выбрано навсегда: туда и обратно, чтобы деревья всё равно жили. */
const STAY: Record<string, [number, number]> = { spring: [1, 3], summer: [5, 7.5], autumn: [8.9, 11.2], winter: [13.3, 15.2] };
const LAP = 1500, wrap = (v: number) => ((v % 16) + 16) % 16;
const ramp = (x: number, a: number, b: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Year {
  pos = 6; mode = 'summer';
  /** Время года сейчас меняется на глазах: шаги покрупнее, чтобы успевать. */
  rush = false;
  private t = 0;
  private first = true;
  private goal(hours: number, now: Date): number {
    const s = STAY[this.mode];
    if (s) return (s[0] + s[1]) / 2 - Math.cos(this.t / LAP * 2 * Math.PI) * (s[1] - s[0]) / 2;
    if (this.mode === 'game') return wrap(5 + hours / 60);                        // сезон длится 240 игровых часов
    const m = now.getMonth(), days = new Date(now.getFullYear(), m + 1, 0).getDate();
    return wrap(((m + 10) % 12 + (now.getDate() - 1) / days) / 12 * 16);          // 1 марта это начало весны
  }
  /** Пришли на другую ферму: там своё время года, и оно наступает сразу. */
  jump() { this.first = true; }
  /** now - общие часы: у всех на ферме деревья одинаково зелёные. */
  update(dt: number, now: number, hours: number) {
    this.t = now % LAP;
    const g = this.goal(hours, new Date()), d = wrap(g - this.pos);
    if (this.first) { this.first = false; this.pos = g; return; }
    this.rush = d > .3 && d < 15.7;
    this.pos = this.rush ? wrap(this.pos + Math.min(d, dt * 2.2)) : g;             // год всегда идёт вперёд
  }
  /** Место в году для одного предмета: у каждого свой небольшой сдвиг, чтобы лес не менялся разом. */
  at(shift: number) { const k = this.rush ? 2 : 4; return wrap(Math.floor((this.pos + shift) * k) / k); }
  season(shift = 0): Season { return SEASONS[Math.floor(wrap(this.pos + shift) / 4) & 3]; }
  private bump(a: number, b: number, c: number, d: number) { const p = this.pos < a - 4 ? this.pos + 16 : this.pos; return ramp(p, a, b) * (1 - ramp(p, c, d)); }
  /** Сколько снега на земле, сколько вокруг золота и сколько весенней свежести, 0..1. */
  get snow() { return this.bump(12.5, 14, 15.1, 16.5); }
  get gold() { return this.bump(8, 9.8, 12.2, 13.4); }
  get fresh() { return this.bump(15.9, 17.4, 19.4, 21); }
  /** Рисунок предмета для его времени года, если он есть. */
  pick(art: Art, name: string, shift = 0): string { const s = this.season(shift), n = `${name}!${s}`; return s !== 'summer' && art.has(n) ? n : name; }
}

// ------------------------------------------------------------ смешивание двух рисунков дерева
/** Готовый вид дерева: картинка и место, которое она занимает вокруг точки опоры. */
export interface Look { tex: Texture; x: number; y: number; w: number; h: number }
const boxOf = (r: Rec) => ({ x: -r.o[0], y: -r.o[1], w: r.s[0], h: r.s[1] });
const MIX_V = `#version 300 es
precision highp float;uniform mat3 uProjectionMatrix;uniform mat3 uWorldTransformMatrix;uniform mat3 uTransformMatrix;in vec2 aPosition;out vec2 vP;
void main(){vP=aPosition;gl_Position=vec4((uProjectionMatrix*uWorldTransformMatrix*uTransformMatrix*vec3(aPosition,1.)).xy,0.,1.);}`;
const MIX_F = `#version 300 es
precision highp float;in vec2 vP;out vec4 o;uniform sampler2D uA;uniform sampler2D uB;uniform sampler2D uNoise;uniform vec4 uBoxA;uniform vec4 uBoxB;uniform vec4 uCutA;uniform vec4 uCutB;uniform vec3 uHow;
vec4 tap(sampler2D s,vec4 b,vec4 c){vec2 a=(vP-b.xy)/b.zw;if(a.x<0.||a.y<0.||a.x>1.||a.y>1.)return vec4(0.);return texture(s,c.xy+a*c.zw);}
void main(){float n=texture(uNoise,vP/9./64.+uHow.y).r*.62+texture(uNoise,vP/3.6/64.+uHow.y*3.).g*.38;
 n=smoothstep(.22,.78,n)*.78+.22*clamp((vP.y-uBoxB.y)/uBoxB.w,0.,1.);
 float m=smoothstep(n-.13,n+.13,uHow.x*1.26-.13);o=mix(tap(uA,uBoxA,uCutA),tap(uB,uBoxB,uCutB),m);}`;

export class Seasons {
  private r: Renderer; private art: Art; private shader: Shader; private box = new Container(); private quad: Geometry; private mesh: Mesh<Geometry, Shader>;
  private made = new Map<string, { look: Look; used: number }>();
  private left = 2;                                    // сколько картинок ещё можно собрать в этом кадре
  constructor(r: Renderer, art: Art, wind: Wind) {
    this.r = r; this.art = art;
    const v4 = () => ({ value: new Float32Array(4), type: 'vec4<f32>' as const }), state = new State();
    this.shader = new Shader({ glProgram: GlProgram.from({ vertex: MIX_V, fragment: MIX_F, name: 'mix' }), resources: { u: { uBoxA: v4(), uBoxB: v4(), uCutA: v4(), uCutB: v4(), uHow: { value: new Float32Array(3), type: 'vec3<f32>' } }, uA: Texture.WHITE.source, uB: Texture.WHITE.source, uNoise: wind.source } });
    this.quad = new Geometry({ attributes: { aPosition: { buffer: new Float32Array(8), format: 'float32x2' } }, indexBuffer: new Uint16Array([0, 1, 2, 0, 2, 3]) });
    state.blend = false;
    this.mesh = new Mesh({ geometry: this.quad, shader: this.shader as never, state }) as never;
    this.box.addChild(this.mesh);
  }
  /** Ближайший нарисованный рисунок: в списке может не быть всех шестнадцати. */
  private near(prefix: string, i: number): string | null {
    for (const d of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 7, -7, 8]) { const n = prefix + (((i + d) % 16 + 16) % 16 + 1); if (this.art.has(n)) return n; }
    return null;
  }
  frame() { this.left = 2; }
  /** Дерево в нужный день года. null, пока грузятся картинки или не дошла очередь. */
  look(prefix: string, q: number, seed: number): Look | null {
    const { art } = this, i = Math.floor(q), f = q - i, a = this.near(prefix, i), b = f ? this.near(prefix, i + 1) : a;
    if (!a || !b) return null;
    const ra = art.rec(a)!, rb = art.rec(b)!, key = [a, b, a === b ? 0 : f, seed, art.file(ra), art.file(rb), ra.f, rb.f, ra.o, rb.o].join('|'), got = this.made.get(key);      // пришёл чужой лист: свои деревья не перерисовываем
    if (got) { got.used = performance.now(); return got.look; }
    const ta = art.real(a, ra), tb = art.real(b, rb);
    if (!ta || !tb || this.left <= 0) return null;
    this.left--;
    const A = boxOf(ra), B = boxOf(rb), x0 = Math.floor(Math.min(A.x, B.x) - 1), y0 = Math.floor(Math.min(A.y, B.y) - 1), x1 = Math.ceil(Math.max(A.x + A.w, B.x + B.w) + 1), y1 = Math.ceil(Math.max(A.y + A.h, B.y + B.h) + 1);
    const tex = RenderTexture.create({ width: x1 - x0, height: y1 - y0, resolution: art.q === 'hi' ? 3 : 1.5, autoGenerateMipmaps: true }), s = this.shader.resources, u = s.u.uniforms;
    const cut = (t: Texture) => new Float32Array([t.uvs.x0, t.uvs.y0, t.uvs.x1 - t.uvs.x0, t.uvs.y2 - t.uvs.y0]);
    u.uBoxA = new Float32Array([A.x, A.y, A.w, A.h]); u.uBoxB = new Float32Array([B.x, B.y, B.w, B.h]); u.uCutA = cut(ta); u.uCutB = cut(tb); u.uHow = new Float32Array([a === b ? 0 : f, seed * .137, 0]);
    s.uA = ta.source; s.uB = tb.source;
    this.quad.getBuffer('aPosition').data = new Float32Array([x0, y0, x1, y0, x1, y1, x0, y1]);
    this.mesh.position.set(-x0, -y0);
    this.r.render({ container: this.box, target: tex, clear: true });
    tex.source.updateMipmaps();
    const look = { tex, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    this.made.set(key, { look, used: performance.now() });
    return look;
  }
  /** Видеокарта забыла собранное: ключи освобождаем, а сами картинки ещё на экране, их потом уберёт gc. */
  lost() { const all = [...this.made.values()], t = performance.now(); this.made.clear(); all.forEach((m, i) => this.made.set(`old|${t}|${i}`, { look: m.look, used: -Infinity })); }
  /** Выбрасывает давно не нужные картинки. live - те, что сейчас на экране. */
  gc(live: Set<Texture>) {
    const now = performance.now();
    for (const [k, m] of this.made) if (now - m.used > 20000 && !live.has(m.look.tex)) { m.look.tex.destroy(true); this.made.delete(k); }
  }
}

// ------------------------------------------------------------ листва на ветру
const NX = 6;
/**
 * Рисунок на сетке. Ветер двигает узлы сетки, а не всю картинку: ствол и корни стоят, макушка клонится,
 * а кучки листвы шевелятся каждая сама по себе. Узлов меньше сотни, поэтому деревья рисуются одной пачкой с остальными.
 */
export class Leaves extends Mesh {
  private rows: Float32Array;
  private look: Look | null = null;
  private low = 0;
  private ny: number;
  constructor(ny = 7) {
    const n = NX * ny, idx = new Uint32Array((NX - 1) * (ny - 1) * 6);
    let k = 0;
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < NX - 1; i++) { const a = j * NX + i; idx.set([a, a + 1, a + NX, a + NX, a + 1, a + NX + 1], k); k += 6; }
    super({ geometry: new MeshGeometry({ positions: new Float32Array(n * 2), uvs: new Float32Array(n * 2), indices: idx }), texture: Texture.EMPTY });
    this.ny = ny; this.rows = new Float32Array(ny);
  }
  /** low - высота, ниже которой ничего не качается: у дерева это начало кроны. */
  wear(l: Look, low: number) {
    this.texture = l.tex;
    const p = this.look;
    if (p && p.x === l.x && p.y === l.y && p.w === l.w && p.h === l.h && low === this.low) { this.look = l; return; }
    this.look = l; this.low = low;
    const { rows, ny } = this, uv = this.geometry.getBuffer('aUV'), d = uv.data as Float32Array, split = low > l.h * .08;
    for (let j = 0; j < ny; j++) {
      rows[j] = split ? (j === ny - 1 ? l.y + l.h : l.y + (l.h - low) * j / (ny - 2)) : l.y + l.h * j / (ny - 1);
      for (let i = 0; i < NX; i++) { d[(j * NX + i) * 2] = i / (NX - 1); d[(j * NX + i) * 2 + 1] = (rows[j] - l.y) / l.h; }
    }
    uv.update();
  }
  get worn() { return !!this.look; }
  /** Куда ветер сдвигает точку (x, y) этой кроны. */
  drift(wind: Wind, wx: number, wy: number, x: number, y: number, phase: number, amp: number, out: Float32Array, gust?: number) {
    const l = this.look!, up = Math.max(0, -y - this.low), tall = Math.max(1, -l.y - this.low), k = Math.min(1, up / tall), side = Math.min(1, Math.abs(x) / (l.w * .5));
    wind.rustle(wx + x, wy + y, (k * (.35 + .65 * k)) * amp, Math.min(1, up / 16) * (.35 + .65 * Math.min(1, side * .8 + k * .6)) * Math.min(1, amp), phase, out, gust);
  }
  /** Расставляет узлы: ветер в точке мира (wx, wy), dir - отражение, kx, ky - пружинка. */
  bend(wind: Wind, wx: number, wy: number, phase: number, amp: number, dir: number, kx: number, ky: number) {
    const l = this.look;
    if (!l) return;
    const buf = this.geometry.getBuffer('aPosition'), d = buf.data as Float32Array;
    let n = 0;
    const xa = l.x * dir * kx, xb = (l.x + l.w) * dir * kx;
    for (let j = 0; j < this.ny; j++) {
      const y = this.rows[j] * ky, ga = wind.gust(wx + xa, wy + y), gb = wind.gust(wx + xb, wy + y);          // порыв меняется плавно: считаем по краям ряда
      for (let i = 0; i < NX; i++) {
        const f = i / (NX - 1), x = xa + (xb - xa) * f;
        this.drift(wind, wx, wy, x, y, phase, amp, MOVE, ga + (gb - ga) * f);
        d[n++] = x + MOVE[0]; d[n++] = y + MOVE[1];
      }
    }
    buf.update();
  }
}
const MOVE = new Float32Array(2);
export const lookOf = (tex: Texture, r: Rec): Look => ({ tex, ...boxOf(r) });
