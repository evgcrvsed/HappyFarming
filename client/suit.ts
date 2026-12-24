// Костюм: все вещи человека с одной стороны, разрезанные на части тела и привязанные к костям.
// Вещи нарисованы на одном и том же манекене, поэтому просто ложатся друг на друга. Руки, ноги, тело и голова вырезаются из них по чертежу
// и складываются в один лист, а сверху идёт сетка треугольников: каждый её узел держится за одну, две или три кости.
import { paintOf, wear, type Doll, type Slot, type Wear } from '../shared/wear.ts';
import { rgbOf, sheet, type Closet, type Cut } from './closet.ts';
import { BONE, flat, REST, SPOTS, type View } from './rig.ts';

type Ink = CanvasRenderingContext2D;
const nav = navigator as Navigator & { deviceMemory?: number }, weak = (nav.deviceMemory || 8) < 4 || (nav.hardwareConcurrency || 8) < 4;
/** Точек листа на единицу клетки: у тела и у головы. На лицо смотрят чаще всего, поэтому оно подробнее. */
const BODY = weak ? 1 : 1.25, HEAD = weak ? 1.5 : 2;
const GAP = 8, WIDE = weak ? 512 : 640;

const soft = (v: number) => v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v);

// ------------------------------------------------------------ чертёж: где чья часть
interface Limb { x: number[]; y: number[]; at: number[] }
const limb = (view: View, ...names: string[]): Limb => {
  const x = names.map(n => REST[view][n][0]), y = names.map(n => REST[view][n][1]), at = [0];
  for (let i = 1; i < x.length; i++) at.push(at[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]));
  return { x, y, at };
};
const LIMBS = Object.fromEntries((['f', 'b'] as const).map(v => [v, {
  al: limb(v, 'shoulder_l', 'elbow_l', 'wrist_l', 'hand_l'), ar: limb(v, 'shoulder_r', 'elbow_r', 'wrist_r', 'hand_r'),
  ll: limb(v, 'hip_l', 'knee_l', 'ankle_l', 'toe_l'), lr: limb(v, 'hip_r', 'knee_r', 'ankle_r', 'toe_r'), back: limb(v, 'neck', 'chest', 'pelvis'),
}])) as Record<View, Record<'al' | 'ar' | 'll' | 'lr' | 'back', Limb>>;
const HIT = { d: 0, s: 0, out: 0 };
/** Расстояние до ломаной, путь вдоль неё от первого сустава и с какой мы стороны: out больше нуля - снаружи, дальше от тела. */
function near(l: Limb, x: number, y: number) {
  const n = l.x.length - 1;
  HIT.d = 1e9;
  for (let i = 0; i < n; i++) {
    const dx = l.x[i + 1] - l.x[i], dy = l.y[i + 1] - l.y[i], len = l.at[i + 1] - l.at[i], t = ((x - l.x[i]) * dx + (y - l.y[i]) * dy) / (len * len), c = t < 0 ? 0 : t > 1 ? 1 : t, d = Math.hypot(x - l.x[i] - dx * c, y - l.y[i] - dy * c);
    if (d < HIT.d) { HIT.d = d; HIT.s = l.at[i] + (!i && t < 0 || i === n - 1 && t > 1 ? t : c) * len; HIT.out = ((x - l.x[i]) * dy - (y - l.y[i]) * dx) * (l.x[0] > 160 ? 1 : -1); }
  }
  return HIT;
}
const HX = 159, HY = 115;                                              // середина головы
/** Нижний край тела: ниже него начинаются ноги. */
const hem = (x: number) => 238 - Math.abs(x - 160) * .55;

/** Расстояния до частей тела на грубой сетке: по ним режутся все вещи. */
interface Field { al: Float32Array; ar: Float32Array; sl: Float32Array; sr: Float32Array; ol: Uint8Array; or: Uint8Array; ll: Float32Array; lr: Float32Array; t: Float32Array; inside: Float32Array }
const FX = 36, FY = 60, FW = 124, FH = 134, STEP = 2;                  // клетка сетки - две единицы
const FIELDS: Partial<Record<View, Field>> = {};
function field(view: View): Field {
  const old = FIELDS[view];
  if (old) return old;
  const n = FW * FH, make = () => new Float32Array(n), f: Field = { al: make(), ar: make(), sl: make(), sr: make(), ol: new Uint8Array(n), or: new Uint8Array(n), ll: make(), lr: make(), t: make(), inside: make() }, L = LIMBS[view];
  for (let j = 0, i = 0; j < FH; j++) for (let k = 0; k < FW; k++, i++) {
    const x = FX + (k + .5) * STEP, y = FY + (j + .5) * STEP;
    near(L.al, x, y); f.al[i] = HIT.d - 11; f.sl[i] = HIT.s; f.ol[i] = +(HIT.out > 0); near(L.ar, x, y); f.ar[i] = HIT.d - 11; f.sr[i] = HIT.s; f.or[i] = +(HIT.out > 0);
    f.ll[i] = near(L.ll, x, y).d - 13; f.lr[i] = near(L.lr, x, y).d - 13;
    const body = near(L.back, x, y).d - 12 - 13 * soft((y - 158) / 20);
    f.t[i] = Math.min(body, f.ll[i], f.lr[i]);
    f.inside[i] = Math.min(f.t[i], f.al[i], f.ar[i], (Math.hypot((x - HX) / 46, (y - HY) / 46.5) - 1) * 46);
  }
  return FIELDS[view] = f;
}

/** Что мы знаем о форме вещи. reach - докуда идёт левый и правый рукав, thick - насколько рукав может быть толще руки, snug - насколько левый и правый толще со стороны тела: дальше это уже бок, edge - как расходится подол.
 *  skirt - до какой высоты ткань не делится на штанины (0 - это не юбка), legs - ниже есть штанины. own - какой ноге принадлежит клетка, span - где эти половины по ширине. rim - верх голенища спереди, cuff - где там его левый и правый края.
 *  end - нижний край. tint - где ткань цвета рукава, если рукав от бока иначе не отличить. slit - по какую сторону шва под рукавом лежит клетка. top - верхний край шапки, которая приминает волосы. tag - чем отличать трафареты. */
interface Shape { tag: string; reach: [number, number]; thick: number; snug: [number, number]; edge: [number, number]; skirt: number; legs: boolean; own: Uint8Array | null; span: number[]; rim: [number, number]; cuff: number[]; end: number; tint: Uint8Array | null; slit: Float32Array | null; top: Float32Array | null }
const PLAIN: Shape = { tag: '', reach: [99, 99], thick: 23, snug: [23, 23], edge: [.3, .3], skirt: 0, legs: false, own: null, span: [160, 222, 98, 160], rim: [0, 0], cuff: [0, 0, 0, 0], end: 0, tint: null, slit: null, top: null };
const BARE: Shape = { ...PLAIN, thick: 2 }, SLEEVED: Shape = { ...BARE, tag: 's' };      // голая рука и рука, у которой плечо под рукавом
const LONG = 45;                                                       // рукав до запястья

/** Насколько точка ближе к руке, чем к телу: больше нуля - это рука или рукав. */
function lean(f: Field, i: number, x: number, y: number, p: Shape, front: boolean): number {
  const isL = f.al[i] < f.ar[i], a = isL ? f.al[i] : f.ar[i], q = isL ? 0 : 1;
  if (p.tint) return p.tint[i] ? 9 : -9;
  let b = p.slit ? p.slit[i] : 0;
  if (!b) { b = Math.min(f.t[i] - a, ((isL ? f.ol[i] : f.or[i]) ? p.thick : p.snug[q]) - a); if (y > 212) b = Math.min(b, flare(x, y, p, front)); }
  if (p.reach[q] < LONG) b = Math.min(b, p.reach[q] + (p.reach[q] > 0 ? 22 : 2) - (isL ? f.sl[i] : f.sr[i]));
  return b;
}
/** Насколько точка за краем расходящегося подола. */
const flare = (x: number, y: number, p: Shape, front: boolean) => Math.abs(x - 160) - 28 - (y - 212) * p.edge[x > 160 === front ? 0 : 1];

/** Есть ли отмеченная клетка в трёх шагах от этой. */
const close = (mark: Uint8Array, i: number) => { for (let v = -3; v < 4; v++) for (let u = -3; u < 4; u++) if (mark[i + v * FW + u]) return true; return false; };

