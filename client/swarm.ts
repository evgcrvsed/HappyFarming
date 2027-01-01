// Пачки цеха: тысячи одинаковых по устройству картинок за один вызов видеокарты. Груз на лентах, детали лент, значки и дроны - Swarm, ленты - Tracks, пол - Floor.
import { Buffer, BufferUsage, Geometry, GlProgram, Mesh, Shader, type TextureSource } from 'pixi.js';

const HEAD = '#version 300 es\nprecision highp float;\n', VIEW = 'uniform mat3 uProjectionMatrix;uniform mat3 uWorldTransformMatrix;uniform mat3 uTransformMatrix;\n';
const SPRITE_V = HEAD + VIEW + `in vec2 aQ;in vec4 aPos;in vec4 aSize;in vec4 aUV;out vec2 vUV;out float vA;
void main(){float c=cos(aPos.z),s=sin(aPos.z);vec2 p=(aQ-aSize.zw)*aSize.xy;p=vec2(p.x*c-p.y*s,p.x*s+p.y*c)+aPos.xy;vUV=mix(aUV.xy,aUV.zw,aQ);vA=aPos.w;gl_Position=vec4((uProjectionMatrix*uWorldTransformMatrix*uTransformMatrix*vec3(p,1.)).xy,0.,1.);}`;
const SPRITE_F = HEAD + `in vec2 vUV;in float vA;out vec4 o;uniform sampler2D uPic;uniform vec4 uTint;
void main(){vec4 c=texture(uPic,vUV);o=vec4(c.rgb*uTint.rgb,c.a)*vA*uTint.a;}`;
const quad = () => new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), FACES = new Uint16Array([0, 1, 2, 0, 2, 3]), SIZE = 12;
/** Кусок листа: где он в долях листа и какого размера в точках игры. */
export interface Bit { u0: number; v0: number; u1: number; v1: number; w: number; h: number }

export class Swarm {
  view: Mesh<Geometry, Shader>; private data = new Float32Array(SIZE * 64); private buf: Buffer; private n = 0; private shader: Shader; tint = new Float32Array([1, 1, 1, 1]);
  constructor(source: TextureSource) {
    this.buf = new Buffer({ data: this.data, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST });
    const stride = SIZE * 4, at = (offset: number) => ({ buffer: this.buf, format: 'float32x4' as const, stride, offset, instance: true });
    this.shader = new Shader({ glProgram: GlProgram.from({ vertex: SPRITE_V, fragment: SPRITE_F, name: 'swarm' }), resources: { u: { uTint: { value: this.tint, type: 'vec4<f32>' } }, uPic: source } });
    this.view = new Mesh({ geometry: new Geometry({ attributes: { aQ: { buffer: quad(), format: 'float32x2' }, aPos: at(0), aSize: at(16), aUV: at(32) }, indexBuffer: FACES, instanceCount: 0 }), shader: this.shader as never }) as never;
  }
  source(s: TextureSource) { this.shader.resources.uPic = s; }
  begin() { this.n = 0; }
  /** x, y - где опора, ax, ay - какая точка картинки на ней, доли. k - масштаб, r - поворот, a - прозрачность. */
  add(b: Bit, x: number, y: number, k = 1, r = 0, a = 1, ax = .5, ay = .5, kx = k) {
    const i = this.n * SIZE; if (i + SIZE > this.data.length) { const d = new Float32Array(this.data.length * 2); d.set(this.data); this.data = d; }
    const d = this.data; d[i] = x; d[i + 1] = y; d[i + 2] = r; d[i + 3] = a; d[i + 4] = b.w * kx; d[i + 5] = b.h * k; d[i + 6] = ax; d[i + 7] = ay; d[i + 8] = b.u0; d[i + 9] = b.v0; d[i + 10] = b.u1; d[i + 11] = b.v1; this.n++;
  }
  end() { if (this.buf.data !== this.data) this.buf.data = this.data; else if (this.n) this.buf.update(this.n * SIZE * 4); this.view.geometry.instanceCount = this.n; this.view.visible = this.n > 0; }
  get count() { return this.n; }
  destroy() { this.view.destroy(); }
}

