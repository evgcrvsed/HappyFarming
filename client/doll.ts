// Свой человек игрока: костюм из suit.ts, натянутый на кости из rig.ts. Отсюда его берут ферма, зеркало гардероба и карточки.
import { CanvasSource, Mesh, MeshGeometry, Texture } from 'pixi.js';
import type { Look } from '../shared/game.ts';
import type { Pose } from '../shared/live.ts';
import type { Doll } from '../shared/wear.ts';
import { portrait, type Art } from './assets.ts';
import type { Closet } from './closet.ts';
import { blend, Frame, newStance, stand, TOOL, type Actor, type View } from './rig.ts';
import { keysOf, tailorOf, type Piece, type Suit, type Tailor } from './suit.ts';

const soft = (v: number) => v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v);
/** Во сколько раз человек на ферме меньше, чем на клетке: ростом он с прежнего фермера и Ивана. */
export const SCALE = .215;
/** Подошвы нарисованы ниже точки, от которой отсчитывается клетка. На столько надо поднять человека, чтобы он стоял на земле вровень с остальными. */
export const SOLE = 19;

/** Человек в движении: ставит узлы костюма по местам и решает, что рисовать раньше. Точки отсчитываются от ступней, в единицах клетки. */
export class Puppet {
  suit: Suit | null = null;
  pos = new Float32Array(0); idx = new Uint32Array(0);
  /** Порядок частей сменился: треугольники надо отдать видеокарте заново. */
  fresh = false;
  readonly frame = new Frame();
  private now = newStance(); private from = newStance(); private mix = newStance(); private shown = newStance();
  private pose: Pose | '' = ''; private since = 9; private order = ''; private t = Math.random() * 9; private pace = 0; private wink = 2;
  /** Глаза закрыты: человек спит. */
  asleep = false;
  /** Откуда льётся вода: носик лейки от ступней, в единицах клетки. */
  get spout(): [number, number] { const { x, y, spin } = this.frame.tool, c = Math.cos(spin), n = Math.sin(spin); return [x - 22 * c - 7 * n - 160, y + 22 * n - 7 * c - 300]; }

  /** Надевает костюм. Его могут менять на ходу: другой стороной или другим нарядом. */
  wear(s: Suit) {
    if (s === this.suit) return;
    this.suit = s; this.order = '';
    if (this.pos.length !== s.rest.length) this.pos = new Float32Array(s.rest.length);
    if (this.idx.length !== s.idx.length) this.idx = new Uint32Array(s.idx.length);
  }
  move(k: Actor, wide: number, dt: number) {
    const s = this.suit;
    if (!s) return;
    this.t += dt; this.since += dt;
    if (k.pose !== this.pose) { if (this.pose) { this.from.set(this.shown); this.since = 0; } this.pose = k.pose; }
    let st = stand(k, this.now);
    if (this.since < .16) st = blend(this.from, this.now, this.since / .16, this.mix);
    this.shown.set(st);
    const f = this.frame.solve(st, s.view, wide, k.pose, k.t / Math.max(.01, k.dur)), walk = k.pose === 'walk';
    this.pace += ((walk ? 1 : 0) - this.pace) * Math.min(1, dt * 6);
    if ((this.wink -= dt) < -.13) this.wink = 1.8 + Math.random() * 3.4;
    this.bend(s, f);
    this.sort(s, f, k, this.asleep || this.wink < 0);
  }