type Kind = 'l' | 'r' | 'trunk' | 'torso' | 'inner' | 'front' | 'hole' | 'all' | 'nape' | 'strap';
const STENCILS = new Map<string, HTMLCanvasElement>();
/** Трафарет: где он непрозрачный, там вещь принадлежит этой части. l и r - руки, trunk - всё, кроме рук, torso - тело без ног, inner - внутри манекена, front - что лежит спереди на теле, hole - где рука заслоняла тело, а с p и подол, all - где манекен заслонял вещь за спиной, nape - вокруг головы, strap - грудь и плечи, где лежат лямки. */
function stencil(view: View, kind: Kind, p: Shape | null = null): HTMLCanvasElement {
  const id = view + kind + (p ? `${p.tag}${p.thick}|${p.snug}|${p.reach.map(v => v < LONG ? Math.round(v / 6) : 'x')}|${p.edge.map(v => Math.round(v * 8))}` : '-'), old = STENCILS.get(id);
  if (old) return old;
  const f = field(view), [c, g] = sheet(FW, FH), px = g.createImageData(FW, FH), d = px.data, R = REST[view], front = view === 'f';
  for (let j = 0, i = 0; j < FH; j++) for (let k = 0; k < FW; k++, i++) {
    const x = FX + (k + .5) * STEP, y = FY + (j + .5) * STEP;
    let v = 0;
    if (kind === 'inner') v = 1 - soft(f.inside[i] / 3);
    else if (kind === 'strap') v = (1 - soft((f.inside[i] + 2.5) / 3)) * soft((212 - y) / 6);
    else if (kind === 'nape') v = soft((63 - Math.hypot(x - HX, y - HY)) / 4) * soft((160 - y) / 6);
    else if (kind === 'front') v = 1 - soft((f.inside[i] + 7) / 4);
    else if (kind === 'all') v = soft((5 - f.inside[i]) / 3);
    else if (kind === 'hole') { const isL = f.al[i] < f.ar[i]; v = Math.max(soft((5 - (isL ? f.al[i] : f.ar[i])) / 3), p?.tint && close(p.tint, i) ? 1 : 0) * Math.max(soft((3 - f.t[i]) / 3), p ? p.tint ? 1 : soft(((isL ? f.sl[i] : f.sr[i]) - 30) / 8) : 0); }
    else {
      const b = p ? lean(f, i, x, y, p, front) : -99, rl = Math.hypot(x - R.shoulder_l[0], y - R.shoulder_l[1]), rr = Math.hypot(x - R.shoulder_r[0], y - R.shoulder_r[1]);
      if (kind === 'l' || kind === 'r') { const q = R[`shoulder_${kind}`], out = q[0] > 160 ? 4 : -4; v = Math.max(kind === 'l' === f.al[i] < f.ar[i] ? soft((b + 1) / 3) : 0, p && p !== SLEEVED && !p.tint ? 1 - soft((Math.hypot(x - q[0] - out, y - q[1] - 1) - 4) / 5) : 0); }
      else { v = Math.max(soft((4 - b) / 3), 1 - soft((Math.min(rl, rr) - 9) / 3)); if (kind === 'torso') v *= 1 - soft((y - hem(x) + 4) / 7); }
    }
    d[i * 4 + 3] = v * 255 + .5;
  }
  g.putImageData(px, 0, 0);
  if (STENCILS.size > 160) STENCILS.clear();
  STENCILS.set(id, c);
  return c;
}
let scrap: [HTMLCanvasElement, Ink] | null = null;
/** Трафарет ноги: своя половина ткани, без рук и всего, что выше таза. p - форма вещи с рукавами, own - чья какая клетка, fat - с нахлёстом, чтобы между штанинами не светилась щель, from - выше не нужно. */
function legCut(view: View, q: 'l' | 'r', own: Uint8Array | null, p: Shape | null, fat: boolean, from = 0): HTMLCanvasElement {
  const f = field(view), [c, g] = scrap ??= sheet(FW, FH), px = g.createImageData(FW, FH), d = px.data, me = q === 'l' ? 1 : 2, mine = q === 'l' ? f.ll : f.lr, other = q === 'l' ? f.lr : f.ll, top = Math.max(from, REST[view][`hip_${q}`][1] - 18), front = view === 'f';
  for (let j = Math.floor((top - FY) / STEP), i = j * FW; j < FH; j++) for (let k = 0; k < FW; k++, i++) {
    const x = FX + (k + .5) * STEP, y = FY + (j + .5) * STEP;
    let v = own ? own[i] === me || fat && (own[i - 1] === me || own[i + 1] === me || own[i - FW] === me || own[i + FW] === me) ? 1 : 0 : soft((other[i] - mine[i] + 3) / 3);
    if (!v) continue;
    v *= soft((y - top) / 4);
    if (p) v *= soft((4 - lean(f, i, x, y, p, front)) / 3);
    d[i * 4 + 3] = v * 255 + .5;
  }
  g.putImageData(px, 0, 0);
  return c;
}

// ------------------------------------------------------------ форма вещи по её картинке
const SHAPES = new Map<string, Shape>();
/** Венки, повязки и короны надевают поверх причёски, остальные шапки её приминают. */
const OPEN = new Set(['daisy', 'poppy', 'bow', 'band', 'phones', 'crown', 'flower'].map(s => 'hat/' + s));

/** Костюмы с круглыми боками, где рукав отличается от бока только цветом. */
const ROUND = new Set(['full/pumpkin', 'full/lady']);
/** Рукава висят до бёдер. */
const WIDE_SLEEVE = new Set(['full/kimono', 'full/wizard', 'under/robe']);
/** Лепестки и оборки: просвет между ними это ещё не штанины. */
const PETAL = new Set(['full/sunf', 'bottom/sunf', 'bottom/tutu', 'bottom/leaf', 'bottom/petal']);

/** Какой ноге принадлежит каждая клетка и где половины по ширине: идём по ткани от обеих ног сразу, и кто дошёл первым, того и клетка. Так соседние ботинки не режут друг друга. */
function share(view: View, cloth: (x: number, y: number) => boolean): [Uint8Array, number[]] {
  const f = field(view), n = FW * FH, own = new Uint8Array(n), on = new Uint8Array(n), q = new Int32Array(n), span = [999, -999, 999, -999]; let head = 0, tail = 0;
  for (let i = 0; i < n; i++) {
    on[i] = cloth(FX + (i % FW + .5) * STEP, FY + ((i / FW | 0) + .5) * STEP) ? 1 : 0;
    if (on[i] && Math.min(f.ll[i], f.lr[i]) < -7) { own[i] = f.ll[i] < f.lr[i] ? 1 : 2; q[tail++] = i; }
  }
  const next = (i: number, by: number, free: boolean) => { if (i >= 0 && i < n && !own[i] && (free || on[i])) { own[i] = by; q[tail++] = i; } };
  for (const free of [false, true]) {                                  // сначала по ткани, потом вокруг неё
    head = 0;
    while (head < tail) { const i = q[head++], by = own[i], k = i % FW; if (k) next(i - 1, by, free); if (k < FW - 1) next(i + 1, by, free); next(i - FW, by, free); next(i + FW, by, free); }
  }
  for (let i = (206 - FY) / STEP * FW; i < n; i++) if (on[i]) { const x = FX + i % FW * STEP, o = own[i] * 2 - 2; span[o] = Math.min(span[o], x); span[o + 1] = Math.max(span[o + 1], x + STEP); }
  return [own, span];
}

/** Где рукав отходит от бока. Снизу он провисает дальше от руки, чем сверху, поэтому режем не по толщине, а как шов: от подмышки к месту, где между рукавом и боком открывается просвет, а ниже по самому просвету.
 *  deep - насколько рукав может свисать ниже ладони. Просвета нет - ведём шов к углу, где нижний край рукава упирается в бок. Для каждой клетки: больше нуля - рукав, меньше - бок, ноль - шва здесь нет, пусть решает толщина. */