// ------------------------------------------------------------ ленты: рисуются формулой, поэтому чёткие при любом увеличении
const BELT_V = HEAD + VIEW + `in vec2 aQ;in vec4 aBelt;out vec2 vP;flat out vec2 vK;
void main(){vec2 q=(aQ-.5)*1.004;float a=aBelt.z*1.5707963,c=cos(a),s=sin(a);vP=q;vK=vec2(mod(aBelt.w,4.),floor(aBelt.w/4.));vec2 p=vec2(q.x*c-q.y*s,q.x*s+q.y*c)*64.+aBelt.xy;gl_Position=vec4((uProjectionMatrix*uWorldTransformMatrix*uTransformMatrix*vec3(p,1.)).xy,0.,1.);}`;
const BELT_F = HEAD + `in vec2 vP;flat in vec2 vK;out vec4 o;uniform vec4 uTint;uniform float uT;
void main(){
 vec2 p=vP;float s,a,cut=1.;
 if(vK.x<.5){s=p.x+.5;a=p.y;}else{if(vK.x>1.5)p.y=-p.y;vec2 v=vec2(.5)-p;float r=length(v);s=atan(v.y,v.x)/1.5707963;a=.5-r;if(vK.x>1.5)a=-a;float w=fwidth(r);cut=1.-smoothstep(.985-w,.985+w,r);}
 float e=abs(a),w=max(fwidth(e),.004);bool fast=vK.y>.5;
 vec3 band=fast?vec3(.37,.50,.63):vec3(.50,.445,.42),mark=fast?vec3(.70,.84,.96):vec3(.74,.67,.60),rail=fast?vec3(.90,.73,.40):vec3(.79,.62,.44);
 float run=s*2.-uT*(fast?8.:4.);
 vec3 c=band*(1.-.20*smoothstep(.26,.41,e));
 c*=1.-.07*smoothstep(.40,.5,abs(fract(s*4.-uT*(fast?16.:8.))-.5));                       // полоски полотна
 float f=fract(run+e*1.7),fw=max(fwidth(run)+w*1.7,.01),bar=smoothstep(0.,fw,f)*(1.-smoothstep(.24,.24+fw,f))*(1.-smoothstep(.255-w,.255+w,e));c=mix(c,mark,bar*.75*(1.-smoothstep(.35,.8,fw)));      // стрелки, издалека исчезают
 float edge=smoothstep(.41-w,.41+w,e);vec3 g=rail*(1.+.22*smoothstep(.44,.455,e)-.26*smoothstep(.47,.5,e));g*=1.-.35*(1.-smoothstep(.41,.425,e));c=mix(c,g,edge);
 o=vec4(c*uTint.rgb,1.)*cut*uTint.a;}`;
export class Tracks {
  view: Mesh<Geometry, Shader>; private buf: Buffer; private shader: Shader; tint = new Float32Array([1, 1, 1, 1]);
  constructor() {
    this.buf = new Buffer({ data: new Float32Array(4), usage: BufferUsage.VERTEX | BufferUsage.COPY_DST });
    this.shader = new Shader({ glProgram: GlProgram.from({ vertex: BELT_V, fragment: BELT_F, name: 'belts' }), resources: { u: { uTint: { value: this.tint, type: 'vec4<f32>' }, uT: { value: 0, type: 'f32' } } } });
    this.view = new Mesh({ geometry: new Geometry({ attributes: { aQ: { buffer: quad(), format: 'float32x2' }, aBelt: { buffer: this.buf, format: 'float32x4', stride: 16, offset: 0, instance: true } }, indexBuffer: FACES, instanceCount: 0 }), shader: this.shader as never }) as never;
  }
  /** list: x и y середины клетки в точках, поворот, форма (0 прямо, 1 направо, 2 налево) плюс 4 у быстрой. */
  set(list: number[]) { if (list.length) this.buf.data = new Float32Array(list); this.view.geometry.instanceCount = list.length / 4; this.view.visible = list.length > 0; }
  time(t: number) { this.shader.resources.u.uniforms.uT = t % 1000; }
}

