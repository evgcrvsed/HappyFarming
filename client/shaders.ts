// Живая природа: ветер, трава из отдельных травинок, вода и мягкий свет поверх всей картинки.
// Ветер один на всех: по одной и той же карте шума качаются травинки (на видеокарте) и растения с деревьями (здесь, в коде).
import { BufferImageSource, Container, Geometry, GlProgram, Mesh, RenderTexture, Shader, State, Texture, type Renderer, type TextureSource } from 'pixi.js';
import { seeded } from '../shared/farm.ts';
import { touch } from './dom.ts';

type V4 = [number, number, number, number];
const SIZE = 256, CELLS = 64;                         // карта шума: 64 клетки, повторяется без шва

/** Гладкий повторяющийся шум, четыре разных слоя в каналах RGBA. */
function makeNoise(): Uint8Array {
  const out = new Uint8Array(SIZE * SIZE * 4), k = SIZE / CELLS;
  for (let ch = 0; ch < 4; ch++) {
    const r = seeded('ветер' + ch), dots = Float32Array.from({ length: CELLS * CELLS }, () => r());
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const i = Math.floor(x / k), j = Math.floor(y / k), f = x / k - i, g = y / k - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
      const at = (a: number, b: number) => dots[(b % CELLS) * CELLS + a % CELLS];
      out[(y * SIZE + x) * 4 + ch] = 255 * ((at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v);
    }
  }
  return out;
}

export class Wind {
  t = 0;
  data = makeNoise();
  source: TextureSource = new BufferImageSource({ resource: this.data, width: SIZE, height: SIZE, format: 'rgba8unorm', alphaMode: 'no-premultiply-alpha', addressMode: 'repeat', scaleMode: 'linear' });
  /** Сдвиги карты шума: порывы и облака. Держим в пределах 0..1, чтобы за часы игры не терялась точность. */
  off = new Float32Array(4); sky = new Float32Array(4);
  power = 1;