function slits(view: View, on: (x: number, y: number) => boolean, deep: number): Float32Array | null {
  const f = field(view), L = LIMBS[view], out = new Float32Array(FW * FH); let any = false;
  for (const l of [L.al, L.ar]) {
    const side = l.x[0] > 160 ? 1 : -1, cell = (u: number, j: number) => j * FW + Math.max(0, Math.min(FW - 1, Math.floor((160 + side * u - FX) / STEP))), row = (y: number) => Math.floor((y - FY) / STEP), cut = new Float32Array(FH), rim = new Float32Array(FH), last = row(l.y[3]);
    /** Как далеко от середины тела проходит рука на этой высоте. */
    const bone = (y: number) => { for (let i = 0; i < 3; i++) if (y <= l.y[i + 1]) return Math.abs(l.x[i] + (l.x[i + 1] - l.x[i]) * (y - l.y[i]) / (l.y[i + 1] - l.y[i]) - 160); return Math.abs(l.x[3] - 160) + 4; };
    let pit = 0, wide = 0;                                             // подмышка: строка и расстояние от середины
    for (let j = row(l.y[0]); j < last + deep + 2; j++) {
      const y = FY + (j + .5) * STEP, far = bone(y); let u = Math.floor(far), n = 0;
      if (f.t[cell(u, j)] < 0) continue;                               // здесь рука ещё внутри тела
      while (u > 0 && f.t[cell(u, j)] >= 0) u--;
      if (!pit) { pit = j; wide = u + 1; }
      u = Math.min(u, 25);                                             // ниже пояса ноги шире тела, а просвет бывает и перед ними
      while (u < far && !on(160 + side * (u + 1), y)) u++;             // распахнутая вещь: разрез спереди пропускаем
      if (u >= far) continue;
      while (u < 122 && n < 2) n = on(160 + side * ++u, y) ? 0 : n + 1;
      rim[j] = u - 2;                                                  // где кончается сплошная ткань: край бока или рукава, если они слились
      if (u > far) continue;
      let w = u; while (w < far + 6 && !on(160 + side * w, y)) w++;
      if (w < far + 6) cut[j] = (u - 1 + w) / 2;                       // за просветом снова ткань, иначе это просто конец рукава
    }
    let top = 0, low = -1;                                             // самый длинный просвет: его верхняя и нижняя строки
    for (let j = pit + 1, from = 0; j < FH; j++) if (cut[j]) { from ||= j; if (j - from > low - top) { top = from; low = j; } } else if (!cut[j + 1]) from = 0;
    if (!pit) continue;
    if (low - top < 1) {                                               // по краю бока снизу вверх: угол там, где край скачком уходит наружу и до самой руки остаётся снаружи
      let j = last + deep;
      const corner = () => { if (rim[j] < 26 || rim[j - 1] < rim[j] + 3 && rim[j - 2] < rim[j] + 5) return false; for (let k = j - 1; k > pit && bone(FY + (k + .5) * STEP) > rim[j]; k--) if (rim[k] < rim[j] + 1.5) return false; return true; };
      while (j > pit && rim[j] < 26) j--;                             // выше нижнего края вещи и его закругления
      for (let k = 0; k < 8 && Math.max(rim[j - 1], rim[j - 2]) > rim[j] + .5 && rim[j - 1] < rim[j] + 14; k++) j--;
      while (j > pit + 4 && !corner()) j--;
      if (j <= pit + 4 || rim[j] > Math.abs(l.x[3] - 160) - 8) continue;
      top = low = j; cut[j] = rim[j] + 1;
      while (low < Math.min(FH - 1, j + 6)) { low++; cut[low] = Math.max(rim[j], rim[low]) + 1; }      // ниже угла за краем бока бывает только бахрома рукава
    } else for (let k = 0; k < 4 && low < FH - 2 && !on(160 + side * cut[low], FY + (low + 1.5) * STEP); k++) cut[low + 1] = cut[low++];      // самый край рукава
    any = true;
    for (let j = pit; j <= low; j++) {
      const c = j < top ? wide + (cut[top] - wide) * (j - pit) / (top - pit) : cut[j] || (cut[j - 1] + cut[j + 1]) / 2;
      for (let u = 0; u < 124; u += STEP) { const x = 160 + side * u; if (x < FX || x >= FX + FW * STEP) break; out[cell(u, j)] = j < top ? Math.max(-9, Math.min(9, u - c + 2)) || .01 : u > c ? 9 : -9; }
    }
  }
  return any ? out : null;
}

/** Смотрит на прозрачность картинки: длинные ли рукава, юбка это или штаны, закрывает ли шляпа макушку. От цвета форма не зависит. */
export function study(turn: number, key: string, c: Cut, view: View): Shape {
  const id = turn + key + view, slot = key.split('/')[0], old = SHAPES.get(id);
  if (old) return old;
  const W = c.pic.width, H = c.pic.height, a = c.pic.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, W, H).data, L = LIMBS[view], end = c.y + c.h;
  const at = (x: number, y: number) => { const i = Math.floor((x - c.x) / c.w * W), j = Math.floor((y - c.y) / c.h * H); return i < 0 || j < 0 || i >= W || j >= H ? 0 : a[(j * W + i) * 4 + 3]; }, on = (x: number, y: number) => at(x, y) > 110;
  const s: Shape = { ...PLAIN, thick: WIDE_SLEEVE.has(key) ? 60 : 23, snug: [60, 60], reach: [0, 0], end };
  if (slot === 'hat') {
    if (!OPEN.has(key)) s.top = Float32Array.from({ length: 161 }, (_, i) => { for (let y = c.y; y < end; y++) if (on(i * 2, y)) return y; return 999; });
  } else if (slot === 'hair') {                                         // end больше нуля - волосы распущены за спиной, иначе это только пряди и косички спереди
    const f = field(view); let n = 0;
    for (let j = (166 - FY) / STEP, i = j * FW; i < FW * FH; i++) if (f.inside[i] > 5 && on(FX + (i % FW + .5) * STEP, FY + ((i / FW | 0) + .5) * STEP)) n++;
    s.end = n > 170 ? n : 0;
  } else {
    ([L.al, L.ar] as const).forEach((l, q) => {
      let miss = 0;
      for (let d = 5; d < l.at[3]; d += 3) {
        const i = d < l.at[1] ? 0 : d < l.at[2] ? 1 : 2, t = (d - l.at[i]) / (l.at[i + 1] - l.at[i]);
        if (on(l.x[i] + (l.x[i + 1] - l.x[i]) * t, l.y[i] + (l.y[i + 1] - l.y[i]) * t)) { s.reach[q] = d; miss = 0; } else if (++miss > 2 || !s.reach[q]) break;
      }
      if (s.reach[q] > l.at[2] - 8) s.reach[q] = 99;
    });
    if (s.reach[0] >= 14 && !WIDE_SLEEVE.has(key)) ([L.al, L.ar] as const).forEach((l, q) => {      // снаружи рукав виден на просвет: внутри он такой же толщины
      const m: number[] = [], side = l.x[0] > 160 ? 1 : -1;
      for (let d = 10; d < Math.min(s.reach[q] - 2, l.at[2]); d += 3) {
        const i = d < l.at[1] ? 0 : 1, dx = l.x[i + 1] - l.x[i], dy = l.y[i + 1] - l.y[i], len = Math.hypot(dx, dy), t = (d - l.at[i]) / len; let r = 6;
        while (r < 40 && on(l.x[i] + dx * t + dy / len * side * r, l.y[i] + dy * t - dx / len * side * r)) r++;
        m.push(r - 11);
      }
      m.sort((u, v) => u - v); const k = m.length ? m[Math.floor(m.length * .6)] : 99;
      s.snug[q] = k > 16 ? 60 : Math.max(1, Math.round(k + 1.5));
    });
    if (s.reach[0] < 14) s.reach = [0, 0];                             // лямка ещё не рукав, а у дальней руки за рукав легко принять бок
    else if (!ROUND.has(key) && !(slot === 'outer' && CLOAK.has(key.slice(6))) && (s.slit = slits(view, on, WIDE_SLEEVE.has(key) ? 34 : 20))) s.tag = id;
    if (end > 264) {                                                  // подол: насколько он расходится книзу
      let lo = 999, hi = -999;
      for (let y = Math.max(264, end - 26); y < end; y += 2) for (let x = 60; x < 262; x += 2) if (on(x, y)) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
      const k = (v: number) => Math.max(.1, Math.min(1.1, (v - 28) / (end - 212))), l = k(160 - lo), r = k(hi - 160);
      s.edge = view === 'f' ? [r, l] : [l, r];
    }
    if (slot === 'top') s.skirt = end > 253 ? end : 0;                 // длинная рубаха висит одним куском
    else if (end > 240 && slot !== 'shoes' && slot !== 'socks') {
      // просвет между ног: посередине пусто, а по бокам ткань
      const any = (x0: number, x1: number, y: number) => { for (let x = x0; x < x1; x += 2) if (on(x, y)) return true; return false; }, hollow = (y: number) => { let n = 0; for (let x = 146; x < 176; x += 2) if (!on(x, y)) n++; return n * 2; };
      let gap = 0;
      for (let y = 234; y < end - 1 && !gap; y++) if (hollow(y) > 3 && any(100, 150, y) && any(172, 224, y)) gap = y;
      const petal = PETAL.has(key), round = ROUND.has(key);
      if (!gap || end - gap < 5 || gap >= (slot === 'under' ? 271 : 264) && end - gap < 22 || petal || round) { s.skirt = end; if (gap && (round || end - gap > 11 && hollow(end - 5) > 23) && !petal) { s.skirt = gap; s.legs = true; } }
    }
    if (end > 240) [s.own, s.span] = share(view, (x, y) => at(x, y) > 20);
    if (ROUND.has(key)) {                                             // цвет рукава берём посередине руки, цвет бока - посередине тела
      const f = field(view), hue = (x: number, y: number) => { const i = Math.round((x - c.x) / c.w * W), j = Math.round((y - c.y) / c.h * H); let n = 0; const q = [0, 0, 0]; for (let u = -2; u < 3; u++) for (let v = -2; v < 3; v++) { const o = ((j + v) * W + i + u) * 4; if (i + u < 0 || j + v < 0 || i + u >= W || j + v >= H || a[o + 3] < 100) continue; n++; for (let e = 0; e < 3; e++) q[e] += a[o + e]; } return n ? q.map(v => v / n) : null; };
      const sleeve = hue((L.al.x[1] + L.al.x[0]) / 2, (L.al.y[1] + L.al.y[0]) / 2), belly = hue(160, 206), off = (p: number[], q: number[]) => { const u = p[0] + p[1] + p[2] + 1, v = q[0] + q[1] + q[2] + 1; return Math.abs(p[0] / u - q[0] / v) + Math.abs(p[1] / u - q[1] / v) + Math.abs(p[2] / u - q[2] / v); };
      if (sleeve && belly) { s.tag = key; s.tint = new Uint8Array(FW * FH); for (let i = 0; i < FW * FH; i++) { const h = Math.min(f.al[i], f.ar[i]) < 18 ? hue(FX + (i % FW + .5) * STEP, FY + ((i / FW | 0) + .5) * STEP) : null; s.tint[i] = h && off(h, sleeve) < off(h, belly) ? 1 : 0; }
        const seen = new Uint8Array(FW * FH), q: number[] = [];         // рукав тянется от самой руки, а пятно того же цвета рядом остаётся на боку
        for (let i = 0; i < FW * FH; i++) if (s.tint[i] && Math.min(f.al[i], f.ar[i]) < 0) { seen[i] = 1; q.push(i); }
        for (let i = q.pop(); i !== undefined; i = q.pop()) for (const k of [i - 1, i + 1, i - FW, i + FW]) if (s.tint[k] && !seen[k]) { seen[k] = 1; q.push(k); }
        s.tint = seen;
      }
    }
    if (slot === 'shoes') s.rim = [L.ll, L.lr].map(l => { for (let y = 236; y < end; y++) { const i = y < l.y[2] ? 1 : 2, x = l.x[i] + (l.x[i + 1] - l.x[i]) * (y - l.y[i]) / (l.y[i + 1] - l.y[i]); if (on(x, y) && on(x, y + 2)) return y; } return 0; }) as [number, number];
    if (slot === 'shoes') s.cuff = [L.ll, L.lr].flatMap((l, q) => { const y = s.rim[q] + 3, i = y < l.y[2] ? 1 : 2, x = l.x[i] + (l.x[i + 1] - l.x[i]) * (y - l.y[i]) / (l.y[i + 1] - l.y[i]); let a = x, b = x; while (a > x - 18 && on(a - 1, y)) a--; while (b < x + 18 && on(b + 1, y)) b++; return [a, b]; });
  }
  if (SHAPES.size > 400) SHAPES.clear();
  SHAPES.set(id, s);
  return s;
}