// ------------------------------------------------------------ пол цеха: плиты, разметка, пятна, полоса у стен, свет ламп ночью и окон днём
const FLOOR_V = HEAD + VIEW + `in vec2 aPosition;out vec2 vP;
void main(){vP=aPosition;gl_Position=vec4((uProjectionMatrix*uWorldTransformMatrix*uTransformMatrix*vec3(aPosition*64.,1.)).xy,0.,1.);}`;
const FLOOR_F = HEAD + `in vec2 vP;out vec4 o;uniform vec4 uTint;uniform vec2 uSize;uniform vec4 uLight;uniform float uGrid;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
void main(){
 vec2 c=vP,px=fwidth(c);float far=smoothstep(.02,.09,px.x);
 vec2 slab=floor(c*.5);float n=noise(c*.55),m=noise(c*.13+9.);
 vec3 a=mix(vec3(.765,.70,.625),vec3(.865,.81,.73),clamp(hash(slab)*.55+n*.45,0.,1.));
 a*=1.-.10*smoothstep(.55,.85,m);a*=1.+.035*(noise(c*5.)-.5)*(1.-far);
 vec2 q=abs(fract(c*.5)-.5);float seam=max(smoothstep(.5-.012-px.x*.5,.5-px.x*.1,q.x),smoothstep(.5-.012-px.y*.5,.5-px.y*.1,q.y));a*=1.-.16*seam*(1.-far*.7);
 // крупная разметка: дорожки через каждые шестнадцать клеток, чтобы большой цех не казался пустым
 vec2 z=abs(fract(c/16.+.5)-.5)*16.;float dash=max((1.-smoothstep(.05,.05+px.x,abs(z.x-.06)))*step(.35,fract(c.y*.5)),(1.-smoothstep(.05,.05+px.y,abs(z.y-.06)))*step(.35,fract(c.x*.5)));a=mix(a,vec3(.96,.86,.60),dash*.42);
 // чёрно-жёлтый край
 vec2 d2=min(c,uSize-c);float d=min(d2.x,d2.y);float s=fract((c.x+c.y)*.9),k=smoothstep(.0,.06,s)*(1.-smoothstep(.5,.56,s));float rim=1.-smoothstep(.20,.20+px.x,d);a=mix(a,mix(vec3(.42,.36,.35),vec3(.95,.76,.33),k),rim*.9);
 // сетка, пока строим
 if(uGrid>0.){vec2 g=abs(fract(c)-.5);float l=max(smoothstep(.5-px.x*1.3,.5,g.x),smoothstep(.5-px.y*1.3,.5,g.y));a=mix(a,vec3(.40,.28,.22),l*.34*uGrid*(1.-smoothstep(.10,.22,px.x)));}
 // свет: днём косые пятна от окон у стены, ночью круги под лампами
 float w=c.y*.42+c.x,win=smoothstep(.9,1.25,mod(w,5.))*(1.-smoothstep(3.75,4.1,mod(w,5.)))*(1.-smoothstep(3.2,6.2,c.y))*smoothstep(.1,.5,c.y);win*=1.-.5*step(.93,fract(mod(w,5.)*1.18));a+=vec3(.16,.13,.07)*win*uLight.x;
 vec2 lp=(fract((c+vec2(0.,2.))/vec2(12.,10.))-.5)*vec2(12.,10.);float pool=exp(-dot(lp,lp)/14.);a*=mix(vec3(1.),mix(vec3(.60,.57,.72),vec3(1.14,1.00,.80),pool),uLight.y);
 a*=1.-.22*(1.-smoothstep(0.,1.3,c.y));                                                    // тень у стены
 o=vec4(a*uTint.rgb,1.)*uTint.a;}`;
export class Floor {
  view: Mesh<Geometry, Shader>; private shader: Shader;
  constructor() {
    this.shader = new Shader({ glProgram: GlProgram.from({ vertex: FLOOR_V, fragment: FLOOR_F, name: 'floor' }), resources: { u: { uTint: { value: new Float32Array([1, 1, 1, 1]), type: 'vec4<f32>' }, uSize: { value: new Float32Array([1, 1]), type: 'vec2<f32>' }, uLight: { value: new Float32Array(4), type: 'vec4<f32>' }, uGrid: { value: 0, type: 'f32' } } } });
    this.view = new Mesh({ geometry: new Geometry({ attributes: { aPosition: { buffer: new Float32Array(8), format: 'float32x2' } }, indexBuffer: new Uint16Array([0, 1, 2, 0, 2, 3]) }), shader: this.shader as never }) as never;
  }
  get u() { return this.shader.resources.u.uniforms as { uTint: Float32Array; uSize: Float32Array; uLight: Float32Array; uGrid: number }; }
  size(w: number, h: number) { this.u.uSize = new Float32Array([w, h]); this.view.geometry.getBuffer('aPosition').data = new Float32Array([0, 0, w, 0, w, h, 0, h]); }
}