  /** t - общие часы: у всех на ферме ветер дует одинаково. */
  update(t: number) {
    this.t = t;
    const w = (v: number) => v - Math.floor(v);
    this.off.set([w(-t * .62 / CELLS), w(t * .05 / CELLS), w(-t * 1.05 / CELLS), 0]);
    this.sky.set([w(-t * .05 / CELLS), w(t * .012 / CELLS), w(-t * .07 / CELLS), 0]);
    this.power = .85 + .3 * Math.sin(t * .11) * Math.sin(t * .047 + 1);
  }
  private tap(ch: number, u: number, v: number) {
    const x = (u - Math.floor(u)) * SIZE - .5, y = (v - Math.floor(v)) * SIZE - .5, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, d = this.data, M = SIZE - 1;
    const at = (a: number, b: number) => d[((b & M) * SIZE + (a & M)) * 4 + ch];
    return ((at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g) / 255;
  }
  /** Сила порыва в точке мира, 0..1. То же самое считает шейдер. */
  gust(x: number, y: number) {
    const o = this.off;
    return this.tap(0, x * .0052 / CELLS + o[0], y * .0085 / CELLS + o[1]) * .72 + this.tap(1, x * .013 / CELLS + o[2], y * .02 / CELLS) * .28;
  }
  /**
   * Листва в точке мира: whole - насколько клонится вся крона, own - насколько здесь свободны отдельные кучки листьев.
   * Кучки размером с куст бегут вместе с ветром, поэтому волна видна и внутри одного дерева.
   */
  rustle(x: number, y: number, whole: number, own: number, phase: number, out: Float32Array, g = this.gust(x, y)) {
    const t = this.t, p = this.power, u = x * .036 / CELLS - t * .62 / CELLS, v = y * .05 / CELLS + t * .05 / CELLS;
    const a = this.tap(2, u, v) - .5, b = this.tap(3, u + .31, v + .17) - .5, calm = .32 + g;
    out[0] = p * (whole * ((g - .34) * 8 + Math.sin(t * 1.7 + phase * 6.3) * .7) + own * (a * 6.4 * calm + Math.sin(t * 6.1 + x * .21 + y * .13) * .34 * g));
    out[1] = p * own * (b * 3.8 * calm + Math.sin(t * 5.2 + x * .17 - y * .19) * .22 * g) + Math.abs(whole) * (g - .34) * 1.1;
  }
  /** Наклон растения: -..+, около нуля в покое. */
  lean(x: number, y: number, phase: number) {
    return ((this.gust(x, y) - .34) * 1.5 + Math.sin(this.t * 2.1 + phase * 6.3) * .16 + Math.sin(this.t * 4.3 + phase * 17) * .05) * this.power;
  }
}

const HEAD = '#version 300 es\nprecision highp float;\n';
const LIB = `
uniform sampler2D uNoise;uniform vec4 uOff;uniform vec4 uSky;
float gust(vec2 p){return textureLod(uNoise,p*vec2(.0052,.0085)/64.+uOff.xy,0.).r*.72+textureLod(uNoise,p*vec2(.013,.02)/64.+uOff.zw,0.).g*.28;}
float cloudAt(vec2 p){return smoothstep(.46,.74,textureLod(uNoise,p*vec2(.0021,.0034)/64.+uSky.xy,0.).b*.7+textureLod(uNoise,p*vec2(.006,.009)/64.+uSky.zw,0.).a*.3);}
vec2 cellOf(vec2 p){return vec2(p.x/48.+p.y/24.,p.y/24.-p.x/48.);}`;
const LAND = `
uniform vec3 uLow;uniform vec3 uHigh;uniform vec3 uFar;uniform vec3 uGrid;uniform float uShade;uniform float uSnow;uniform float uGold;
// снег ложится пятнами: карту шума поворачиваем и сминаем, чтобы пятна были округлыми, как настоящие проталины
float snowAt(vec2 p){vec2 w=textureLod(uNoise,p*vec2(.013,.022)/64.,0.).rg-.5,q=vec2(p.x*.0062+p.y*.0078,p.y*.0108-p.x*.0044)+w*1.5;
 float n=textureLod(uNoise,q/64.,0.).b*.6+textureLod(uNoise,(q.yx*vec2(3.1,-2.7)+w*2.)/64.+.3,0.).a*.28+textureLod(uNoise,p*vec2(.07,.12)/64.,0.).r*.12;
 n=smoothstep(.24,.76,n);return smoothstep(n-.09,n+.09,uSnow*1.2-.1);}
vec3 snowy(vec2 p){float a=textureLod(uNoise,p*vec2(.009,.017)/64.,0.).r*.62+textureLod(uNoise,p*vec2(.038,.07)/64.,0.).g*.38;return mix(vec3(.845,.88,.955),vec3(.955,.965,.99),smoothstep(.25,.7,a));}
vec3 land(vec2 p){float n=textureLod(uNoise,p*vec2(.012,.02)/64.,0.).r*.6+textureLod(uNoise,p*vec2(.05,.09)/64.,0.).g*.4;return mix(uLow,uHigh,smoothstep(.2,.8,n));}`;
const VIEW = 'uniform mat3 uProjectionMatrix;uniform mat3 uWorldTransformMatrix;uniform mat3 uTransformMatrix;\n';

const GROUND_V = HEAD + VIEW + `in vec2 aPosition;out vec2 vP;
void main(){vP=(uTransformMatrix*vec3(aPosition,1.)).xy;gl_Position=vec4((uProjectionMatrix*uWorldTransformMatrix*vec3(vP,1.)).xy,0.,1.);}`;
const GROUND_F = HEAD + LIB + LAND + `in vec2 vP;out vec4 o;uniform sampler2D uMask;uniform sampler2D uGrass;uniform vec3 uGrassAvg;
void main(){vec2 g=cellOf(vP);vec3 c=land(vP);
 c*=mix(vec3(1.),texture(uGrass,g*.085).rgb/uGrassAvg,.5);c*=mix(vec3(1.),vec3(.81,.84,.90),uGold);
 c+=(gust(vP)-.45)*.11;
 float m=texture(uMask,(g+uGrid.x)*uGrid.y).r;c*=mix(vec3(.80,.83,.88),vec3(1.),smoothstep(.0,.85,m));
 if(uSnow>0.){float s=snowAt(vP);c=mix(c,snowy(vP)+(gust(vP)-.45)*.03,s*(.45+.55*m));
  float h=fract(sin(dot(floor(vP*.55),vec2(12.9898,78.233)))*43758.5453);c+=s*step(.9945,h)*pow(max(0.,sin(6.28318*(30.*uOff.x+h*971.))),6.)*.35;}  // искры на снегу
 float f=smoothstep(uGrid.z-10.,uGrid.z+330.,vP.y);c=mix(uFar,c,f);
 c*=mix(vec3(1.),vec3(.85,.89,.97),cloudAt(vP)*uShade*f);
 float a=smoothstep(uGrid.z-60.,uGrid.z+130.,vP.y);o=vec4(c*a,a);}`;

const BLADE_V = HEAD + VIEW + LIB + LAND + `
in vec2 aQ;in vec4 aBlade;in vec3 aLook;uniform sampler2D uMask;uniform float uT;uniform float uPower;uniform vec4 uFeet[8];uniform int uFeetN;uniform vec3 uPetal[4];uniform vec2 uBloom;uniform float uSoft;
out vec3 vCol;out vec2 vK;out vec2 vX;
void main(){
 vec2 p=(uTransformMatrix*vec3(aBlade.xy,1.)).xy;
 vec4 m=textureLod(uMask,(cellOf(p)+uGrid.x)*uGrid.y,0.);
 float big=textureLod(uNoise,p*vec2(.0045,.008)/64.,0.).b,f=smoothstep(uGrid.z+40.,uGrid.z+330.,p.y);
 float grow=smoothstep(.36,.72,m.r+(aLook.x-.5)*.24);
 float h=aBlade.z*(.55+1.05*big*big+.35*big)*grow*f*(1.-.62*m.g);
 bool bloom=aLook.z>.5;
 vK=vec2(0.);vCol=vec3(0.);vX=vec2(0.,1.);
 float s=uSnow>0.?snowAt(p):0.;if(bloom)h=mix(h,2.4,uBloom.y*step(.02,f));else h*=1.-.68*s;
 if(h<2.2||bloom&&(s>.4||m.r<.3||m.g>.4&&uBloom.y<.5||textureLod(uNoise,p*vec2(.008,.014)/64.+.37,0.).a<1.-uBloom.x)){gl_Position=vec4(3.,3.,0.,1.);return;}
 float u=gust(p),w=((u-.34)*1.75+sin(uT*2.3+aBlade.w*6.3)*.13+sin(uT*4.7+aBlade.w*17.)*.04)*uPower;
 for(int i=0;i<uFeetN;i++){vec2 d=p-uFeet[i].xy;float r=length(d*vec2(1.,1.9))+.01,z=exp(-r*r/(uFeet[i].z*uFeet[i].z))*uFeet[i].w;w+=d.x/r*z*1.8;h*=1.-z*.5;}
 float y=aQ.y,b=w*h*.85;vec2 q=p;
 vec3 lo=land(p)*mix(vec3(.85,.91,.87),vec3(.95,.97,.96),aLook.x);
 if(bloom){q+=vec2(b,-h*(1.-.22*min(abs(w),1.4)))+vec2(aQ.x,(y-.5)*1.7)*aLook.y*1.25;vK=vec2(aQ.x,(y-.5)*2.);
  vK*=1.25;vCol=uPetal[int(aLook.z)-1];}
 else{float wide=aLook.y*(y<.3?.55+1.5*y:1.43*(1.-y)),rim=wide+uSoft*.5;if(uSoft>0.)vX=vec2(aQ.x*rim,wide)/uSoft;q.x+=aQ.x*rim+b*y*y;q.y-=h*y*(1.-.22*min(abs(w),1.4)*y);
  vec3 hi=land(p)*mix(vec3(1.20,1.13,1.12),vec3(1.40,1.20,1.50),aLook.x)+.02;
  if(uGold>0.){lo*=mix(vec3(1.),vec3(.79,.83,.88),uGold);hi*=mix(vec3(1.),aLook.x>.70?vec3(1.38,1.28,.86):vec3(.94,.95,.88),uGold);}      // вечером луг темнеет, а кончики травинок ловят солнце
  vCol=mix(lo,hi,y*y)+vec3(.15,.13,.06)*(u-.42)*y*1.5;if(s>0.)vCol=mix(vCol,snowy(p)*mix(.97,1.03,y),s*(aLook.x>.93?.45+.3*y:.93+.07*y));}
 vCol=mix(uFar,vCol,.35+.65*f)*mix(vec3(1.),vec3(.85,.89,.97),cloudAt(p)*uShade*f);
 gl_Position=vec4((uProjectionMatrix*uWorldTransformMatrix*vec3(q,1.)).xy,0.,1.);}`;
const BLADE_F = HEAD + `in vec3 vCol;in vec2 vK;in vec2 vX;out vec4 o;
void main(){float r=length(vK);if(r>.0){float a=atan(vK.y,vK.x);if(r>.80+.24*cos(a*5.+vCol.b*9.))discard;vec3 c=vCol*(.90+.14*r);o=vec4(r<.33?mix(vec3(1.,.80,.36),vec3(.95,.66,.30),r*2.):c,1.);}else{float a=clamp(vX.y+.5-abs(vX.x),0.,1.)*min(1.,vX.y*2.+.2);o=vec4(vCol*a,a);}}`;

const seedOf = seeded('трава'), petal = seeded('цветы');
/** Цветочки в траве: в каждой густоте одни и те же, поэтому они на месте при любом увеличении и на любом устройстве. */
const FLOWERS = Array.from({ length: 60 }, () => [petal(), petal(), 16 + petal() * 10, petal(), petal(), 1.9 + petal() * 1.1, 1 + Math.floor(petal() * 3.99)]);
/** Кусок луга, из повторов которого складывается вся трава. Травинки идут по порядку сверху вниз, чтобы ближние закрывали дальние. */
function meadow(count: number, W: number, H: number, wide: number, bloom: number): Geometry {
  const list: number[][] = [];
  for (let i = 0; i < count; i++) list.push(i < bloom ? [FLOWERS[i][0] * W, FLOWERS[i][1] * H, ...FLOWERS[i].slice(2)] : [seedOf() * W, seedOf() * H, 12 + seedOf() * 14, seedOf(), seedOf(), (.95 + seedOf() * .85) * wide, 0]);
  list.sort((a, b) => a[1] - b[1]);
  const buffer = new Float32Array(list.flat()), stride = 28;
  return new Geometry({
    attributes: {
      aQ: { buffer: new Float32Array([-1, 0, 1, 0, -1, .3, 1, .3, -1, .68, 1, .68, -1, 1, 1, 1]), format: 'float32x2' },
      aBlade: { buffer, format: 'float32x4', stride, offset: 0, instance: true },
      aLook: { buffer, format: 'float32x3', stride, offset: 16, instance: true },
    },
    indexBuffer: new Uint16Array([0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5, 4, 5, 6, 6, 5, 7]), instanceCount: count,
  });
}
const program = (vertex: string, fragment: string, name: string) => GlProgram.from({ vertex, fragment, name });

export const GRID_PAD = 14;                           // сколько полуклеток вокруг участка попадает в карту травы
export const HORIZON = -340;                          // выше этой линии трава сливается с нарисованным лугом горизонта
export const TOP = -815, FAR_W = 1077;                // верх нарисованного горизонта и ширина одного его куска
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const TW = 512, TH = 256;

/** Земля и трава. Рисуются двумя слоями: между ними лежат грядки, чтобы травинки прикрывали их край. */
export class Lawn {
  ground: Mesh<Geometry, Shader>;
  grass = new Container();
  mask!: Uint8Array;                                   // R - где трава растёт, G - где примята
  private src!: BufferImageSource;
  private side = 0;
  private shader: Shader;
  private gshader: Shader;
  private geo: Geometry[];
  private pool: Mesh<Geometry, Shader>[] = [];
  private shown = '';
  private pressed: Float32Array = new Float32Array(0);
  private wind: Wind;
  density = 1;                                         // 0 - без травинок, 1 - густо
  soft = 0;                                            // размер точки экрана, на которую смягчаем край травинок: там, где этого не делает видеокарта, иначе кончики искрят на ветру
  feet: V4[] = [];