// ------------------------------------------------------------ узлы сетки
/** Кость и её доля у очередного узла. */
const B = [0, 0, 0], W = [0, 0, 0];
const hold = (a: number, wa: number, b = 0, wb = 0, c = 0, wc = 0) => { B[0] = a; W[0] = wa; B[1] = b; W[1] = wb; B[2] = c; W[2] = wc; };
type Bind = (x: number, y: number) => void;
const arm = (view: View, q: 'l' | 'r'): Bind => { const l = LIMBS[view][q === 'l' ? 'al' : 'ar'], u = BONE[`up${q}`], f = BONE[`fo${q}` as 'fol'], h = BONE[`ha${q}`]; return (x, y) => { const { s } = near(l, x, y), a = soft((s - l.at[1] + 8) / 16), b = soft((s - l.at[2] + 5) / 10); hold(u, 1 - a, f, a * (1 - b), h, b); }; };
const leg = (view: View, q: 'l' | 'r'): Bind => {
  const l = LIMBS[view][q === 'l' ? 'll' : 'lr'], t = BONE[`th${q}`], s0 = BONE[`sh${q}`], f = BONE[`ft${q}`];
  return (x, y) => { const { s } = near(l, x, y), a = soft((s + 8) / 22), k = soft((s - l.at[1] + 9) / 18), n = soft((s - l.at[2] + 5) / 10); if (a < 1) hold(BONE.pelvis, 1 - a, t, a); else hold(t, 1 - k, s0, k * (1 - n), f, n); };
};
/** Тело и всё, что на нём висит: грудь, таз, а ниже пояса ткань понемногу идёт за бёдрами. firm - круглый костюм: он держит форму и за бёдрами тянется только у самого низа, на этой высоте. */
const trunk = (view: View, firm = 0): Bind => (x, y) => {
  if (y < 222) { const c = soft((218 - y) / 32); hold(BONE.chest, c, BONE.pelvis, 1 - c); return; }
  const d = x - 160, k = soft(Math.abs(d) / 24) * soft((y - 224) / 46) * (firm ? .12 + .38 * soft((y - firm + 9) / 9) : .72), right = d > 0;
  hold(BONE.pelvis, 1 - k, BONE[right === (view === 'f') ? 'thl' : 'thr'], k);
};
/** Голова, а длинные волосы и борода ниже плеч ложатся на грудь. */
const skull: Bind = (_x, y) => { const c = .75 * soft((y - 160) / 26); hold(BONE.head, 1 - c, BONE.chest, c); };
const onBack: Bind = (_x, y) => { const p = .4 * soft((y - 205) / 60); hold(BONE.chest, 1 - p, BONE.pelvis, p); };
const onHip: Bind = () => hold(BONE.pelvis, 1);

// ------------------------------------------------------------ сборка
/** Кусок листа: какие узлы и треугольники в нём. sway - как он живёт сам: 1 крылья, 2 ткань, 3 хвост, 4 волосы, 5 шарики и змей. hangs - свисает к земле. */
export interface Piece { from: number; to: number; i0: number; i1: number; sway: number; fast: number; hangs: boolean }
/** Готовый костюм. */
export interface Suit {
  view: View; canvas: HTMLCanvasElement;
  /** Узлы в покое, их место на листе, кости, доли и сколько им достаётся от поворота головы. */
  rest: Float32Array; uv: Float32Array; bone: Uint8Array; load: Float32Array; face: Float32Array;
  idx: Uint32Array; pieces: Map<string, Piece>;
  /** Накидка поверх рук. */
  cloak: boolean;
  /** Кто сейчас показывает этот костюм и чем: когда никого не осталось, картинку с видеокарты убирают. */
  users: Map<string, { n: number; pic: unknown; free: () => void; of?: unknown }>;
}
interface Part { name: string; k: number; x: number; y: number; w: number; h: number; step: number; bind: Bind | null; sway: number; fast: number; draw: (g: Ink) => void; u: number; v: number }
/** Вещь в костюме. y0 и y1 - какая её часть видна: остальное закрыто другими вещами и только торчало бы по краям. */
interface Layer { slot: Slot; w: Wear; cut: Cut | null; blob: string; s: Shape; y0: number; y1: number }
type Rect = [x: number, y: number, w: number, h: number];

/** Где лежит вещь, которую ещё не нарисовали: вместо неё показываем размытое пятно. */
const AREA: Record<Slot, [number, number, number, number][]> = {
  skin: [[160, 115, 46, 46], [160, 200, 26, 40], [160, 262, 30, 34]], eyes: [[137, 124, 7, 10], [163, 126, 8, 11]], brow: [[137, 107, 8, 3], [163, 107, 9, 3]], nose: [[144, 136, 5, 4]], mouth: [[146, 146, 9, 4]], ears: [[206, 122, 8, 11]], mus: [[145, 141, 15, 4]], beard: [[150, 154, 26, 12]], paint: [],
  hair: [[160, 86, 50, 32]], hat: [[160, 78, 52, 24]], glasses: [[148, 125, 34, 11]], earring: [], under: [[160, 206, 28, 26]], socks: [[186, 280, 13, 14], [134, 276, 13, 14]], top: [[160, 196, 30, 28]], bottom: [[160, 246, 34, 26]], full: [[160, 222, 34, 50]], outer: [[160, 206, 38, 40]],
  shoes: [[184, 294, 18, 11], [124, 288, 18, 11]], gloves: [[219, 226, 14, 13], [97, 207, 14, 13]], neck: [[160, 170, 24, 10]], belt: [[160, 214, 30, 7]], wrist: [], back: [[160, 196, 62, 44]], tail: [[222, 226, 24, 14]],
};
/** Крылья машут, плащ развевается, шарики покачиваются. Остальное за спиной держится крепко. */
const ALIVE: Record<string, [number, number]> = { wing: [1, 2.4], butter: [1, 4.5], bee: [1, 12], dragon: [1, 1.9], leaf: [1, 4], bat: [1, 3], phoenix: [1, 2.6], cape: [2, 1], balloon: [5, 1], kite: [5, 1.4] };
/** Накидки: руки под ними, а не в рукавах. */
const CLOAK = new Set(['cape', 'poncho', 'royal', 'shawl', 'leaf']);
export const TOOLS = ['shovel', 'can', 'bag', 'full', 'apple'] as const;
/** По каким картинкам собирается человек. */
export const keysOf = (d: Doll): string[] => [...Object.entries(d.wear).map(([s, w]) => `${s}/${w![0]}`), ...TOOLS.map(t => 'hold/' + t)];