  /** Куда уехал каждый узел. */
  private bend(s: Suit, f: Frame) {
    const { rest, bone, load, face } = s, { pos, t, pace } = this, m = f.m, fx = f.faceX, fy = s.view === 'f' ? f.faceY : -f.faceY;
    for (const p of s.pieces.values()) {
      if (load[p.from * 3] === 0 && load[p.from * 3 + 1] === 0) continue;                       // предметы ставятся отдельно
      const { sway } = p, a = t * p.fast;
      for (let i = p.from; i < p.to; i++) {
        let x = rest[i * 2], y = rest[i * 2 + 1];
        if (sway === 1) { const w = .5 + .5 * Math.sin(a * 2.4), dx = x - 160; x = 160 + dx * (1 - .2 * w); y += Math.abs(dx) * .1 * (w - .5); }
        else if (sway === 2) { const k = soft((y - 168) / 120); x += k * (Math.sin(a * 1.7) * 2.5 + Math.sin(a * 3.1 - y * .05) * 2 * (1 + pace)); y -= k * pace * 4; }
        else if (sway === 3) { const dx = x - 172, dy = y - 222, d = Math.hypot(dx, dy), w = Math.sin(a * 2.6 - d * .02) * .13 * soft(d / 60) * (1 + pace), c = Math.cos(w), n = Math.sin(w); x = 172 + dx * c - dy * n; y = 222 + dx * n + dy * c; }
        else if (sway === 4) { const k = soft((y - 150) / 80); if (k) x += k * (Math.sin(a * 1.5 + y * .03) * 1.6 + Math.sin(a * 7) * pace * 1.8); }
        else if (sway === 5) { const k = soft((200 - y) / 150); x += k * Math.sin(a * 1.3) * 5; y += k * Math.sin(a * 2.1 + 1) * 3; }
        const h = face[i];
        if (h) { x += fx * h; y += fy * h; }
        let X = 0, Y = 0;
        for (let j = i * 3; j < i * 3 + 3; j++) { const w = load[j]; if (w) { const b = bone[j] * 6; X += w * (m[b] * x + m[b + 2] * y + m[b + 4]); Y += w * (m[b + 1] * x + m[b + 3] * y + m[b + 5]); } }
        if (p.hangs) { const low = Math.max(305, rest[i * 2 + 1]); if (Y > low) Y = low + (Y - low) * .15; }      // подол ложится на землю, а не проваливается
        pos[i * 2] = X - 160; pos[i * 2 + 1] = Y - 300;
      }
    }
  }
  /** Ставит прямоугольный предмет: середина (x, y), растяжение и поворот. */
  private put(p: Piece | undefined, x: number, y: number, a: number, b: number, c: number, d: number) {
    if (!p) return;
    const { rest } = this.suit!, { pos } = this;
    for (let i = p.from; i < p.to; i++) { const u = rest[i * 2], v = rest[i * 2 + 1]; pos[i * 2] = a * u + c * v + x - 160; pos[i * 2 + 1] = b * u + d * v + y - 300; }
  }

  /** Раскладывает части от дальних к ближним. */
  private sort(s: Suit, f: Frame, k: Actor, shut: boolean) {
    const front = s.view === 'f', { tool, strap } = f, act = tool.on ? TOOL[k.pose] ?? '' : '', P = s.pieces, busy = k.pose !== 'stand' && k.pose !== 'walk';
    if (act === 'shovel') { const dx = tool.x1 - tool.x0, dy = tool.y1 - tool.y0, l = Math.hypot(dx, dy) || 1, q = l / 119.8; this.put(P.get(act), (tool.x0 + tool.x1) / 2, (tool.y0 + tool.y1) / 2, dy / l * .95, -dx / l * .95, dx / l * q, dy / l * q); }
    else if (act) { const q = act === 'bag' ? 1.2 : act === 'full' ? 1.12 : 1, c = Math.cos(tool.spin) * q, n = Math.sin(tool.spin) * q; this.put(P.get(act), tool.x, tool.y, c, -n, n, c); }
    if (act === 'bag') { const [x0, y0, x1, y1] = strap, dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1; this.put(P.get('strip'), x0, y0, -dy / l * .55, dx / l * .55, dx / 8, dy / 8); }
    const sig = `${act}${+f.armL}${+f.armR}${+f.overL}${+f.overR}${+f.legL}${+shut}${+busy}`;
    if (sig === this.order) return;
    this.order = sig; this.fresh = true;
    let n = 0; const held = act === 'apple' || act === 'full';                                      // корзину и яблоко держат перед собой, остальное сжимают в руке
    const draw = (name: string) => { const p = P.get(name); if (p) { this.idx.set(s.idx.subarray(p.i0, p.i1), n); n += p.i1 - p.i0; } }, hide = s.cloak && !busy;
    const arms = (nearer: boolean, over = false) => { for (const [name, on, up] of [['armR', f.armR, f.overR], ['armL', f.armL, f.overL]] as const) if (on === nearer && up === over && !(hide && nearer && !up)) draw(name); };
    if (front) {
      draw('back'); draw('mane'); draw('tail'); arms(false); arms(false, true); draw(f.legL ? 'legR' : 'legL'); draw(f.legL ? 'legL' : 'legR'); draw('torso'); draw('gown'); draw('belt');
      if (hide) { if (f.armR && !f.overR) draw('armR'); if (f.armL && !f.overL) draw('armL'); }
      draw('coat'); draw('strap'); draw('neckLow'); if (act === 'bag') draw('strip'); if (!held) draw(act); arms(true); if (act === 'full') draw(act); draw('locks'); draw('head'); if (shut) draw('blink'); draw('neckTop'); arms(true, true); if (act === 'apple') draw(act);
    } else {
      draw(act); arms(false, true); arms(false); draw(f.legL ? 'legR' : 'legL'); draw(f.legL ? 'legL' : 'legR'); draw('torso'); draw('gown'); draw('belt');
      if (hide) { if (f.armR && !f.overR) draw('armR'); if (f.armL && !f.overL) draw('armL'); }
      draw('coat'); if (act === 'bag') draw('strip'); arms(true); arms(true, true); draw('neckLow'); draw('neckTop'); draw('tail'); draw('back'); draw('locks'); draw('head');      // со спины поднятая рука дальше волос, крыльев и рюкзака
    }
    this.idx.fill(0, n);
  }
}