  constructor(wind: Wind) {
    this.wind = wind;
    this.geo = [meadow(2600, TW, TH, 1, 57), meadow(1150, TW, TH, 1.4, 38), meadow(480, TW, TH, 2.1, 25)];
    const common = {
      uOff: { value: wind.off, type: 'vec4<f32>' as const }, uSky: { value: wind.sky, type: 'vec4<f32>' as const },
      uLow: { value: new Float32Array(3), type: 'vec3<f32>' as const }, uHigh: { value: new Float32Array(3), type: 'vec3<f32>' as const }, uFar: { value: new Float32Array(3), type: 'vec3<f32>' as const },
      uGrid: { value: new Float32Array(3), type: 'vec3<f32>' as const }, uShade: { value: 1, type: 'f32' as const }, uSnow: { value: 0, type: 'f32' as const }, uGold: { value: 0, type: 'f32' as const },
    };
    this.gshader = new Shader({ glProgram: program(GROUND_V, GROUND_F, 'ground'), resources: { u: { ...common, uGrassAvg: { value: new Float32Array([1, 1, 1]), type: 'vec3<f32>' } }, uNoise: wind.source, uMask: Texture.WHITE.source, uGrass: Texture.WHITE.source } });
    this.shader = new Shader({
      glProgram: program(BLADE_V, BLADE_F, 'blade'), resources: {
        u: { ...common, uT: { value: 0, type: 'f32' }, uPower: { value: 1, type: 'f32' }, uFeet: { value: new Float32Array(32), type: 'vec4<f32>', size: 8 }, uFeetN: { value: 0, type: 'i32' }, uPetal: { value: new Float32Array(12), type: 'vec3<f32>', size: 4 }, uBloom: { value: new Float32Array([.48, 0]), type: 'vec2<f32>' }, uSoft: { value: 0, type: 'f32' } },
        uNoise: wind.source, uMask: Texture.WHITE.source,
      },
    });
    this.ground = new Mesh({ geometry: new Geometry({ attributes: { aPosition: { buffer: new Float32Array(8), format: 'float32x2' } }, indexBuffer: new Uint16Array([0, 1, 2, 0, 2, 3]) }), shader: this.gshader as never }) as never;
    this.resize(16);
    this.colour([.56, .73, .38]);
  }
  private each(fn: (u: Record<string, any>) => void) { for (const s of [this.shader, this.gshader]) fn(s.resources.u.uniforms); }