let pad: [HTMLCanvasElement, Ink] | null = null, lock: [HTMLCanvasElement, Ink] | null = null, tiny: [HTMLCanvasElement, Ink] | null = null, bits: [HTMLCanvasElement, Ink] | null = null;

/** Что из чего собрать: список кусков и как каждый нарисовать. */
function plan(d: Doll, view: View, closet: Closet): { parts: Part[]; cloak: boolean } {
  const parts: Part[] = [], back = view === 'b', layer = (slot: Slot): Layer | null => {
    const it = d.wear[slot], w = it && wear(slot, it[0]);
    if (!w) return null;
    const ink = paintOf(d, w), cut = closet.cut(w.key, view, w.paint, ink, d.lash ?? ''), blob = cut || closet.has(w) || back && ['eyes', 'brow', 'nose', 'mouth', 'mus', 'beard', 'glasses'].includes(slot) ? '' : ink || 'c9b79c';
    if (!cut && !blob) return null;
    return { slot, w, cut, blob, s: slot !== 'skin' && cut ? study(closet.turn, w.key, cut, view) : PLAIN, y0: 0, y1: 999 };
  };
  const L = Object.fromEntries((['skin', 'under', 'socks', 'bottom', 'top', 'full', 'shoes', 'belt', 'outer', 'gloves', 'wrist', 'neck', 'back', 'tail', 'paint', 'eyes', 'nose', 'beard', 'mouth', 'mus', 'brow', 'ears', 'hair', 'glasses', 'hat', 'earring'] as Slot[]).map(s => [s, layer(s)])) as Record<Slot, Layer | null>;
  const some = (...list: (Layer | null)[]) => list.filter((q): q is Layer => !!q);

  /** Кладёт вещь на лист: картинку или пятно вместо неё. */
  const lay = (g: Ink, q: Layer) => {
    if (q.cut) {
      const c = q.cut, cropped = q.y0 > c.y || q.y1 < c.y + c.h;
      if (cropped) { g.save(); g.beginPath(); g.rect(-99, q.y0, 520, q.y1 - q.y0); g.clip(); }
      g.drawImage(c.pic, c.x, c.y, c.w, c.h);
      if (cropped) g.restore();
      return;
    }
    const c = '#' + q.blob;
    for (const [x, y, rx, ry] of AREA[q.slot]) { const X = back ? 320 - x : x; g.save(); g.translate(X, y); g.scale(rx * 1.35, ry * 1.35); const r = g.createRadialGradient(0, 0, 0, 0, 0, 1); r.addColorStop(0, c); r.addColorStop(.5, c + 'c8'); r.addColorStop(1, c + '00'); g.fillStyle = r; g.fillRect(-1, -1, 2, 2); g.restore(); }
  };
  const box = (q: Layer): Rect[] => q.cut ? [[q.cut.x, Math.max(q.cut.y, q.y0), q.cut.w, Math.min(q.cut.y + q.cut.h, q.y1) - Math.max(q.cut.y, q.y0)]] : AREA[q.slot].map(([x, y, rx, ry]) => [(back ? 320 - x : x) - rx * 1.4, y - ry * 1.4, rx * 2.8, ry * 2.8]);
  /** Общая рамка вещей внутри рамки части. Края кратны четырём единицам: тогда точки листа не смещаются. */
  const frame = (list: Layer[], [x0, y0, w0, h0]: Rect = [0, 0, 320, 324], ...more: Rect[]): Rect | null => {
    let x = 999, y = 999, X = -999, Y = -999;
    for (const [a, b, w, h] of [...list.flatMap(box), ...more]) { x = Math.min(x, a); y = Math.min(y, b); X = Math.max(X, a + w); Y = Math.max(Y, b + h); }
    x = Math.floor((Math.max(x, x0) - 1) / 4) * 4; y = Math.floor((Math.max(y, y0) - 1) / 4) * 4; X = Math.ceil((Math.min(X, x0 + w0) + 1) / 4) * 4; Y = Math.ceil((Math.min(Y, y0 + h0) + 1) / 4) * 4;
    return X > x && Y > y ? [x, y, X - x, Y - y] : null;
  };
  const add = (name: string, r: Rect | null, bind: Bind | null, step: number, draw: (g: Ink, r: Rect) => void, k = BODY, sway = 0, fast = 1) => { if (r) parts.push({ name, k, x: r[0], y: r[1], w: r[2], h: r[3], step, bind, sway, fast, draw: g => draw(g, r), u: 0, v: 0 }); };
  /** Рисует вещь через трафареты. Там, где она лежит, нижних вещей больше нет: иначе на мягких краях трафарета просвечивала бы кожа. */
  const through = (g: Ink, R: Rect, mask: HTMLCanvasElement[], put: (s: Ink) => void, out = false) => { g.save(); g.globalCompositeOperation = 'destination-out'; put(g); g.restore(); stamp(g, R, mask, put, 'lighter', out); };
  /** Кладёт или вырезает часть вещи, которую пропустил трафарет. */
  const stamp = (g: Ink, [x, y, w, h]: Rect, mask: HTMLCanvasElement[], put: (s: Ink) => void, how: 'lighter' | 'source-over' | 'destination-out', out = false) => {
    const [c, s] = pad ??= sheet(324 * BODY, 328 * BODY);
    s.save(); s.setTransform(BODY, 0, 0, BODY, 0, 0); s.beginPath(); s.rect(x, y, w, h); s.clip(); s.clearRect(x, y, w, h); put(s);
    s.globalCompositeOperation = out ? 'destination-out' : 'destination-in'; for (const m of mask) s.drawImage(m, FX, FY, FW * STEP, FH * STEP); s.restore();
    g.save(); g.globalCompositeOperation = how; g.drawImage(c, x * BODY, y * BODY, w * BODY, h * BODY, x, y, w, h); g.restore();
  };
  /** Стирает голову. neck - шею под подбородком оставить. */
  const behead = (g: Ink, neck: boolean) => { g.save(); g.globalCompositeOperation = 'destination-out'; if (neck) { g.beginPath(); g.ellipse(HX, HY, 43, 43.5, 0, 0, 7); g.fill(); g.beginPath(); g.rect(0, 0, 140, 330); g.rect(180, 0, 140, 330); g.clip(); } g.beginPath(); g.ellipse(HX, HY, 50, 50.5, 0, 0, 7); g.fill(); g.restore(); };
  /** Там, где вещь закрывала рука или тело, на картинке дырка. Заполняем всё, куда не пролез бы круг радиусом r клеток: дырка пропадёт, а наружный край не раздуется. Цвет берём у ближайшей ткани или готовый - paint. curtain - ещё и всё между левым и правым краем: волосы за спиной сплошные. bar - клетки рукава: их цвет для бока не годится. */
  const mend = (g: Ink, [x, y, w, h]: Rect, name: string, mask: HTMLCanvasElement, r: number, paint?: number[], curtain = false, bar: Uint8Array | null = null) => {
    const p = parts.find(q => q.name === name)!, W = Math.ceil(w / 4), H = Math.ceil(h / 4), [c, s] = tiny ??= sheet(84, 84), pad = Math.ceil(r) + 2, BW = W + pad * 2, N = BW * (H + pad * 2), at = (i: number, j: number) => (j + pad) * BW + i + pad;
    s.clearRect(0, 0, 84, 84); s.drawImage(mask, (FX - x) / 4, (FY - y) / 4, FW * STEP / 4, FH * STEP / 4); const m = s.getImageData(0, 0, W, H).data;
    s.clearRect(0, 0, 84, 84); s.drawImage(g.canvas, p.u, p.v, w * p.k, h * p.k, 0, 0, w / 4, h / 4); const im = s.getImageData(0, 0, W, H), q = im.data;
    const far = (i: number, k: number) => k < 0 ? 1e9 : (i % BW - k % BW) ** 2 + ((i / BW | 0) - (k / BW | 0)) ** 2;
    /** Для каждой клетки находит ближайшую отмеченную. */
    const spread = (a: Int32Array) => { for (const dir of [1, -1]) for (let t = 0, i = dir > 0 ? 0 : N - 1; t < N; t++, i += dir) for (const o of [1, BW, BW + 1, BW - 1]) { const k = a[i - o * dir] ?? -1; if (k >= 0 && far(i, k) < far(i, a[i])) a[i] = k; } return a; };
    const cloth = new Int32Array(N).fill(-1), free = new Int32Array(N).fill(-1), a = new Float32Array(N * 4), b = new Float32Array(N * 4), fill = new Float32Array(N);
    for (let j = 0; j < H; j++) { let lo = W, hi = -1; for (let i = 0; i < W; i++) if (q[(j * W + i) * 4 + 3] > 128) { cloth[at(i, j)] = at(i, j); lo = Math.min(lo, i); hi = i; } if (curtain) for (let i = lo; i < hi; i++) fill[at(i, j)] = 1; }
    const ink = bar ? cloth.map(k => k >= 0 && close(bar, Math.floor((y + ((k / BW | 0) - pad + .5) * 4 - FY) / STEP) * FW + Math.floor((x + (k % BW - pad + .5) * 4 - FX) / STEP)) ? -1 : k) : cloth;
    spread(cloth); if (bar) spread(ink);
    for (let i = 0; i < N; i++) if (far(i, cloth[i]) > r * r) free[i] = i;
    spread(free);
    for (let i = 0; i < N; i++) {
      const v = fill[i] = fill[i] || soft(Math.min(r + 2, Math.sqrt(far(i, free[i]))) - r + .4), k = ink[i];
      if (k >= 0 && v > 0) { const o = (((k / BW | 0) - pad) * W + k % BW - pad) * 4; for (let e = 0; e < 3; e++) a[i * 4 + e] = q[o + e]; a[i * 4 + 3] = 1; }
    }
    const blur = (from: Float32Array, to: Float32Array, step: number) => { for (let i = step * 2; i < N - step * 2; i++) for (let e = 0; e < 4; e++) { const o = i * 4 + e, d = step * 4; to[o] = (from[o - d * 2] + from[o - d] + from[o] + from[o + d] + from[o + d * 2]) / 5; } };
    blur(a, b, 1); blur(b, a, BW);
    for (let j = 0, o = 0; j < H; j++) for (let i = 0; i < W; i++, o += 4) { const k = at(i, j), t = a[k * 4 + 3]; for (let e = 0; e < 3; e++) q[o + e] = paint ? paint[e] : t > .01 ? a[k * 4 + e] / t * .96 : 0; q[o + 3] = fill[k] * m[o + 3]; }
    s.putImageData(im, 0, 0);
    g.save(); g.globalCompositeOperation = 'destination-over'; g.drawImage(c, 0, 0, W, H, x, y, W * 4, H * 4); g.restore();
  };

  /** Рядом с ладонью от бока иногда отстаёт крошка ткани, и вместе с рукой она летала бы по воздуху сама. Оставляем то, что держится за руку. */
  const crumbs = (g: Ink, [x, y, w, h]: Rect, name: string) => {
    const p = parts.find(q => q.name === name)!, W = Math.ceil(w / 2), H = Math.ceil(h / 2), [c, s] = bits ??= sheet(162, 164);
    s.clearRect(0, 0, 162, 164); s.drawImage(g.canvas, p.u, p.v, w * p.k, h * p.k, 0, 0, w / 2, h / 2);
    const im = s.getImageData(0, 0, W, H), a = im.data, mark = new Uint8Array(W * H), size = [0]; let main = 0;
    for (let i = 0; i < W * H; i++) {
      if (mark[i] || a[i * 4 + 3] < 24) continue;
      const n = size.push(0) - 1, q = [i]; mark[i] = n;
      for (let k = q.pop(); k !== undefined; k = q.pop()) { size[n]++; const u = k % W; for (const o of [u && k - 1, u < W - 1 && k + 1, k - W, k + W]) if (o !== false && o >= 0 && o < W * H && !mark[o] && a[o * 4 + 3] >= 24) { mark[o] = n; q.push(o); } }
      if (!main || size[n] > size[main]) main = n;
      if (n > 250) return;
    }
    const crumb = (i: number) => mark[i] > 0 && mark[i] !== main && size[mark[i]] < size[main] * .06; let any = false;
    for (let j = 0, i = 0; j < H; j++) for (let u = 0; u < W; u++, i++) { const hit = mark[i] !== main && (crumb(i) || u > 0 && crumb(i - 1) || u < W - 1 && crumb(i + 1) || j > 0 && crumb(i - W) || j < H - 1 && crumb(i + W)); a[i * 4 + 3] = hit ? 255 : 0; any ||= hit; }
    if (!any) return;
    s.putImageData(im, 0, 0); g.save(); g.globalCompositeOperation = 'destination-out'; g.imageSmoothingEnabled = false; g.drawImage(c, 0, 0, W, H, x, y, W * 2, H * 2); g.restore();
  };

  // ---- что из-под чего видно
  if (L.full && !L.full.s.skirt) L.bottom = null;                      // под комбинезоном штанов не видно
  if (L.full || L.top && L.bottom) L.under = null;
  if (L.under && L.top) L.under.y0 = L.top.s.end - 16;
  if (L.under && L.bottom?.cut) L.under.y1 = L.bottom.cut.y + 12;
  if (L.top && L.full) L.top.y1 = 210;
  if (L.top && L.bottom && !L.bottom.s.skirt) L.bottom.y0 = Math.min(216, L.top.s.end - 24);

  // ---- что надето слоями, а что отдельным куском
  const main = some(L.under, L.bottom, L.top, L.full), cloak = !!L.outer && CLOAK.has(L.outer.w.id);
  let from = main.length;
  for (let i = main.length - 1; i >= 0; i--) if (main[i].s.skirt) from = i; else if (main[i].slot !== 'top') break;
  const gown = main.slice(from), base = main.slice(0, from), pick = (...s: Slot[]) => base.filter(q => s.includes(q.slot)), low = gown.filter(q => q.s.legs), skin = some(L.skin);
  const slacks = some(L.full, L.bottom).find(v => !v.s.skirt || v.s.legs), rims = L.shoes?.s.rim ?? [0, 0];
  if (slacks && rims.every(v => v > 0 && slacks.s.end > v + 2)) L.socks = null;                       // штанина кончается в сапоге или на ботинке: носка не видно
  const body = [...skin, ...base], legs = [...skin, ...pick('under'), ...some(L.socks), ...pick('bottom', 'full')];

  // ---- ноги, тело, руки
  const boots = !!L.shoes && (slacks?.s.end ?? 0) < 298 && [LIMBS[view].ll, LIMBS[view].lr].some((l, i) => L.shoes!.s.rim[i] > 0 && L.shoes!.s.rim[i] < l.y[2] - 21);
  for (const q of ['r', 'l'] as const) {
    const l = LIMBS[view][q === 'l' ? 'll' : 'lr'], all = some(...legs, ...low, L.shoes), o = q === 'l' ? 0 : 2; let x0 = Math.min(...l.x) - 14, x1 = Math.max(...l.x) + 14;
    for (const v of all) if (v.s.own) { x0 = Math.min(x0, v.s.span[o]); x1 = Math.max(x1, v.s.span[o + 1]); }
    // в сапоги штаны заправлены, а на ботинки падают сверху
    const rim = L.shoes?.s.rim[q === 'l' ? 0 : 1] ?? 0, tuck = (v: Layer, put: () => void, g: Ink) => { if (boots) { const [a, b] = L.shoes!.s.cuff.slice(o, o + 2), y = rim + 3; g.save(); g.beginPath(); g.moveTo(-9, 0); g.lineTo(-9, y - 80); g.quadraticCurveTo(a - 3, y - 26, a + 1, y); g.lineTo(b - 1, y); g.quadraticCurveTo(b + 3, y - 26, 330, y - 80); g.lineTo(330, 0); g.closePath(); g.clip(); put(); g.restore(); } else put(); };
    /** Башмак или носок своей ноги: соседний на этой ноге дырки не оставляет. */
    const own = (g: Ink, R: Rect, v: Layer, from = 0) => { const put = (s: Ink) => lay(s, v); stamp(g, R, [legCut(view, q, v.s.own, null, true, from)], put, 'destination-out'); stamp(g, R, [legCut(view, q, v.s.own, null, false, from)], put, 'lighter'); };
    const shoe = (g: Ink, R: Rect) => { if (L.shoes) own(g, R, L.shoes, rim - 18); };
    add('leg' + q.toUpperCase(), frame(all, [x0, l.y[0] - 18, x1 - x0, 324]), leg(view, q), 9, (g, R) => {
      for (const v of legs) { if (!boots && v.slot !== 'skin' && v.slot !== 'socks' && v.slot !== 'under') shoe(g, R); if (v.slot === 'socks') own(g, R, v); else through(g, R, [legCut(view, q, v.s.own, v.slot === 'bottom' ? null : v.s, true)], s => v === slacks ? tuck(v, () => lay(s, v), s) : lay(s, v)); }
      for (const v of low) { if (!boots) shoe(g, R); through(g, R, [legCut(view, q, v.s.own, v.s, true)], s => tuck(v, () => { s.save(); s.beginPath(); s.rect(0, v.s.skirt - 8, 320, 320); s.clip(); lay(s, v); s.restore(); }, s)); }
      if (boots || !low.length && !legs.some(v => v.slot === 'bottom' || v.slot === 'full')) shoe(g, R);
    });
  }
  add('torso', frame(body, [100, 132, 120, 128]), trunk(view), 9, (g, R) => {
    for (const v of body) {
      through(g, R, [stencil(view, v.slot === 'top' ? 'trunk' : 'torso', v.slot === 'bottom' ? null : v.s)], s => lay(s, v));
      if (v.slot === 'skin') behead(g, true);                             // голова своя, а под подбородком остаётся шея
    }
    mend(g, R, 'torso', stencil(view, 'hole'), 4);
  });
  /** Кусок, который висит на теле целиком: платье, пояс, верхняя одежда. */
  const hang = (name: string, list: Layer[], whole = false) => add(name, frame(list), trunk(view, list.find(v => v.s.tint)?.s.skirt), 11, (g, R) => {
    for (const v of list) {
      if (whole) lay(g, v);
      else through(g, R, [stencil(view, 'trunk', v.slot === 'bottom' ? null : v.s)], s => { s.save(); if (v.s.legs && list === gown) { s.beginPath(); s.rect(0, 0, 320, v.s.skirt + 2); s.clip(); } lay(s, v); s.restore(); });
    }
    const round = list.find(v => v.s.tint);
    if (!whole) mend(g, R, name, stencil(view, 'hole', round?.s ?? PLAIN), round ? 14 : 7, undefined, false, round?.s.tint);
  });
  if (gown.length) hang('gown', gown);
  if (L.belt) hang('belt', [L.belt], true);
  if (L.outer) hang('coat', [L.outer], cloak);

  const strap = !back && !cloak && L.back?.cut ? L.back : null;          // под накидкой лямок не видно
  if (strap) add('strap', frame([strap], [100, 146, 120, 66]), trunk(view), 11, (g, R) => through(g, R, [stencil(view, 'strap'), stencil(view, 'trunk', BARE)], s => lay(s, strap)));
  for (const q of ['r', 'l'] as const) {
    const l = LIMBS[view][q === 'l' ? 'al' : 'ar'], n = q === 'l' ? 0 : 1, right = l.x[3] > 160, x0 = Math.min(l.x[0], l.x[3]), side: Rect = right ? [160, 0, 160, 324] : [0, 0, 160, 324];
    // рукав под другим рукавом такой же длины только торчал бы по краям
    const cloth = some(...main.filter(v => v.slot !== 'bottom'), cloak ? null : L.outer).filter((v, i, all) => v.s.reach[n] > 0 && !all.slice(i + 1).some(u => u.s.reach[n] >= v.s.reach[n])), sleeves = [...skin, ...cloth];
    const r = frame(some(...sleeves, L.gloves), L.gloves ? side : [x0 - 36, l.y[0] - 34, Math.abs(l.x[3] - l.x[0]) + 72, 134]);
    add('arm' + q.toUpperCase(), r, arm(view, q), 8, (g, R) => {
      for (const v of sleeves) { through(g, R, [stencil(view, q, v.slot !== 'skin' ? v.s : cloth.some(u => u.s.reach[n] > 20) ? SLEEVED : BARE)], s => lay(s, v)); if (v.slot === 'skin') behead(g, false); }
      if (strap) through(g, R, [stencil(view, q, BARE), stencil(view, 'strap')], s => lay(s, strap));
      crumbs(g, R, 'arm' + q.toUpperCase());
      if (L.gloves) { g.save(); g.beginPath(); g.rect(...side); g.clip(); lay(g, L.gloves); g.restore(); }
      if (L.wrist?.cut && q === 'l') { const it = L.wrist.cut, k = cloth.some(v => v.s.reach[0] > LONG) ? 1.16 : 1; g.save(); g.translate(l.x[2], l.y[2]); g.rotate(Math.atan2(l.x[1] - l.x[2], l.y[2] - l.y[1])); g.drawImage(it.pic, it.x * k, it.y * k - 1, it.w * k, it.h * k); g.restore(); }
    });
  }
  if (L.neck) {                                                        // шарф лежит на плечах, а его концы уходят под руки
    const v = L.neck, r = frame([v]), fade = (g: Ink) => { const q = g.createLinearGradient(0, 184, 0, 198); q.addColorStop(0, '#000'); q.addColorStop(1, '#0000'); g.globalCompositeOperation = 'destination-in'; g.fillStyle = q; g.fillRect(-9, -9, 340, 340); };
    if (r && r[1] < 196) add('neckTop', [r[0], r[1], r[2], Math.min(r[3], 200 - r[1])], trunk(view), 11, g => { lay(g, v); g.save(); fade(g); g.restore(); });
    if (r && r[1] + r[3] > 184) { const y = Math.max(r[1], 176); add('neckLow', [r[0], y, r[2], r[1] + r[3] - y], trunk(view), 11, g => lay(g, v)); }
  }

  // ---- за спиной
  if (L.back) {
    const v = L.back, [sway, fast] = ALIVE[v.w.id] ?? [0, 1];
    add('back', frame([v]), onBack, sway === 2 ? 14 : 18, (g, R) => { if (back) { lay(g, v); return; } through(g, R, [stencil(view, 'inner')], s => lay(s, v), true); mend(g, R, 'back', stencil(view, 'all'), 6.5); }, BODY, sway, fast);
  }
  if (L.tail) add('tail', frame([L.tail]), onHip, 14, (g, R) => { if (back) { lay(g, L.tail!); return; } through(g, R, [stencil(view, 'inner')], s => lay(s, L.tail!), true); mend(g, R, 'tail', stencil(view, 'all'), 6.5); }, BODY, 3);

  // ---- голова
  const hat = L.hat?.s.top ?? null, X = L.hat?.cut, hair = L.hair, tress = hair?.cut && hair.cut.y + hair.cut.h > 172 ? hair : null, mane = !!tress && !back && tress.s.end > 0;
  /** Шляпа, которая закрывает макушку, приминает волосы: выше её края они не торчат. */
  const under = (g: Ink) => {
    if (!hat || !X) return;
    const a = Math.ceil(X.x / 2), b = Math.floor((X.x + X.w) / 2), y = (i: number) => (hat[i] < 900 ? hat[i] : 110) + 4;
    let i0 = a, i1 = b; while (i0 < b && hat[i0] > 900) i0++; while (i1 > a && hat[i1] > 900) i1--;
    g.beginPath(); g.moveTo(0, y(i0) + i0 * 2 * .35); for (let i = i0; i <= i1; i++) g.lineTo(i * 2, y(i)); g.lineTo(320, y(i1) + (320 - i1 * 2) * .35); g.lineTo(320, 330); g.lineTo(0, 330); g.closePath(); g.clip();
  };
  const EYES = [SPOTS.eye_r, SPOTS.eye_l].map(p => flat(p, 'f', true));
  const face = (g: Ink, shut: boolean) => {
    g.save(); g.beginPath(); g.ellipse(HX, HY, 48.5, 47.5, 0, 0, 7); g.clip(); for (const v of skin) lay(g, v); g.restore();
    for (const v of some(L.paint)) lay(g, v);
    if (shut) {                                                        // закрытые глаза - две дуги ресниц
      g.strokeStyle = '#' + (d.lash || '4a2f2a'); g.lineCap = 'round'; g.lineWidth = 2.7;
      EYES.forEach(([x, y], i) => { const w = i ? 9.5 : 8; g.beginPath(); g.moveTo(x - w, y + 1); g.quadraticCurveTo(x, y + 8.5, x + w, y + 1); g.stroke(); });
    } else for (const v of some(L.eyes)) lay(g, v);
    for (const v of some(L.nose, L.beard, L.mouth, L.mus, L.brow, L.ears)) if (v !== L.ears || !hat) lay(g, v); else { g.save(); under(g); lay(g, v); g.restore(); }
    if (hair) { g.save(); under(g); if (tress) { const [c, s] = lock ??= sheet(320 * HEAD, 168 * HEAD), q = s.createLinearGradient(0, 157, 0, 166); q.addColorStop(0, '#000'); q.addColorStop(1, '#0000'); s.save(); s.setTransform(HEAD, 0, 0, HEAD, 0, 0); s.clearRect(0, 0, 320, 168); lay(s, tress); s.globalCompositeOperation = 'destination-in'; s.fillStyle = q; s.fillRect(0, 0, 320, 168); s.restore(); g.beginPath(); g.rect(0, 0, 320, 168); g.clip(); g.globalCompositeOperation = 'destination-out'; lay(g, tress); g.globalCompositeOperation = 'lighter'; g.drawImage(c, 0, 0, 320, 168); } else lay(g, hair); g.restore(); }
    if (L.ears && L.ears.cut && L.ears.cut.y < 84) { g.save(); under(g); g.beginPath(); g.rect(0, 0, 320, 97); g.clip(); lay(g, L.ears); g.restore(); }       // звериные уши торчат из волос
    for (const v of some(L.glasses, L.hat)) lay(g, v);
    if (L.earring?.cut) { const c = L.earring.cut, [x, y] = flat(SPOTS.ear_l, view, true); g.drawImage(c.pic, x + c.x * 1.45, y + 8 + c.y * 1.45, c.w * 1.45, c.h * 1.45); }      // серёжка чуть крупнее, чем в жизни: иначе её не разглядеть
  };
  const top = frame(some(L.paint, L.eyes, L.nose, L.beard, L.mouth, L.mus, L.brow, L.ears, tress ? null : hair, L.glasses, L.hat), undefined, [HX - 49, HY - 48, 98, 96], ...(tress ? [[tress.cut!.x, tress.cut!.y, tress.cut!.w, 167 - tress.cut!.y] as Rect] : []), ...(L.earring?.cut ? [[flat(SPOTS.ear_l, view, true)[0] - 12, 116, 24, 40] as Rect] : []));
  /** Между прядью и лицом виден не луг, а волосы с другой стороны головы, в тени. */
  const nape = (g: Ink, R: Rect, name: string) => { if (hair?.cut) mend(g, R, name, stencil(view, 'nape'), 3.6, rgbOf(hair.w.paint === 'h' ? paintOf(d, hair.w) : 'a07860').map((v, i) => v * 255 * [.62, .54, .58][i])); };
  add('head', top, skull, 13, (g, R) => { face(g, false); nape(g, R, 'head'); }, HEAD, 4);
  if (L.eyes?.cut && L.eyes.w.paint === 'i') add('blink', frame([L.eyes]), skull, 9, g => face(g, true), HEAD);
  if (tress) {
    add('locks', frame([tress], [0, 156, 320, 168]), skull, 14, (g, R) => mane ? through(g, R, [stencil(view, 'front')], s => lay(s, tress)) : lay(g, tress), BODY, 4);
    if (mane) add('mane', frame([tress], [0, 146, 320, 178]), skull, 14, (g, R) => { through(g, R, [stencil(view, 'inner')], s => lay(s, tress), true); mend(g, R, 'mane', stencil(view, 'all'), 6.5, undefined, true); }, BODY, 4);
  }

  // ---- предметы в руках и ремень сумки
  for (const t of TOOLS) { const c = closet.cut('hold/' + t, 'f', '=', '', ''); if (c) add(t, [c.x, c.y, c.w, c.h], null, 99, g => g.drawImage(c.pic, c.x, c.y, c.w, c.h), 1.7); }
  add('strip', [0, 0, 8, 8], null, 99, g => { g.fillStyle = '#9a6b45'; g.fillRect(0, 0, 8, 8); g.fillStyle = '#7c5234'; g.fillRect(0, 0, 8, 1.6); g.fillRect(0, 6.4, 8, 1.6); }, 1);
  return { parts, cloak };
}