// ------------------------------------------------------------ на ферме
/** Картинка костюма для Pixi: одна на всех, кто в нём ходит. */
function texture(s: Suit): Texture {
  const old = s.users.get('ферма');
  if (old) { old.n++; return old.pic as Texture; }
  const pic = new Texture({ source: new CanvasSource({ resource: s.canvas, autoGenerateMipmaps: true, scaleMode: 'linear', mipmapFilter: 'linear' }) });
  s.users.set('ферма', { n: 1, pic, free: () => pic.destroy(true) });
  return pic;
}
/** Костюм больше не нужен тому, кто его показывал. Картинку отпускаем чуть позже: последний нарисованный кадр ещё держится за неё. */
function leave(s: Suit, who: string) { const u = s.users.get(who); if (u && !--u.n) { s.users.delete(who); setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(u.free)), 200); } }

/** Свой человек на ферме. Пока картинки грузятся, ready ложно и вместо него показывают прежнего фермера. */
export class Figure {
  readonly puppet = new Puppet(); mesh: Mesh<MeshGeometry> | null = null;
  private tailor: Tailor; private doll: Doll; private suits: Partial<Record<View, Suit>> = {}; private turn = -1; private view: View = 'f'; private rest = 1;
  constructor(closet: Closet, doll: Doll) { this.tailor = tailorOf(closet); this.doll = doll; }
  /** Переодеть. Прежний костюм остаётся, пока не готов новый. */
  set(d: Doll) { if (d !== this.doll) { this.doll = d; this.turn = -1; } }
  get ready() { return !!this.mesh; }
  /** Прозрачна ли эта точка, не проверяем: для пальца хватает и прямоугольника. */
  hit(x: number, y: number) { return Math.abs(x) < 12 && y < 3 && y > -58; }

  tick(k: Actor, back: boolean, dt: number) {
    const { tailor, puppet } = this, view: View = back ? 'b' : 'f', other: View = back ? 'f' : 'b', turn = tailor.closet.turn;
    if (!tailor.closet.open) return;
    let s = this.suits[view];
    if (this.turn !== turn || !s) {
      const made = tailor.get(this.doll, view);
      if (made && made !== s) { this.take(view, made); s = made; }
      if (made) { if (this.turn !== turn) { this.turn = turn; this.rest = .4; this.stale = other; } }
    }
    // вторую сторону шьём заранее, пока человек стоит лицом: тогда он поворачивается без заминки
    if ((this.stale === other || !this.suits[other]) && s && (this.rest -= dt) < 0) { const made = tailor.get(this.doll, other); if (made) { this.take(other, made); this.stale = null; } }
    if (this.stale === view && this.turn === turn) { const made = tailor.get(this.doll, view); if (made) { this.take(view, made); s = made; this.stale = null; } }
    s ??= this.suits[other];
    if (!s) return;
    this.show(s); this.view = view;
    puppet.move(k, this.doll.wide, dt);
    const g = this.mesh!.geometry;
    g.getBuffer('aPosition').update();
    if (puppet.fresh) { puppet.fresh = false; g.indexBuffer.update(); }
  }
  private stale: View | null = null;
  private take(view: View, s: Suit) { const old = this.suits[view]; if (old === s) return; texture(s); this.suits[view] = s; if (old) { if (this.puppet.suit === old) this.show(s); leave(old, 'ферма'); } }
  private show(s: Suit) {
    const { puppet } = this;
    if (puppet.suit === s) return;
    puppet.wear(s);
    const geometry = new MeshGeometry({ positions: puppet.pos, uvs: s.uv, indices: puppet.idx }), tex = s.users.get('ферма')!.pic as Texture;
    if (!this.mesh) this.mesh = new Mesh({ geometry, texture: tex }); else { const old = this.mesh.geometry; this.mesh.geometry = geometry; this.mesh.texture = tex; old.destroy(true); }
    this.mesh.scale.set(SCALE); this.mesh.y = -SOLE * SCALE;
  }
  destroy() { const g = this.mesh?.geometry; this.mesh?.destroy(); g?.destroy(true); this.mesh = null; for (const s of Object.values(this.suits)) leave(s!, 'ферма'); this.suits = {}; }
}