  /** Новый размер участка (в полуклетках): новая карта травы. */
  resize(n: number) {
    this.side = n + GRID_PAD * 2;
    this.mask = new Uint8Array(this.side * this.side * 4).fill(255);
    for (let i = 1; i < this.mask.length; i += 4) this.mask[i] = 0;
    this.pressed = new Float32Array(this.side * this.side);
    this.src = new BufferImageSource({ resource: this.mask, width: this.side, height: this.side, format: 'rgba8unorm', alphaMode: 'no-premultiply-alpha', addressMode: 'clamp-to-edge', scaleMode: 'linear' });
    this.shader.resources.uMask = this.src; this.gshader.resources.uMask = this.src;
    this.each(u => u.uGrid = new Float32Array([GRID_PAD, 1 / this.side, HORIZON]));
    const w = n * 24 + 2400, y0 = HORIZON - 60, y1 = n * 24 + 1500, b = this.ground.geometry.getBuffer('aPosition');
    b.data = new Float32Array([-w, y0, w, y0, w, y1, -w, y1]);
  }
  /** Основной цвет луга, 0..1, и сколько на нём снега: вдали он сливается в белый. */
  colour([r, g, b]: number[], snow = 0, field: number[] | null = null) {
    this.each(u => {
      u.uLow = new Float32Array([r * .80, g * .845, b * .76]); u.uHigh = new Float32Array([Math.min(1, r * 1.09), Math.min(1, g * 1.05), Math.min(1, b * 1.02)]);
      const far = field ?? [r * .72 + .25, g * .72 + .25, b * .72 + .24], white = [.89, .915, .965];
      u.uFar = new Float32Array(far.map((v, i) => v + (white[i] - v) * snow));
    });
  }
  texture(src: TextureSource, avg: number[]) { src.addressMode = 'repeat'; this.gshader.resources.uGrass = src; this.gshader.resources.u.uniforms.uGrassAvg = new Float32Array(avg); }
  shade(v: number) { this.each(u => u.uShade = v); }
  /** Низкое вечернее солнце, 0..1. */
  gold(v: number) { this.each(u => u.uGold = v); }
  /** Снег на лужайке и цветы: сколько их и какие. Осенью вместо цветов на траве лежат листья. */
  dress(snow: number, bloom: number, flat: number, petals: number[]) {
    this.each(u => u.uSnow = snow);
    const u = this.shader.resources.u.uniforms; u.uBloom = new Float32Array([bloom, flat]); u.uPetal = new Float32Array(petals);
  }

  /** Сколько травы на полуклетке, 0..1. */
  set(x: number, y: number, v: number) {
    const i = x + GRID_PAD, j = y + GRID_PAD;
    if (i >= 0 && j >= 0 && i < this.side && j < this.side) this.mask[(j * this.side + i) * 4] = v * 255;
  }
  /** Кто-то наступил: трава приминается и потом поднимается. */
  press(x: number, y: number, k: number) {
    const i = Math.floor(x) + GRID_PAD, j = Math.floor(y) + GRID_PAD;
    if (i >= 0 && j >= 0 && i < this.side && j < this.side) { const c = j * this.side + i; this.pressed[c] = Math.min(1, this.pressed[c] + k); }
  }
  touch() { this.src.update(); }

  update(dt: number, view: { x0: number; y0: number; x1: number; y1: number }, zoom: number) {
    const u = this.shader.resources.u.uniforms, p = this.pressed, m = this.mask;
    let moved = false;
    for (let i = 0; i < p.length; i++) if (p[i] > 0) { p[i] = Math.max(0, p[i] - dt * .22); m[i * 4 + 1] = p[i] * 255; moved = true; }
    if (moved) this.src.update();
    u.uT = this.wind.t % 4000; u.uPower = this.wind.power; u.uSoft = this.soft;
    const feet = u.uFeet as Float32Array;
    u.uFeetN = Math.min(8, this.feet.length);
    this.feet.slice(0, 8).forEach((f, i) => feet.set(f, i * 4));
    // показываем только куски, которые попадают на экран
    const x0 = Math.floor(view.x0 / TW), x1 = Math.floor(view.x1 / TW), y0 = Math.floor(Math.max(view.y0, HORIZON) / TH), y1 = Math.floor((view.y1 + 30) / TH);
    // издалека трава реже и толще. Но у телефона точек втрое больше: там и мелкие травинки видны, а луга на экран влезает немного. Смотрим на размер вида, а не на число кусков: иначе густота прыгала бы, пока двигают поле
    const k = zoom * this.density, lod = k > .78 || touch && this.density > .7 && (view.x1 - view.x0) * (view.y1 - view.y0) < 14 * TW * TH ? 0 : touch || k > .5 ? 1 : 2, key = this.density > 0 ? [x0, x1, y0, y1, lod].join() : '-';
    if (key === this.shown) return;
    this.shown = key;
    let n = 0;
    if (this.density > 0) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      let t = this.pool[n];
      if (!t) { t = new Mesh({ geometry: this.geo[lod], shader: this.shader as never }) as never; this.pool.push(t); this.grass.addChild(t); }
      if (t.geometry !== this.geo[lod]) t.geometry = this.geo[lod];
      t.position.set(x * TW, y * TH); t.visible = true;
      n++;
    }
    for (; n < this.pool.length; n++) this.pool[n].visible = false;
  }
}