/** Шьёт костюм по кусочку: после каждого можно отдать время игре. */
function* sew(d: Doll, view: View, closet: Closet): Generator<void, Suit> {
  for (const [s, it] of Object.entries(d.wear)) { const w = wear(s, it![0]); if (w) { closet.cut(w.key, view, w.paint, paintOf(d, w), d.lash ?? ''); yield; } }
  const { parts, cloak } = plan(d, view, closet);
  // раскладываем куски по полкам, высокие вперёд
  let x = GAP, y = GAP, line = 0;
  for (const p of [...parts].sort((a, b) => b.h * b.k - a.h * a.k)) {
    const w = Math.ceil(p.w * p.k), h = Math.ceil(p.h * p.k);
    if (x + w + GAP > WIDE) { x = GAP; y += line + GAP; line = 0; }
    p.u = x; p.v = y; x += w + GAP; line = Math.max(line, h);
  }
  const H = Math.ceil((y + line + GAP) / 16) * 16, [canvas, g] = sheet(WIDE, H), pieces = new Map<string, Piece>(), size = (p: Part) => p.bind ? [Math.max(1, Math.round(p.w / p.step)), Math.max(1, Math.round(p.h / p.step))] : [1, 1];
  yield;
  let n = 0, m = 0;
  for (const p of parts) { const [i, j] = size(p); n += (i + 1) * (j + 1); m += i * j * 6; }
  const rest = new Float32Array(n * 2), uv = new Float32Array(n * 2), bone = new Uint8Array(n * 3), load = new Float32Array(n * 3), face = new Float32Array(n), idx = new Uint32Array(m);
  n = m = 0;
  for (const p of parts) {
    const [I, J] = size(p), from = n, i0 = m;
    for (let j = 0; j <= J; j++) for (let i = 0; i <= I; i++) {
      const X = p.x + p.w * i / I, Y = p.y + p.h * j / J;
      rest[n * 2] = X; rest[n * 2 + 1] = Y; uv[n * 2] = (p.u + (X - p.x) * p.k) / WIDE; uv[n * 2 + 1] = (p.v + (Y - p.y) * p.k) / H;
      if (p.bind) { p.bind(X, Y); bone.set(B, n * 3); load.set(W, n * 3); if (p.bind === skull) face[n] = Math.max(0, 1 - ((X - HX) ** 2 + (Y - HY) ** 2) / 54 ** 2); }
      if (i < I && j < J) { const a = n, b = n + I + 1; idx.set([a, a + 1, b, b, a + 1, b + 1], m); m += 6; }
      n++;
    }
    pieces.set(p.name, { from, to: n, i0, i1: m, sway: p.sway, fast: p.fast, hangs: ['gown', 'coat', 'back', 'tail', 'mane', 'locks'].includes(p.name) });
  }
  for (const p of parts) {
    yield;
    g.save(); g.beginPath(); g.rect(p.u - 1, p.v - 1, Math.ceil(p.w * p.k) + 2, Math.ceil(p.h * p.k) + 2); g.clip(); g.setTransform(p.k, 0, 0, p.k, p.u - p.x * p.k, p.v - p.y * p.k); p.draw(g); g.restore();
  }
  return { view, canvas, rest, uv, bone, load, face, idx, pieces, cloak, users: new Map() };
}