// ------------------------------------------------------------ зеркало
/** Общая маленькая видеокарта для всех зеркал: рисует человека, а холсты окна забирают готовое. */
class Glass {
  private canvas = document.createElement('canvas'); private gl: WebGL2RenderingContext | null = null; private at: WebGLUniformLocation | null = null; private buf: WebGLBuffer[] = []; private tried = -1e9;
  /** Видеокарту иногда сбрасывает драйвер или сам телефон. Прежний холст после этого уже не рисует, поэтому заводим новый. */
  private start(): WebGL2RenderingContext | null {
    if (this.gl && !this.gl.isContextLost()) return this.gl;
    if (performance.now() - this.tried < 400) return null;
    this.tried = performance.now();
    if (this.gl) { this.gl = null; this.canvas = document.createElement('canvas'); }
    const gl = this.canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true });
    if (!gl || gl.isContextLost()) { this.canvas = document.createElement('canvas'); return null; }
    const p = gl.createProgram()!, add = (t: number, src: string) => { const s = gl.createShader(t)!; gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); };
    add(gl.VERTEX_SHADER, '#version 300 es\nlayout(location=0) in vec2 a;layout(location=1) in vec2 b;uniform vec4 m;out vec2 v;void main(){v=b;gl_Position=vec4(a*m.xy+m.zw,0.,1.);}');
    add(gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float;in vec2 v;uniform sampler2D t;out vec4 c;void main(){c=texture(t,v);}');
    gl.linkProgram(p); gl.useProgram(p); this.at = gl.getUniformLocation(p, 'm');
    this.buf = [0, 1, 2].map(() => gl.createBuffer()!); gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    return this.gl = gl;
  }
  /** Картинка костюма на видеокарте. Прежняя пропала вместе со сбросом - загружаем снова. */
  private load(s: Suit, gl: WebGL2RenderingContext) {
    let u = s.users.get('зеркало');
    if (u && u.of === gl) return u;
    const pic = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, pic); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, s.canvas); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    s.users.set('зеркало', u = { n: u?.n ?? 0, pic, of: gl, free: () => gl.deleteTexture(pic) });
    return u;
  }
  take(s: Suit): boolean { const gl = this.start(); if (!gl) return false; this.load(s, gl).n++; return true; }
  /** Рисует человека на холст: точка (x, y) от ступней попадает в середину холста, k точек холста на единицу. */
  draw(to: HTMLCanvasElement, p: Puppet, x: number, y: number, k: number) {
    const gl = this.start(), s = p.suit, w = to.width, h = to.height, c = this.canvas, g = to.getContext('2d');
    if (!gl || !s || !s.users.has('зеркало') || !g) return;
    const u = this.load(s, gl);
    if (c.width < w || c.height < h) { c.width = Math.max(c.width, w); c.height = Math.max(c.height, h); }
    gl.viewport(0, c.height - h, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.bindTexture(gl.TEXTURE_2D, u.pic as WebGLTexture);
    gl.uniform4f(this.at, 2 * k / w, -2 * k / h, -2 * x * k / w, 2 * y * k / h);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf[0]); gl.bufferData(gl.ARRAY_BUFFER, p.pos, gl.STREAM_DRAW); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf[1]); gl.bufferData(gl.ARRAY_BUFFER, s.uv, gl.STREAM_DRAW); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.buf[2]); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, p.idx, gl.STREAM_DRAW); gl.drawElements(gl.TRIANGLES, p.idx.length, gl.UNSIGNED_INT, 0);
    g.clearRect(0, 0, w, h); g.drawImage(c, 0, 0, w, h, 0, 0, w, h);
  }
}
export const GLASS = new Glass();
const LIVE = new Set<Mirror>(); let last = 0, beat = 0;
/** Одни часы на все зеркала. */
function run(now: number) {
  const dt = Math.min(.05, (now - last) / 1000); last = now; beat++;
  for (const m of [...LIVE]) if (!m.tick(dt, beat)) LIVE.delete(m);
  if (LIVE.size) requestAnimationFrame(run);
}