// ------------------------------------------------------------ вода: рябь и блики там, где рисунок голубой
const WATER_V = HEAD + VIEW + `in vec2 aPosition;in vec2 aUV;out vec2 vUV;out vec2 vP;uniform vec4 uFrame;
void main(){vUV=uFrame.xy+aUV*uFrame.zw;vP=(uTransformMatrix*vec3(aPosition,1.)).xy;gl_Position=vec4((uProjectionMatrix*uWorldTransformMatrix*vec3(vP,1.)).xy,0.,1.);}`;
const WATER_F = HEAD + `in vec2 vUV;in vec2 vP;out vec4 o;uniform sampler2D uPic;uniform sampler2D uPic2;uniform sampler2D uNoise;uniform vec4 uFrame;uniform float uT;uniform vec2 uBand;uniform float uAlpha;uniform vec2 uMood;uniform float uEve;
vec4 pic(vec2 p){vec4 c=texture(uPic,p);return uEve>.001?mix(c,texture(uPic2,p),uEve):c;}
float wet(vec4 c){vec3 q=c.rgb/max(c.a,.01);return smoothstep(.03,.14,q.b-q.r)*smoothstep(-.06,.04,q.b-q.g*.93)*c.a;}
void main(){vec4 c=pic(vUV);float y=(vUV.y-uFrame.y)/uFrame.w,band=smoothstep(uBand.x,uBand.x+.05,y)*(1.-smoothstep(uBand.y-.05,uBand.y,y));
 float w=wet(c)*band;if(uBand.y<1.)w*=1.-smoothstep(1.,1.12,length((vec2((vUV.x-uFrame.x)/uFrame.z,y)-vec2(.594,.436))/vec2(.325,.052)));      // на картинке горизонта рябь только в овале озера: снег и тени зимой такие же голубые

 if(w>.02){vec4 n=texture(uNoise,vP*vec2(.060,.34)/64.+vec2(uT*.0035,uT*.004)),k=texture(uNoise,vP*vec2(.045,.27)/64.-vec2(uT*.004,-uT*.003));      // рябь: полоски 16 на 3, не мельче, иначе вместо воды выходит белый шум
  vec2 d=(vec2(n.r,k.g)-.5)*uFrame.zw*vec2(.011,.006);vec4 e=pic(vUV+d*w);if(wet(e)>.3)c=mix(c,e,w);
  float fine=smoothstep(.9,.35,fwidth(vP.y)*.9),g=smoothstep(.52,.80,n.b*.5+k.a*.5)*mix(.45,smoothstep(.34,.74,texture(uNoise,vP*vec2(.16,.9)/64.+vec2(uT*.006,0.)).g),fine);c.rgb+=mix(vec3(.95,1.,1.),vec3(1.,.72,.42),uEve)*g*w*.32*c.a;c.rgb*=1.+(k.r-.5)*.12*w;}
 // зимой летний горизонт белеет, осенью желтеет: трогаем только зелень
 if(uMood.x+uMood.y>.01){vec3 q=c.rgb/max(c.a,.01);float l=dot(q,vec3(.3,.55,.15)),leaf=smoothstep(-.02,.10,q.g-q.b)*smoothstep(-.10,.0,q.g-q.r+.05);
  q=mix(q,mix(vec3(l)*vec3(1.22,.95,.52)+vec3(.03,.0,-.02),q,.25),leaf*uMood.y);q=mix(q,mix(vec3(.70,.75,.86),vec3(.95,.965,.99),smoothstep(.35,.8,l)),leaf*uMood.x*.9);c.rgb=q*c.a;}
 o=c*uAlpha;}`;

/** Картинка с живой водой. Прямоугольник в единицах мира, band - какая часть по высоте может быть водой. */
export class Water extends Mesh<Geometry, Shader> {
  constructor(wind: Wind, tex: Texture, x: number, y: number, w: number, h: number, band: [number, number] = [0, 1]) {
    const f = tex.uvs;
    super({
      geometry: new Geometry({ attributes: { aPosition: { buffer: new Float32Array([x, y, x + w, y, x + w, y + h, x, y + h]), format: 'float32x2' }, aUV: { buffer: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), format: 'float32x2' } }, indexBuffer: new Uint16Array([0, 1, 2, 0, 2, 3]) }),
      shader: new Shader({
        glProgram: program(WATER_V, WATER_F, 'water'), resources: {
          u: { uFrame: { value: new Float32Array([f.x0, f.y0, f.x1 - f.x0, f.y2 - f.y0]), type: 'vec4<f32>' }, uT: { value: 0, type: 'f32' }, uBand: { value: new Float32Array(band), type: 'vec2<f32>' }, uAlpha: { value: 1, type: 'f32' }, uMood: { value: new Float32Array(2), type: 'vec2<f32>' }, uEve: { value: 0, type: 'f32' } },
          uPic: tex.source, uPic2: tex.source, uNoise: wind.source,
        },
      }) as never,
    });
  }
  private seen_ = 1;
  /** Тот же вид вечером. */
  evening(tex: Texture) { (this.shader as Shader).resources.uPic2 = tex.source; }
  /** frost и gilt - насколько рисунок занесён снегом и позолочен осенью. */
  flow(t: number, alpha = this.seen_, frost = 0, gilt = 0, eve = 0) { const u = (this.shader as Shader).resources.u.uniforms; this.seen_ = alpha; u.uT = t % 2000; u.uAlpha = alpha; u.uMood = new Float32Array([frost, gilt]); u.uEve = eve; }
}