/** Шьёт костюмы по очереди, понемногу за кадр, и помнит последние: гости приходят толпой, а игра не должна вставать. */
export class Tailor {
  readonly closet: Closet; private done = new Map<string, Suit>(); private jobs = new Map<string, { work: Generator<void, Suit>; seen: number }>(); private stamp = 0; private left = 0;
  constructor(closet: Closet) { this.closet = closet; }
  /** Готовый костюм или null, пока он грузится или шьётся. now - нужен прямо сейчас. */
  get(d: Doll, view: View, now = false): Suit | null {
    const { closet, done, jobs } = this, id = view + closet.turn + JSON.stringify([d.skin, d.hair, d.eyes, d.lash, d.wear]), old = done.get(id), t = performance.now();
    if (old) { done.delete(id); done.set(id, old); return old; }
    const keys = keysOf(d);
    if (!closet.ready(keys)) { closet.need(keys); return null; }
    let job = jobs.get(id);
    if (!job) jobs.set(id, job = { work: sew(d, view, closet), seen: t });
    job.seen = t;
    if (!now) {
      for (const [k, j] of jobs) { if (k === id) break; if (t - j.seen < 900) return null; jobs.delete(k); }      // впереди очередь: шьём по одному, брошенных не ждём
      if (t - this.stamp > 9) { this.stamp = t; this.left = weak ? 4 : 5; }
      if (this.left <= 0) return null;
    }
    let r = job.work.next();
    while (!r.done && (now || performance.now() - t < this.left)) r = job.work.next();
    this.left -= performance.now() - t;
    if (!r.done) return null;
    jobs.delete(id); done.set(id, r.value);
    if (done.size > 26) for (const [k, v] of done) if (!v.users.size) { done.delete(k); if (done.size <= 20) break; }
    return r.value;
  }
}
const TAILORS = new WeakMap<Closet, Tailor>();
export const tailorOf = (c: Closet) => { let t = TAILORS.get(c); if (!t) TAILORS.set(c, t = new Tailor(c)); return t; };