/** Живой человек в зеркале. Сам останавливается, когда холст убрали со страницы. */
export class Mirror {
  /** Показать со спины. */
  back = false;
  /** Показать голову крупно. */
  near = false;
  /** Позвать, когда человек впервые появится в зеркале. */
  shown: (() => void) | null = null;
  private tailor: Tailor; private canvas: HTMLCanvasElement; private doll: Doll; private puppet = new Puppet(); private suit: Suit | null = null; private made = ''; private seen = false; private age = 0; private zoom = 0; private lag = 0;
  private actor: Actor = { pose: 'stand', gait: 0, t: 0, dur: 1, wave: 0, idle: Math.random() * 5 };
  constructor(closet: Closet, canvas: HTMLCanvasElement, d: Doll) { this.tailor = tailorOf(closet); this.canvas = canvas; this.doll = d; LIVE.add(this); if (LIVE.size === 1) { last = performance.now(); requestAnimationFrame(run); } }
  /** Переодеть. */
  set(d: Doll) { this.doll = d; this.made = ''; }
  /** Показать движение: помахать, вскопать, полить. Потом снова стоит. */
  act(pose: Pose) { const a = this.actor; a.pose = pose; a.t = 0; a.idle = 0; a.dur = pose === 'stand' ? 1.7 : pose === 'pet' ? 2.2 : 1.5; a.wave = pose === 'stand' ? a.dur : 0; }

  /** Возвращает ложь, когда зеркала больше нет. */
  tick(dt: number, beat: number): boolean {
    const { canvas, puppet, actor: a, tailor } = this, small = canvas.width < 400;
    if (canvas.isConnected) this.seen = true; else if (this.seen || (this.age += dt) > 3) { if (this.suit) leave(this.suit, 'зеркало'); this.suit = null; return false; }
    if (!this.seen || !tailor.closet.open) return true;
    this.lag += dt;
    if (small && beat % 3) return true;                                                          // маленькие зеркала в нарядах хватает обновлять через два кадра
    dt = this.lag; this.lag = 0;
    if (a.pose !== 'stand') { a.t += dt; if (a.t >= a.dur) { a.pose = 'stand'; a.idle = 0; } } else { a.idle += dt; a.wave = Math.max(0, a.wave - dt); }
    const view: View = this.back ? 'b' : 'f', want = view + tailor.closet.turn;
    if (this.made !== want) { const s = tailor.get(this.doll, view, !small); if (s && (s === this.suit || GLASS.take(s))) { this.made = want; if (s !== this.suit) { if (this.suit) leave(this.suit, 'зеркало'); else this.shown?.(); this.suit = s; puppet.wear(s); } } }
    if (!this.suit) return true;
    puppet.move(a, this.doll.wide, dt);
    this.zoom += ((this.near ? 1 : 0) - this.zoom) * Math.min(1, dt * 9);
    const z = soft(this.zoom), k0 = Math.min(canvas.height / 330, canvas.width / 262);
    GLASS.draw(canvas, puppet, 0, -138 - 40 * z, k0 * (1 + .95 * z));
    return true;
  }
}
/** Лицо для карточек: у своего человека голова куклы, у остальных прежний фермер. */
export async function face(closet: Closet, art: Art, canvas: HTMLCanvasElement, look: Look): Promise<void> {
  const d = look.own ? look.doll : undefined, job = FACES.get(canvas), me = {}; FACES.set(canvas, me); void job;
  if (d) for (let i = 0; i < 60; i++) {
    const s = closet.open ? tailorOf(closet).get(d, 'f', true) : null;
    if (FACES.get(canvas) !== me) return;                                                         // пока ждали, попросили другое лицо
    if (s && GLASS.take(s)) {
      const p = new Puppet(); p.wear(s); p.move({ pose: 'stand', gait: 0, t: 0, dur: 1, wave: 0, idle: 0 }, 0, 0);
      canvas.dataset.job = '';                                                                     // прежний фермер мог ещё грузиться: теперь он опоздал
      GLASS.draw(canvas, p, 0, -190, canvas.width / 150); leave(s, 'зеркало');
      return;
    }
    if (closet.open) await closet.need(keysOf(d)); else await new Promise(r => setTimeout(r, 250));
  }
  await portrait(art, canvas, look.girl ? 'girl_stand_f1' : 'farmer_stand_f1', look, r => [r.s[0] / 2 - 19, -1, 38, 38]);
}
const FACES = new WeakMap<HTMLCanvasElement, object>();