// ------------------------------------------------------------ небо: цвета с рисунка, а солнце, месяц и звёзды живые
const SKY_V = HEAD + VIEW + 'in vec2 aPosition;out vec2 vP;void main(){vP=aPosition;gl_Position=vec4((uProjectionMatrix*uWorldTransformMatrix*uTransformMatrix*vec3(aPosition,1.)).xy,0.,1.);}';
const SKY_F = HEAD + `in vec2 vP;out vec4 o;uniform vec3 uStops[12];uniform vec2 uSpan;uniform vec4 uSun;uniform vec4 uMoon;uniform float uStars;uniform float uT;
void main(){float t=clamp((vP.y-uSpan.x)/uSpan.y,0.,1.)*10.999;int i=int(t);vec3 c=mix(uStops[i],uStops[i+1],t-float(i));
 if(uStars>.01){vec2 g=vP*.036,q=floor(g);float h=fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453);vec2 d=fract(g)-.5-(vec2(fract(h*91.),fract(h*57.))-.5)*.7;
  c+=vec3(1.,.97,.90)*uStars*step(.80,h)*smoothstep(.030+.035*fract(h*33.),.0,length(d))*(.6+.4*sin(uT*(1.+fract(h*13.)*2.)+h*99.))*smoothstep(11.,5.,t);}
 if(uSun.w>.001){float r=length(vP-uSun.xy);c=mix(c,vec3(1.,.76,.46),uSun.w*(exp(-r*r/26000.)*.50+exp(-r/240.)*.22));c=mix(c,vec3(1.,.95,.74),uSun.w*(smoothstep(uSun.z+1.6,uSun.z-1.6,r)+.45*smoothstep(uSun.z*1.7,uSun.z,r)*step(uSun.z,r)));}
 if(uMoon.w>.001){vec2 m=vP-uMoon.xy;float r=length(m),k=length(m-vec2(uMoon.z*.45,-uMoon.z*.25));c=mix(c,vec3(.84,.82,1.),uMoon.w*exp(-r/90.)*.22);c=mix(c,vec3(1.,.97,.88),uMoon.w*smoothstep(uMoon.z+1.,uMoon.z-1.,r)*smoothstep(uMoon.z*.90-1.3,uMoon.z*.90+1.3,k));}
 o=vec4(c,1.);}`;
const rgb = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255);

/** Какой сейчас свет. h - час дня 0..24: зимой темнеет раньше, летом позже. */
export function sunlight(h: number, d = new Date()) {
  const day = (d.getTime() - new Date(d.getFullYear(), 0, 1).getTime()) / 864e5, set = 18.6 + 1.6 * Math.sin((day - 80) / 365 * 2 * Math.PI), rise = 49.4 - set, up = h < 12 ? h + 24 : h;
  const ramp = (a: number, b: number) => { const t = Math.max(0, Math.min(1, (up - a) / (b - a))); return t * t * (3 - 2 * t); };
  return {
    eve: .88 * ramp(set - 1.7, set - .2) * (1 - ramp(rise - .7, rise + 1.1)), night: ramp(set + .7, set + 2.2) * (1 - ramp(rise - 2, rise - .6)),
    sun: up < rise - 3 ? 1 - (up - (set - 2.3)) / 2.5 : (up - (rise - .3)) / 2.2, moon: Math.max(0, Math.min(1, (up - set - .8) / 1.6)) * (1 - ramp(rise - 1.6, rise - .6)),
  };
}
const NIGHT = [[.25, .26, .40], [.92, .78, .82]];                  // верх и низ ночного неба до общего ночного света
export class Sky extends Mesh<Geometry, Shader> {
  private now = new Float32Array(36); private day: number[]; private eveA: number[]; private fresh = true;
  /** Есть ли у нынешнего горизонта свой вечерний рисунок. */
  own = 0;
  constructor() {
    super({
      geometry: new Geometry({ attributes: { aPosition: { buffer: new Float32Array([-2600, TOP - 900, 2600, TOP - 900, 2600, HORIZON - 40, -2600, HORIZON - 40]), format: 'float32x2' } }, indexBuffer: new Uint16Array([0, 1, 2, 0, 2, 3]) }),
      shader: new Shader({ glProgram: program(SKY_V, SKY_F, 'sky'), resources: { u: {
        uStops: { value: new Float32Array(36), type: 'vec3<f32>', size: 12 }, uSpan: { value: new Float32Array([TOP, 718 * .36]), type: 'vec2<f32>' }, uSun: { value: new Float32Array(4), type: 'vec4<f32>' }, uMoon: { value: new Float32Array(4), type: 'vec4<f32>' }, uStars: { value: 0, type: 'f32' }, uT: { value: 0, type: 'f32' },
      } } }) as never,
    });
    this.day = this.eveA = Array.from({ length: 12 }, (_, i) => [lerp(.62, .90, i / 11), lerp(.77, .92, i / 11), .985]).flat();
  }
  /** Цвета неба сверху вниз с рисунка горизонта. */
  dress(day?: string[], eve?: string[]) { if (day) { this.day = day.flatMap(rgb); this.eveA = eve ? eve.flatMap(rgb) : this.day; this.own = eve ? 1 : 0; } }
  /** w - ширина видимой части мира. */
  tick(dt: number, t: number, w: number, l: { eve: number; night: number; sun: number; moon: number }, gloom: number, snow: number) {
    const u = (this.shader as Shader).resources.u.uniforms, k = Math.min(1, l.eve / .88), q = this.fresh ? 1 : Math.min(1, dt * 1.2); this.fresh = false;
    const stops = u.uStops as Float32Array;
    for (let i = 0; i < 36; i++) { let v = lerp(lerp(this.day[i], this.eveA[i], k), NIGHT[0][i % 3] + (NIGHT[1][i % 3] - NIGHT[0][i % 3]) * (Math.floor(i / 3) / 11) ** 1.6, l.night); v = lerp(v, [.74, .78, .84][i % 3] * (1 - .35 * k), gloom * .75); this.now[i] += (v - this.now[i]) * q; stops[i] = this.now[i]; }
    u.uStops = new Float32Array(stops); u.uT = t % 4000;
    const s = l.sun, on = (s > -.25 && s < 1 ? Math.min(1, (1 - s) * 4) * Math.min(1, (s + .25) * 5) : 0) * (1 - gloom) * (1 - .35 * snow);
    u.uSun = new Float32Array([-w * .19 + Math.min(1, Math.max(0, 1 - s)) * w * .04, TOP + 214 - s * 210, 25, on]);
    u.uMoon = new Float32Array([w * .27, TOP + 205 - 160 * Math.min(1, l.moon), 17, Math.min(1, l.moon * 1.5) * (1 - gloom)]); u.uStars = l.night * (1 - gloom);
  }
}

// ------------------------------------------------------------ мягкий свет
const QUAD_V = HEAD + 'in vec2 aPosition;out vec2 v;void main(){v=aPosition*.5+.5;gl_Position=vec4(aPosition,0.,1.);}';
const SCREEN_V = HEAD + 'in vec2 aPosition;out vec2 v;void main(){v=vec2(aPosition.x*.5+.5,.5-aPosition.y*.5);gl_Position=vec4(aPosition,0.,1.);}';
const DOWN_F = HEAD + 'in vec2 v;out vec4 o;uniform sampler2D uPic;uniform vec2 uStep;vec3 g(float x,float y){vec4 c=texture(uPic,v+uStep*vec2(x,y));return c.rgb/max(c.a,.4);}void main(){o=vec4(.25*(g(-1.,-1.)+g(1.,-1.)+g(-1.,1.)+g(1.,1.)),1.);}';
const BLUR_F = HEAD + 'in vec2 v;out vec4 o;uniform sampler2D uPic;uniform vec2 uStep;void main(){o=texture(uPic,v)*.227+(texture(uPic,v+uStep*1.385)+texture(uPic,v-uStep*1.385))*.316+(texture(uPic,v+uStep*3.231)+texture(uPic,v-uStep*3.231))*.0702;}';
const LIGHT_F = HEAD + LIB + `in vec2 v;out vec4 o;uniform sampler2D uScene;uniform sampler2D uGlow;uniform vec4 uCam;uniform float uT;uniform float uEve;uniform float uShape;uniform vec2 uMood;uniform vec2 uLate;
float L(vec3 c){return dot(c,vec3(.3,.55,.15));}
vec3 scr(vec3 a,vec3 b){return 1.-(1.-a)*(1.-b);}
void main(){vec4 s0=texture(uScene,v);vec3 c0=s0.rgb/max(s0.a,.4),glow=texture(uGlow,v).rgb;vec2 w=uCam.xy+v*uCam.zw;
 float ember=clamp(2.-2.*s0.a,0.,1.);                                // светящиеся окна и огонь отмечены прозрачностью кадра
 float below=smoothstep(-470.,-310.,w.y),cloud=cloudAt(w)*below,haze=smoothstep(0.,-630.,w.y),own=uLate.x*(1.-smoothstep(-400.,-210.,w.y));
 vec2 s=vec2(v.x*uShape,v.y);                                       // лучи солнца из левого верхнего угла
 vec2 r0=s-vec2(-.12,-.14);float an=atan(r0.y,r0.x);
 float rays=smoothstep(.44,.80,textureLod(uNoise,vec2(an*7.+uT*.03,uT*.055)/64.,0.).r*.6+textureLod(uNoise,vec2(an*17.-uT*.04,uT*.08+9.)/64.,0.).g*.4)*smoothstep(1.35,.1,length(r0))*(1.-uLate.y);
 vec3 c=mix(c0,glow,.07);c=scr(c,max(glow-.56,0.)*.46);
 float l=L(c),d=1.-l;c=mix(c,vec3(.60,.50,.72),d*d*.11);c=mix(c,c*vec3(1.045,1.01,.945),smoothstep(.35,.9,l));
 c*=mix(vec3(1.),vec3(.87,.905,.985),cloud);
 c=scr(c,vec3(1.,.93,.74)*rays*.22*(1.-uMood.x));c=mix(c,vec3(.93,.975,1.),haze*.16);
 c=mix(vec3(L(c)),c,1.07);c=pow(max(c,0.),vec3(.975))*.99+.006;
 c.b+=max(min(c.r,c.g)-c.b,0.)*.22;c.r+=max(c.g-max(c.r,c.b),0.)*.2;                                     // зелень мягкая, пастельная, а красное и синее остаются яркими
 if(uEve>.001){vec3 e=mix(c0,glow,.08);e=mix(vec3(L(e)),e,1.06)*mix(vec3(1.07,.78,.57),vec3(.95,.79,.90),uMood.y);e=mix(e,e*e*(3.-2.*e),.34);float q=1.-L(e);e=mix(e,vec3(.36,.23,.44),q*q*.26);
  e*=mix(1.02,.82,cloud);e=scr(e,max(glow-.45,0.)*vec3(1.,.72,.42)*.75);e=scr(e,vec3(1.,.70,.36)*rays*.52);
  e=scr(e,vec3(1.,.56,.30)*smoothstep(1.25,.0,length(r0))*.36*(1.-uLate.y));e=mix(e,vec3(1.,.80,.56),haze*.46);e=pow(max(e,0.),vec3(1.04));
  c=mix(c,e,uEve*(1.-own*.92));
  if(uLate.y>.001){                                                // лунная ночь: синяя, но всё видно, а огоньки тёплые
   vec3 n=mix(c0,glow,.10);n=mix(vec3(L(n)),n,.92)*mix(vec3(.50,.61,.88),vec3(.58,.66,.92),uMood.y);n=mix(n,n*vec3(.86,.90,1.),cloud*.5);
   n=scr(n,max(glow-.52,0.)*vec3(.9,.72,.42)*.8);n=mix(n,vec3(.40,.44,.70),haze*.22)+vec3(.01,.012,.03);
   c=mix(c,n,uLate.y*(1.-smoothstep(.62,.88,L(c0))*(1.-smoothstep(-560.,-500.,w.y))));}}
 c=mix(c,scr(c0*vec3(1.06,.92,.66),vec3(.20,.10,.0)),ember);
 // пасмурно: меньше солнца и цвета; снежная зима: чуть холоднее
 c=mix(c,mix(vec3(L(c)),c,.72)*vec3(.90,.94,1.0)*.95,uMood.x);c*=mix(vec3(1.),vec3(.975,.99,1.02),uMood.y*(1.-uEve));
 vec2 k=v-.5;c*=1.-dot(k,k)*mix(.10,.22,uEve);
 o=vec4(c+(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*.008,1.);}`;

/** Слабому устройству вместо всего этого один слой цвета поверх кадра: вечер золотой, ночь синяя. */
const VEIL_F = HEAD + 'in vec2 v;out vec4 o;uniform vec4 uCam;uniform vec3 uTint;uniform vec2 uLate;void main(){float own=uLate.x*(1.-uLate.y)*(1.-smoothstep(-400.,-210.,uCam.y+v.y*uCam.w));o=vec4(mix(uTint,vec3(1.),own*.92),1.);}';

function screenPass(vertex: string, fragment: string, name: string, resources: Record<string, unknown>, blend = false): { box: Container; shader: Shader } {
  const shader = new Shader({ glProgram: program(vertex, fragment, name), resources }), state = new State();
  state.blend = blend; state.depthTest = false;
  const box = new Container();
  box.addChild(new Mesh({ geometry: new Geometry({ attributes: { aPosition: { buffer: new Float32Array([-1, -1, 3, -1, -1, 3]), format: 'float32x2' } } }), shader: shader as never, state }) as never);
  return { box, shader };
}

/** Рисует мир через мягкий свет: свечение, лучи, дымка, тени облаков, вечером тёплое солнце. */
export class Light {
  on = true;
  eve = 0;                                              // 0 - день, 1 - вечер
  gloom = 0; cold = 0;                                  // пасмурно и холодно, 0..1
  night = 0; own = 0;                                   // ночь; у горизонта есть свой вечерний рисунок
  private scene: RenderTexture | null = null;
  private small: RenderTexture[] = [];
  private down; private blur; private final; private veil;
  private wind: Wind;
  private r: Renderer;
  constructor(r: Renderer, wind: Wind) {
    this.r = r; this.wind = wind;
    const step = () => ({ uStep: { value: new Float32Array(2), type: 'vec2<f32>' } });
    this.down = screenPass(QUAD_V, DOWN_F, 'down', { u: step(), uPic: Texture.WHITE.source });
    this.blur = screenPass(QUAD_V, BLUR_F, 'blur', { u: step(), uPic: Texture.WHITE.source });
    this.veil = screenPass(SCREEN_V, VEIL_F, 'veil', { u: { uCam: { value: new Float32Array(4), type: 'vec4<f32>' }, uTint: { value: new Float32Array(3), type: 'vec3<f32>' }, uLate: { value: new Float32Array(2), type: 'vec2<f32>' } } }, true);
    this.veil.box.children[0].blendMode = 'multiply';
    this.final = screenPass(SCREEN_V, LIGHT_F, 'light', {
      u: { uOff: { value: wind.off, type: 'vec4<f32>' }, uSky: { value: wind.sky, type: 'vec4<f32>' }, uCam: { value: new Float32Array(4), type: 'vec4<f32>' }, uT: { value: 0, type: 'f32' }, uEve: { value: 0, type: 'f32' }, uShape: { value: 1, type: 'f32' }, uMood: { value: new Float32Array(2), type: 'vec2<f32>' }, uLate: { value: new Float32Array(2), type: 'vec2<f32>' } },
      uScene: Texture.WHITE.source, uGlow: Texture.WHITE.source, uNoise: wind.source,
    });
  }
  private fit() {
    const { resolution, canvas } = this.r, cw = canvas.width / resolution, ch = canvas.height / resolution;
    if (this.scene && this.scene.width === cw && this.scene.height === ch && this.scene.source.resolution === resolution) return;
    this.drop();
    this.scene = RenderTexture.create({ width: cw, height: ch, resolution, antialias: resolution <= 2 });      // когда точек больше двух, зубчиков и так не видно
    for (const k of [4, 8, 8]) this.small.push(RenderTexture.create({ width: Math.max(1, Math.ceil(cw / k)), height: Math.max(1, Math.ceil(ch / k)), resolution: 1 }));
  }
  drop() {
    const none = Texture.WHITE.source;                      // шейдер не должен держать картинку, которую сейчас уничтожат
    this.down.shader.resources.uPic = this.blur.shader.resources.uPic = none; this.final.shader.resources.uScene = this.final.shader.resources.uGlow = none;
    this.scene?.destroy(true); this.scene = null; this.small.forEach(t => t.destroy(true)); this.small = [];
  }

  /** view: левый верхний угол экрана и его размер в единицах мира. */
  render(world: Container, over: Container, view: V4, sky: number[]) {
    const r = this.r;
    if (!this.on) {
      if (this.scene) this.drop();
      r.render({ container: world, clear: true, clearColor: sky as V4 });
      if (this.eve > .01 || this.night > .01) {
        const u = this.veil.shader.resources.u.uniforms;
        u.uCam = new Float32Array(view); u.uLate = new Float32Array([this.own, this.night]);
        u.uTint = new Float32Array([0, 1, 2].map(i => lerp(lerp(1, [1, .88, .71][i], this.eve), [.58, .67, .91][i], this.night)));
        r.render({ container: this.veil.box, clear: false });
      }
      r.render({ container: over, clear: false });
      return;
    }
    this.fit();
    const [a, b, c] = this.small, S = this.scene!;
    r.render({ container: world, target: S, clear: true, clearColor: sky as V4 });
    const pass = (p: { box: Container; shader: Shader }, from: RenderTexture, to: RenderTexture, sx: number, sy: number) => {
      p.shader.resources.uPic = from.source;
      p.shader.resources.u.uniforms.uStep = new Float32Array([sx, sy]);
      r.render({ container: p.box, target: to, clear: true });
    };
    pass(this.down, S, a, 1 / a.width / 2.6, 1 / a.height / 2.6);
    pass(this.down, a, b, 1 / a.width, 1 / a.height);
    pass(this.blur, b, c, 1 / b.width, 0); pass(this.blur, c, b, 0, 1 / b.height);
    pass(this.blur, b, c, 2.2 / b.width, 0); pass(this.blur, c, b, 0, 2.2 / b.height);
    const f = this.final.shader, u = f.resources.u.uniforms;
    f.resources.uScene = S.source; f.resources.uGlow = b.source;
    u.uCam = new Float32Array(view); u.uT = this.wind.t % 4000; u.uEve = this.eve; u.uShape = view[2] / view[3]; u.uMood = new Float32Array([this.gloom, this.cold]); u.uLate = new Float32Array([this.own, this.night]);
    r.render({ container: this.final.box, clear: true });
    r.render({ container: over, clear: false });
  }
}
