// Поле змейки: трава, плоды, камни и сами змейки на одном холсте. Правила двигают змейку по клеткам, а здесь она ползёт плавно, жуёт, моргает и пугается.
import { back, HUES, type Ev, type Snake, type Worm } from '../shared/snake.ts';
import type { Side } from '../shared/table.ts';
import { snip, type Art, type Cut } from './assets.ts';
import { clamp, h, lerp, weak } from './dom.ts';
import { ART } from './snake-art.ts';

/** Расцветки: тело, спинка, пятнышки. */
export const PAINT: [string, string, string][] = [['#7fbb52', '#a5d77a', '#5c9637'], ['#f3a35c', '#ffc890', '#d67c33'], ['#6cabe0', '#a5d1f3', '#4684bd'], ['#f08fb0', '#ffc0d3', '#d0638b'], ['#ab8bdb', '#d3bdf3', '#8362b8'], ['#f4cd4d', '#ffe994', '#d3a426'], ['#55c0b0', '#9be4d8', '#30958a'], ['#a97c62', '#cfa88f', '#805640']];
const STALE: [string, string, string] = ['#bdb0a2', '#d8cec2', '#998b7c'], GHOST: [string, string, string] = ['#d9e6f5', '#f2f8ff', '#b3c8e2'], INK = '#6b4630';
/** Чем кормим: урожай фермы, который узнаётся и в маленькой клетке, и цвет его брызг. */
const FOODS: [string, string][] = [['item_#apple', '#e0584a'], ['item_strawberry', '#e5484f'], ['item_#orange', '#f59a3c'], ['item_#pear', '#b9cf56'], ['item_grape', '#9a6bc4'], ['item_carrot', '#f08a35'], ['item_#cherry', '#d5384a'], ['item_tomato', '#e65a40'], ['item_#lemon', '#f5d63e'], ['item_blueberry', '#5b78c9'], ['item_pumpkin', '#f0913a'], ['item_#plum', '#8b5bb0'], ['item_watermelon', '#ea5a5a'], ['item_raspberry', '#dc4a78'], ['item_corn', '#f3cf45'], ['item_radish', '#e2557f'], ['item_#banana', '#f6db57'], ['item_eggplant', '#7d58a6']];
/** Один и тот же номер у обоих друзей даёт один и тот же плод. У пары норок плоды одинаковые: видно, куда вынырнешь. Поэтому берём их по порядку: у двух пар на поле картинки не совпадут. base у каждой игры свой. */
const foodOf = (id: number, base: number) => FOODS[((id >> 1) * 7 + (id & 1) * 5 + base) % FOODS.length];
const VEC = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const TAU = Math.PI * 2;

interface Dot { x: number; y: number; s: number; j: number }
interface Bit { x: number; y: number; vx: number; vy: number; g: number; r: number; c: string; t: number; life: number; pic?: string; spin?: number }
interface Head { angle: number; x: number; y: number; dx: number; dy: number; bump: number; gulps: number[]; bite: number; nap: number; cells: number[]; dirs: number[]; realm: number[]; seen: number }
/** Что показать: f - какая доля шага прошла, me - за кого играю, hues - расцветки сторон, night - темно ли, live - идёт ли игра. */
export interface View { f: number; me: Side; hues: Record<Side, number>; seed: number; night: boolean; live: boolean; season: string; doubt?: Side }

/** Друг на моём экране врезался, но его поворот мог просто ещё не дойти. Столько миллисекунд показываем его там, где он был. */
const BELIEVE = 250;

export class Painter {
  private whole: Worm | null = null; private fell = 0;
  readonly el = h('canvas', { class: 'pitch', 'aria-hidden': 'true' });
  private g = this.el.getContext('2d')!;
  private art: Art;
  /** Сторона клетки в точках холста и во сколько раз он плотнее экрана. */
  private c = 0; private k = 1; private w = 0; private h = 0;
  private lawn: HTMLCanvasElement | null = null; private lawnKey = '';
  private own = new Map<string, HTMLCanvasElement | null>(); private farm = new Map<string, Cut | null>(); private mask: HTMLCanvasElement | null = null; private layers: HTMLCanvasElement[] = []; private deep = 0;
  private heads = new Map<Side, Head>(); private born = new Map<string, number>(); private bits: Bit[] = []; private words: { x: number; y: number; text: string; t: number; c: string }[] = []; private late: { at: number; fn: () => void }[] = [];
  private gone: { id: number; c: number; t: number; dur: number; id2: number }[] = []; private past: { w: Worm; t: number; hue: number }[] = [];
  /** Во сколько раз крупнее рисуем мелочь: на большом поле в телефоне клетка меньше ногтя. */
  private plus = 1;
  private rings: { x: number; y: number; c: string; t: number }[] = [];          // вместо брызг, если на устройстве просят поменьше движения
  private base = 0; private tide = 0; private wave: { x: number; y: number; t: number; to: number } | null = null; private last = 0; private quiet: boolean;

  constructor(art: Art) { this.art = art; this.quiet = matchMedia('(prefers-reduced-motion: reduce)').matches; }

  // ------------------------------------------------------------ холст и картинки
  /** Поле w на h клеток по size точек экрана. */
  resize(w: number, hh: number, size: number) {
    const k = Math.min(devicePixelRatio || 1, weak ? 1.5 : 2.5), c = Math.round(size * k); this.plus = size < 18 ? 1.26 : 1;
    if (c === this.c && w === this.w && hh === this.h) return;
    this.c = c; this.k = c / size; this.w = w; this.h = hh; this.el.width = w * c; this.el.height = hh * c; this.el.style.width = `${w * size}px`; this.el.style.height = `${hh * size}px`;
    this.own.clear(); this.farm.clear(); this.lawnKey = '';
  }
  /** Новая игра: ни брызг, ни прежних голов. */
  clear() { this.whole = null; this.heads.clear(); this.born.clear(); this.bits = []; this.words = []; this.late = []; this.gone = []; this.past = []; this.tide = 0; this.wave = null; }
  /** Поворот успел в последний миг: удара не было. */
  calm() { for (const q of this.heads.values()) q.bump = 0; }
  /** Рисунок из snake-art.ts. Пока не готов, null. */
  private pic(name: string): HTMLCanvasElement | null {
    const have = this.own.get(name); if (have !== undefined) return have;
    this.own.set(name, null);
    const px = Math.round(this.c * 1.06), img = new Image(px, px), key = this.c;
    img.src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="${px}" height="${px}">${ART[name] ?? ''}</svg>`)}`;
    img.decode().then(() => { if (key !== this.c) return; const cv = h('canvas', { width: px, height: px }); cv.getContext('2d')!.drawImage(img, 0, 0, px, px); this.own.set(name, cv); }).catch(() => {});
    return null;
  }
  /** Картинка фермы. unit - сколько точек холста в одной точке игры. */
  private cut(name: string, unit: number): Cut | null {
    const key = name + unit.toFixed(2), have = this.farm.get(key); if (have !== undefined) return have;
    this.farm.set(key, null); snip(this.art, name, unit).then(q => { if (q) this.farm.set(key, q); }).catch(() => { setTimeout(() => this.farm.delete(key), 3000); });
    return null;
  }
  private at(c: number): [number, number] { return [(c % this.w + .5) * this.c, (Math.floor(c / this.w) + .5) * this.c]; }
  /** Ставит рисунок в точку: размер в клетках, поворот. */
  private put(name: string, x: number, y: number, size = 1, turn = 0, alpha = 1, flip = 1) {
    const p = this.pic(name), { g, c } = this; if (!p || alpha <= 0 || size <= 0) return;
    const d = c * size; g.save(); g.globalAlpha *= alpha; g.translate(x, y); if (turn) g.rotate(turn); if (flip < 0) g.scale(-1, 1); g.drawImage(p, -d / 2, -d / 2, d, d); g.restore();
  }
  private food(id: number, x: number, y: number, size = 1, alpha = 1) {
    const [name, tint] = foodOf(id, this.base), { g, c } = this, p = this.cut(name, c / 60), d = size;
    if (alpha <= 0 || size <= .02) return;
    g.save(); g.globalAlpha *= alpha;
    g.fillStyle = 'rgba(60, 45, 30, .2)'; g.beginPath(); g.ellipse(x, y + c * .4 * d, c * .3 * d, c * .09 * d, 0, 0, TAU); g.fill();
    if (p) { g.translate(x, y + c * .45 * d); g.scale(d, d); g.drawImage(p.cv, -p.cv.width / 2, -p.cv.height); }
    else { g.fillStyle = tint; g.beginPath(); g.arc(x, y, c * .33 * d, 0, TAU); g.fill(); }
    g.restore();
  }
  /** Трава в клетку. Рисуется один раз. */
  private ground(season: string) {
    const key = `${this.c}/${this.w}/${this.h}/${season}`; if (this.lawnKey === key) return;
    this.lawnKey = key;
    const { c, w, h: hh } = this, cv = this.lawn = h('canvas', { width: w * c, height: hh * c }), g = cv.getContext('2d')!;
    const [a, b, blade, bloom] = { spring: ['#bfdd92', '#b2d282', '#93b864', '#fff3f7'], autumn: ['#d0c46b', '#c5b85d', '#a5963f', '#e08a45'], winter: ['#f1f5fb', '#e4ecf6', '#c6d4e6', '#ffffff'] }[season] ?? ['#b2d183', '#a6c775', '#86aa56', '#fffbe8'];
    for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
      g.fillStyle = (x + y) % 2 ? a : b; g.fillRect(x * c, y * c, c, c);
      const r = Math.imul(x * 73 + y * 179 + 11, 2654435761) >>> 0;
      if (r % 7 === 0) {
        const px = (x + .25 + r % 97 / 194) * c, py = (y + .35 + r % 89 / 178) * c; g.strokeStyle = blade; g.lineWidth = Math.max(1, c * .05); g.lineCap = 'round'; g.beginPath();
        for (const [dx, dy] of [[-.11, -.13], [0, -.2], [.11, -.13]]) { g.moveTo(px, py); g.lineTo(px + dx * c, py + dy * c); } g.stroke();
      } else if (r % 23 === 1 && season !== 'winter') { const px = (x + .3 + r % 97 / 240) * c, py = (y + .3 + r % 89 / 240) * c; g.fillStyle = bloom; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(px + Math.cos(i * TAU / 5) * c * .06, py + Math.sin(i * TAU / 5) * c * .06, c * .045, 0, TAU); g.fill(); } g.fillStyle = '#f0b93f'; g.beginPath(); g.arc(px, py, c * .04, 0, TAU); g.fill(); }
    }
  }

  // ------------------------------------------------------------ тело
  /** Рисует полупрозрачное одним слоем: иначе там, где куски тела перекрываются, просвечивали бы пятна. */
  private veil(alpha: number, paint: () => void) {
    if (alpha > .98) { paint(); return; }
    const was = this.g, cv = this.layers[this.deep] ??= h('canvas'), { width, height } = this.el; if (cv.width !== width || cv.height !== height) { cv.width = width; cv.height = height; }
    const q = cv.getContext('2d')!; q.setTransform(1, 0, 0, 1, 0, 0); q.globalAlpha = 1; q.clearRect(0, 0, width, height);
    this.g = q; this.deep++; paint(); this.deep--; this.g = was;
    was.save(); was.globalAlpha *= Math.max(0, alpha); was.drawImage(cv, 0, 0); was.restore();
  }
  /** Как связаны клетки j и j+1: 0 - рядом, 1 - через край поля, 2 - через норки. */
  private link(s: Snake, w: Worm, cells: number[], j: number): number {
    const a = cells[j + 1], b = cells[j], d = w.dirs[j], [vx, vy] = VEC[d], x = a % this.w + vx, y = Math.floor(a / this.w) + vy;
    return x === b % this.w && y === Math.floor(b / this.w) ? 0 : s.has('open') && s.go(a, d) === b ? 1 : 2;
  }
  /** Точки вдоль тела от головы к хвосту. s - сколько клеток от головы, j - к какой клетке точка ближе. Каждый кусок без разрывов: змейка может ползти через край или через норки. */
  private trail(s: Snake, w: Worm, f: number): Dot[][] {
    const { c } = this, n = w.cells.length, cells = w.moved && w.tail >= 0 ? [...w.cells, w.tail] : w.cells, from = w.moved ? 1 - f : 0, to = Math.min(cells.length - 1, n - 1 + (w.moved && w.tail >= 0 ? 1 - f : 0)), out: Dot[][] = [];
    if (!n) return out;
    let run: Dot[] = []; const cut = () => { if (run.length) out.push(run); run = []; };
    for (let j = Math.floor(from + .5); j <= Math.ceil(to - .5) && j < cells.length; j++) {
      const [px, py] = this.at(cells[j]), ahead = j ? this.link(s, w, cells, j - 1) : 0, behind = j < cells.length - 1 ? this.link(s, w, cells, j) : 0;
      const A = ahead === 2 ? [0, 0] : VEC[w.dirs[j ? j - 1 : 0]], B = behind === 2 ? [0, 0] : VEC[back(w.dirs[Math.min(j, w.dirs.length - 1)])], round = Math.min(.5, Math.max(0, j - from)), bent = ahead !== 2 && behind !== 2 && (A[0] !== -B[0] || A[1] !== -B[1]);
      const lo = Math.max(from, j - .5), hi = Math.min(to, j + .5), steps = bent ? 6 : 3;
      if (j && ahead) cut();
      for (let i = run.length ? 1 : 0; i <= steps; i++) {
        const t = lerp(lo, hi, i / steps), u = t - j; let x: number, y: number;
        if (bent && Math.abs(u) < round) { const q = (u + round) / (2 * round), a = (1 - q) ** 2 * round, b = q * q * round; x = px + (A[0] * a + B[0] * b) * c; y = py + (A[1] * a + B[1] * b) * c; } else { const [vx, vy] = u < 0 ? A : B; x = px + vx * Math.abs(u) * c; y = py + vy * Math.abs(u) * c; }
        run.push({ x, y, s: t - from, j: Math.min(j, n - 1) });
      }
    }
    cut();
    return out;
  }
  /** Лента по точкам: толщина у каждой своя. */
  private ribbon(dots: Dot[], size: (d: Dot) => number, color: string) {
    const { g } = this; if (!dots.length) return;
    g.fillStyle = color; g.beginPath();
    const left: number[] = [], right: number[] = [];
    dots.forEach((d, i) => { const a = dots[Math.max(0, i - 1)], b = dots[Math.min(dots.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, r = size(d), nx = (a.y - b.y) / l * r, ny = (b.x - a.x) / l * r; left.push(d.x + nx, d.y + ny); right.push(d.x - nx, d.y - ny); });
    for (let i = 0; i < left.length; i += 2) if (i) g.lineTo(left[i], left[i + 1]); else g.moveTo(left[0], left[1]);
    for (let i = right.length - 2; i >= 0; i -= 2) g.lineTo(right[i], right[i + 1]);
    g.closePath(); g.fill();
    // на поворотах и на концах лента круглая
    g.beginPath(); for (let i = 0; i < dots.length; i++) { const d = dots[i], r = size(d); g.moveTo(d.x + r, d.y); g.arc(d.x, d.y, r, 0, TAU); } g.fill();
  }
  private worm(s: Snake, w: Worm, v: View, now: number, dt: number, hue: number, mode: '' | 'mirror' | 'gone' = '') {
    const { c } = this, runs = this.trail(s, w, w.moved ? v.f : 1), all = runs.flat(); if (!all.length) return;
    const dead = w.out && mode !== 'gone', [body, light, spot] = mode === 'mirror' ? GHOST : dead ? STALE : PAINT[hue], head = this.heads.get(w.side)!, long = all[all.length - 1].s, swell = mode === 'mirror' ? [] : head.gulps, cheese = s.has('cheese'), tiles = w.moved && w.tail >= 0 ? [...w.cells, w.tail] : w.cells, from = w.moved ? 1 - v.f : 0;
    // в сыре целые куски лежат через клетку и с места не двигаются, а между ними только ниточка
    const beads = (part: Dot[]) => { const out: Dot[][] = []; let at = -1; for (const q of part) { const t = q.s + from, k = Math.round(t); if (Math.abs(t - k) > .17 || tiles[k] === undefined || s.hole(tiles[k])) continue; if (k !== at) out.push([]); at = k; out.at(-1)!.push(q); } return out; };
    const size = (d: Dot) => { const end = long - d.s, taper = end < 2.4 ? .34 + .66 * Math.sqrt(Math.max(0, end) / 2.4) : 1; let r = .335 * taper; for (const t of swell) { const q = d.s - (now - t) / 95; if (Math.abs(q) < 1.5) r += .1 * Math.exp(-q * q * 2.6); } return r * c; };
    // прозрачные куски хвоста из другого мира (1), те, что вот-вот станут твёрдыми (2), и плотные рисуем по отдельности
    const worlds = s.has('worlds') && !dead, soft = s.melting(v.me, s.n + 1), faint = (d: Dot) => !worlds || d.s <= .6 ? 0 : w.realm[d.j] !== s.world ? 1 : soft ? 2 : 0;
    const parts: [number, Dot[]][] = []; for (const dots of runs) for (let i = 0; i < dots.length;) { const thin = faint(dots[i]); let k = i + 1; while (k < dots.length && faint(dots[k]) === thin) k++; parts.push([thin, dots.slice(i, Math.min(dots.length, k + 1))]); i = k; }
    const skin = (part: Dot[]) => {
      const { g } = this; g.save();
      if (cheese && !dead) {
        this.ribbon(part, () => c * .13, INK); this.ribbon(part, () => c * .07, spot);
        for (const q of beads(part)) { this.ribbon(q, d => size(d) + c * .062, INK); this.ribbon(q, size, body); this.ribbon(q, d => size(d) * .42, light); }
      } else {
        this.ribbon(part, d => size(d) + c * .062, INK); this.ribbon(part, size, body); this.ribbon(part, d => size(d) * .42, light);
        g.fillStyle = spot; g.beginPath(); for (let b = 1.5; b < long - .4; b++) { const q = part.find(d => d.s >= b && d.s < b + .34); if (q) { const r = size(q) * .32; g.moveTo(q.x + r, q.y); g.arc(q.x, q.y, r, 0, TAU); } } g.globalAlpha *= .75; g.fill();
      }
      g.restore();
    };
    for (const [k, alpha] of [[1, .32], [2, this.quiet ? .6 : .6 + .22 * Math.sin(now / 48)]]) { const some = parts.filter(p => p[0] === k); if (some.length) this.veil(alpha, () => { for (const p of some) skin(p[1]); }); }
    for (const p of parts) if (!p[0]) skin(p[1]);
    this.face(s, w, v, all[0], now, dt, hue, mode);
  }
  /** Голова: глазки, рот, язычок и росток на макушке. */
  private face(s: Snake, w: Worm, v: View, at: Dot, now: number, dt: number, hue: number, mode: '' | 'mirror' | 'gone') {
    const { g, c } = this, q = this.heads.get(w.side)!, dead = w.out && mode !== 'gone', [body, light, spot] = mode === 'mirror' ? GHOST : dead ? STALE : PAINT[hue], [vx, vy] = VEC[w.moved && !w.hold ? w.dirs[0] : w.dir], want = Math.atan2(vy, vx);
    let { x, y } = at, size = 1; const f = w.moved ? v.f : 1;
    if (!mode) {
      let turn = want - q.angle; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); q.angle += now - q.seen > 300 ? turn : turn * (1 - Math.exp(-dt / 42));
      // поворот друга пришёл с опозданием, и голова перескочила: догоняем плавно
      if (now - q.seen < 200 && v.live) { const ex = q.x - x, ey = q.y - y, far = Math.hypot(ex, ey); if (far > c * .62 && far < c * 2.6 && !w.hold && w.warp < 0 && this.link(s, w, w.cells, 0) === 0 && !w.safe) { q.dx = ex; q.dy = ey; } }
      const fade = Math.exp(-dt / 55); q.dx *= fade; q.dy *= fade; if (Math.hypot(q.dx, q.dy) < c * .02) q.dx = q.dy = 0;
      x += q.dx; y += q.dy; q.x = x; q.y = y; q.seen = now;
      const hit = (now - q.bump) / 170; if (hit < 1) { const p = Math.sin(hit * Math.PI) * .26 * c; x += vx * p; y += vy * p; }
    }
    if (w.cells.length > 1 && w.moved && this.link(s, w, w.cells, 0) === 2) size = Math.abs(f - .5) * 1.3 + .35;            // ныряет в норку
    const angle = mode === 'mirror' ? want : q.angle, sad = dead || mode === 'gone', dizzy = w.dizzy > 0 && !sad;
    g.save(); g.translate(x, y); g.rotate(angle); g.scale(size, size);
    // язычок
    const lick = now / 1000 % 3.4; if (!sad && !mode && lick < .34 && q.bite < .2) { const l = Math.sin(lick / .34 * Math.PI) * .34 * c; g.strokeStyle = '#d3455b'; g.lineWidth = c * .055; g.lineCap = 'round'; g.beginPath(); g.moveTo(c * .4, 0); g.lineTo(c * .46 + l, 0); g.moveTo(c * .46 + l, 0); g.lineTo(c * .54 + l, -c * .07); g.moveTo(c * .46 + l, 0); g.lineTo(c * .54 + l, c * .07); g.stroke(); }
    const open = q.bite, oval = (dx: number, dy: number, rx: number, ry: number, col: string) => { g.fillStyle = col; g.beginPath(); g.ellipse(dx * c, dy * c, rx * c, ry * c, 0, 0, TAU); g.fill(); };
    oval(.07, 0, .5, .455, INK); oval(.07, 0, .44, .395, body); oval(-.06, 0, .27, .17, light);
    if (open > .05) { oval(.36, 0, .17 * open + .03, .24 * open + .03, INK); oval(.37, 0, .13 * open, .19 * open, '#a5384a'); }
    if (mode !== 'mirror') { g.globalAlpha *= .55; oval(.24, -.3, .075, .06, '#ef7f7a'); oval(.24, .3, .075, .06, '#ef7f7a'); g.globalAlpha /= .55; }
    // глаза смотрят на экран, а не вбок: поворачиваем их вместе с головой, но бровями вверх
    const blink = !sad && (now + hue * 700) % 3900 < 130;
    for (const e of [-1, 1]) {
      g.save(); g.translate(c * .13, c * .2 * e); g.rotate(-angle);
      if (sad) { g.strokeStyle = INK; g.lineWidth = c * .06; g.lineCap = 'round'; g.beginPath(); if (mode === 'gone') { g.arc(0, -c * .02, c * .1, .15 * Math.PI, .85 * Math.PI); } else { g.moveTo(-c * .08, -c * .08); g.lineTo(c * .08, c * .08); g.moveTo(c * .08, -c * .08); g.lineTo(-c * .08, c * .08); } g.stroke(); }
      else if (dizzy) { g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, c * .16, 0, TAU); g.fill(); g.strokeStyle = '#8d5bb5'; g.lineWidth = c * .042; g.beginPath(); for (let i = 0; i < 22; i++) { const a = i * .6 + now / 130 * e, r = i / 22 * c * .13; if (i) g.lineTo(Math.cos(a) * r, Math.sin(a) * r); else g.moveTo(0, 0); } g.stroke(); }
      else if (blink) { g.strokeStyle = INK; g.lineWidth = c * .055; g.lineCap = 'round'; g.beginPath(); g.moveTo(-c * .1, 0); g.lineTo(c * .1, 0); g.stroke(); }
      else { g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, c * .155, 0, TAU); g.fill(); g.lineWidth = c * .03; g.strokeStyle = INK; g.stroke(); const lx = Math.cos(angle) * c * .055, ly = Math.sin(angle) * c * .055; g.fillStyle = '#3b2a22'; g.beginPath(); g.arc(lx, ly, c * .09, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(lx - c * .032, ly - c * .036, c * .032, 0, TAU); g.fill(); }
      g.restore();
    }
    // росток на макушке качается на ходу
    if (mode !== 'mirror') { const sway = Math.sin(now / 210) * .22; g.translate(-c * .16, 0); g.rotate(-angle + sway); g.strokeStyle = '#4d7a2c'; g.lineWidth = c * .055; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(c * .03, -c * .12, 0, -c * .22); g.stroke(); for (const e of [-1, 1]) { g.fillStyle = sad ? '#a9a076' : '#8ccc58'; g.strokeStyle = sad ? '#7d764f' : '#4d7a2c'; g.lineWidth = c * .03; g.beginPath(); g.moveTo(0, -c * .2); g.quadraticCurveTo(e * c * .07, -c * .4, e * c * .25, -c * .33); g.quadraticCurveTo(e * c * .2, -c * .17, 0, -c * .2); g.fill(); g.stroke(); } }
    g.restore();
    void spot;
    if (dizzy) for (let i = 0; i < 3; i++) { const a = now / 260 + i * TAU / 3; this.put('spark', x + Math.cos(a) * c * .62, y - c * .3 + Math.sin(a) * c * .2, .34, 0, .95); }
  }

  // ------------------------------------------------------------ весь кадр
  draw(s: Snake, v: View, now: number) {
    const pal = v.doubt && s.worms.find(w => w.side === v.doubt), { whole } = this;
    if (pal && (!whole || !pal.out && !(pal.hold && pal.safe))) { this.whole = { ...pal }; this.fell = 0; }
    else if (pal && whole) { this.fell ||= now; if (now - this.fell < BELIEVE) s = Object.assign(Object.create(s) as Snake, { heart: -1, worms: s.worms.map(w => w === pal ? { ...whole, moved: false } : w) }); }
    const { g, c } = this; if (!c) return;
    const dt = Math.min(80, now - this.last || 16), f = v.f, n = s.n + f; this.last = now; this.base = (v.seed >>> 0) % FOODS.length;
    for (const q of this.late.filter(q => q.at <= now)) q.fn(); this.late = this.late.filter(q => q.at > now);
    this.ground(v.season); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.drawImage(this.lawn!, 0, 0);
    if (s.has('worlds')) this.sky(s, now);
    const age = (key: string, wait = 0) => { let t = this.born.get(key); if (t === undefined) this.born.set(key, t = now + wait); return now - t; }, grow = (ms: number) => ms < 0 ? 0 : ms > 260 ? 1 : 1 + Math.sin(ms / 260 * Math.PI) * .22 - (1 - ms / 260) ** 2 * 1;
    // плоды, которые едут по полю
    const glide = (from: number, to: number, since: number, dur: number): [number, number] => { const [x, y] = this.at(to); if (from === to || from < 0) return [x, y]; const [a, b] = this.at(from), p = clamp((n - since) / dur, 0, 1), far = Math.hypot(x - a, y - b) > c * 7 || s.has('open') && Math.max(Math.abs(x - a), Math.abs(y - b)) > c * 1.5 && dur < 3.5; return far ? [x, y] : [lerp(a, x, p), lerp(b, y, p)]; };
    for (const t of s.toads) if (t.to >= 0) { const [x, y] = this.at(t.to), p = 1 - clamp((t.left - f) / (s.warn + 1), 0, 1); g.fillStyle = `rgba(66, 48, 30, ${.12 + .16 * p})`; g.beginPath(); g.ellipse(x, y + c * .12, c * (.2 + .22 * p), c * (.12 + .13 * p), 0, 0, TAU); g.fill(); g.strokeStyle = `rgba(214, 97, 63, ${.4 + .5 * Math.abs(Math.sin(now / 110))})`; g.lineWidth = c * .055; g.setLineDash([c * .16, c * .12]); g.beginPath(); g.arc(x, y, c * .43, 0, TAU); g.stroke(); g.setLineDash([]); }
    for (const [q, d] of s.arrows) { const [x, y] = this.at(q); this.put('arrow', x, y, grow(age('a' + q)) * this.plus, (d - 1) * Math.PI / 2); }
    for (const q of s.fruits) if (q.mat >= 0) { const [x, y] = this.at(q.mat); this.put('mat', x, y, grow(age('m' + q.id)) * (1 + .04 * Math.sin(now / 240))); }
    for (const q of s.fruits) if (q.mate && q.mat < 0) { const [x, y] = this.at(q.at); this.put('hole', x, y, grow(age('f' + q.id, 0))); }
    for (const w of [...s.live, ...this.past.map(p => p.w)]) for (let j = 0; j + 1 < w.cells.length; j++) if (this.link(s, w, w.cells, j) === 2) for (const q of [w.cells[j], w.cells[j + 1]]) { const [x, y] = this.at(q); this.put('hole', x, y); }
    for (const q of s.gates) { const up = q.cells.length > 1 && q.cells[1] - q.cells[0] === this.w, soon = s.soon(q); for (const e of q.cells) { const [x, y] = this.at(e), shut = s.shut.includes(e); this.put(shut ? 'shut' : 'ajar', x, y, 1, up ? Math.PI / 2 : 0); if (soon) this.put('shut', x, y, 1, up ? Math.PI / 2 : 0, .25 + .35 * Math.abs(Math.sin(now / 90))); } }
    for (const q of s.stones) { const [x, y] = this.at(q), a = age('s' + q), drop = clamp(a / 190, 0, 1); this.put('stone' + (1 + q * 7 % 3), x, y - (1 - drop * drop) * c * 1.6, 1.02, 0, Math.min(s.falling(q) ? .55 : 1, a / 90)); }
    for (const skin of s.skins) for (const q of skin) { const [x, y] = this.at(q); this.put('skin', x, y, 1.02, 0, Math.min(s.falling(q) ? .55 : 1, clamp(age('k' + q) / 200, .3, 1))); }
    // плоды
    for (const q of s.fruits) {
      const wait = q.since < 0 ? this.gone.length ? 140 : 0 : 0, a = age('f' + q.id, wait), key = q.mate ? Math.min(q.id, q.mate) : q.id, [x, y0] = glide(q.from, q.at, q.since, q.mat >= 0 ? 1 : s.has('wings') ? 3 : 2), fly = s.has('wings') && !q.lock && q.mat < 0, y = y0 - (fly ? c * (.1 + .06 * Math.sin(now / 170 + q.id)) : 0), beat = 1 + .035 * Math.sin(now / 260 + q.id * 2), big = grow(a) * beat;
      if (q.mat >= 0) { this.put('crate', x, y, grow(a) * 1.02); continue; }
      if (fly) for (const e of [-1, 1]) this.put('wing', x + e * c * .46, y - c * .1, .72, e * (-.25 + Math.sin(now / 60 + q.id) * .5), 1, e);
      this.food(key, x, y, (q.lock ? .7 : q.mate ? .72 : 1) * big);
      if (s.has('shy') && !q.lock) this.eyes(x, y - c * .04, s, now);
      if (q.lock) this.put('cage', x, y, grow(a) * 1.04);
      for (let d = 0; d < 4; d++) if (q.guard >> d & 1) this.put('fence', x, y0, 1.06, d * Math.PI / 2, grow(a) > .5 ? 1 : 0);
    }
    for (const q of this.gone) { const p = (now - q.t) / q.dur; if (p < 1) { const [x, y] = this.at(q.c); this.food(q.id2 || q.id, x, y, p > .8 ? (1 - p) * 5 : 1); } } this.gone = this.gone.filter(q => now - q.t < q.dur);
    for (const q of s.keys) { const [x, y] = this.at(q); this.put('pin', x, y, grow(age('p' + q)) * this.plus * (1 + .06 * Math.sin(now / 190)), Math.sin(now / 420) * .12); }
    for (const q of s.shrooms) { const [x, y] = this.at(q); this.put('shroom', x, y, grow(age('h' + q)) * this.plus); }
    if (s.gold >= 0) { const [x, y] = this.at(s.gold), left = clamp((s.till - n) / s.span, 0, 1); g.strokeStyle = '#f2b632'; g.lineWidth = c * .09; g.lineCap = 'round'; g.beginPath(); g.arc(x, y, c * .52, -Math.PI / 2, -Math.PI / 2 + TAU * left); g.stroke(); this.put('apple', x, y, (.92 + .06 * Math.sin(now / 130)) * grow(age('g' + s.gold + s.till))); }
    if (s.heart >= 0) { const [x, y] = this.at(s.heart), p = now / 520 % 1; g.strokeStyle = `rgba(226, 84, 100, ${.6 * (1 - p)})`; g.lineWidth = c * .08; g.beginPath(); g.arc(x, y, c * (.4 + .5 * p), 0, TAU); g.stroke(); this.put('heart', x, y, .96 + .1 * Math.abs(Math.sin(now / 260))); }
    // змейки
    for (const w of s.worms) if (!this.heads.has(w.side)) this.heads.set(w.side, { angle: Math.atan2(VEC[w.dir][1], VEC[w.dir][0]), x: 0, y: 0, dx: 0, dy: 0, bump: 0, gulps: [], bite: 0, nap: 0, cells: [], dirs: [], realm: [], seen: 0 });
    for (const p of this.past) { const a = (now - p.t) / 900; this.veil(Math.max(0, 1 - a) * .8, () => this.worm(s, p.w, { ...v, f: 1 }, now, dt, p.hue, 'gone')); } this.past = this.past.filter(p => now - p.t < 900);
    if (s.has('mirror')) {          // после удара отражение остаётся: иначе не видно, обо что она ударилась. А у той, что тает, тает и оно
      const twin = (w: Worm, a: number, v: View) => this.veil((s.play === 'two' && w.side === v.doubt ? .24 : .62) * a, () => this.worm(s, { ...w, cells: w.cells.map(q => s.flip(q)), dirs: w.dirs.map(back), dir: back(w.dir), tail: w.tail < 0 ? -1 : s.flip(w.tail), warp: -1 }, v, now, dt, v.hues[w.side], 'mirror'));
      for (const w of s.worms) if (w.cells.length && (!w.out || s.end)) twin(w, 1, v);
      for (const p of this.past) twin(p.w, 1 - (now - p.t) / 900, { ...v, f: 1 });
    }
    for (const w of s.worms) {
      if (!w.cells.length) continue;
      const q = this.heads.get(w.side)!, near = this.hungry(s, w); q.bite += ((near ? 1 : 0) - q.bite) * (1 - Math.exp(-dt / 55)); q.gulps = q.gulps.filter(t => (now - t) / 95 < w.cells.length + 2); q.cells = w.cells; q.dirs = w.dirs; q.realm = w.realm;
      this.veil(w.safe && !w.out ? .55 + .35 * Math.sin(now / 75) : 1, () => this.worm(s, w, v, now, dt, v.hues[w.side]));
    }
    const unit = c / 38;
    for (const t of s.toads) { const p = clamp((n - t.since) / 2.4, 0, 1), jump = p < 1 && t.from !== t.at, [x, y] = jump ? [lerp(this.at(t.from)[0], this.at(t.at)[0], p), lerp(this.at(t.from)[1], this.at(t.at)[1], p) - Math.sin(p * Math.PI) * c * .9] : this.at(t.at), k = now / 1000 + t.at; if (!jump) { g.fillStyle = 'rgba(255, 250, 240, .6)'; g.strokeStyle = INK; g.lineWidth = c * .04 * this.plus; g.beginPath(); g.arc(x, y, c * .45 * this.plus, 0, TAU); g.fill(); g.stroke(); } this.stand(jump ? `toad_jump_f${1 + Math.min(3, Math.floor(p * 4))}` : k % 5 < .8 ? `toad_croak_f${Math.floor(k / .2) % 4 + 1}` : 'toad_sit_f1', x, y + c * .36, unit * this.plus, this.at(t.at)[0] < this.at(t.from)[0] ? -1 : 1, '#8f9c3f'); }
    if (s.mouse && s.mouse.at >= 0) { const m = s.mouse, [x, y] = glide(m.from, m.at, m.since, 3), dx = this.at(m.at)[0] - this.at(m.from)[0], dy = m.at - m.from, up = dy < 0 && !dx, run = Math.floor(now / 70) % 8 + 1; this.stand(`animal_mouse_walk_${up ? 'b' : 'f'}${run}`, x, y + c * .38, c / 42 * this.plus, dx < 0 ? -1 : 1, '#a59a92'); }
    this.sparks(now, dt);
    if (v.night) this.dusk(s, now, v);
    for (const q of this.words) { const p = (now - q.t) / 850; g.globalAlpha = 1 - p * p; g.font = `900 ${Math.round(c * .62)}px 'Nunito Variable', sans-serif`; g.textAlign = 'center'; g.lineWidth = c * .15; g.lineJoin = 'round'; g.strokeStyle = '#fffaf0'; g.strokeText(q.text, q.x, q.y - p * c * 1.1); g.fillStyle = q.c; g.fillText(q.text, q.x, q.y - p * c * 1.1); } g.globalAlpha = 1; this.words = this.words.filter(q => now - q.t < 850);
  }
  /** Картинка фермы, стоящая ногами в точке. Пока она грузится, вместо неё цветной кружок. */
  private stand(name: string, x: number, y: number, unit: number, dir: number, tint: string) { const p = this.cut(name, unit), { g, c } = this; g.fillStyle = 'rgba(60, 45, 30, .2)'; g.beginPath(); g.ellipse(x, y, c * .3, c * .09, 0, 0, TAU); g.fill(); if (!p) { g.fillStyle = tint; g.beginPath(); g.arc(x, y - c * .3, c * .28, 0, TAU); g.fill(); return; } g.save(); g.translate(x, y); g.scale(dir, 1); g.drawImage(p.cv, -p.x, -p.y); g.restore(); }
  /** Испуганные глазки у плода. */
  private eyes(x: number, y: number, s: Snake, now: number) { const { g, c } = this, w = s.live[0], [hx, hy] = w ? this.at(w.cells[0]) : [x, y], a = Math.atan2(hy - y, hx - x), t = Math.hypot(hx - x, hy - y) < c * 4 ? Math.sin(now / 24) * c * .012 : 0; for (const e of [-1, 1]) { g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = c * .03; g.beginPath(); g.arc(x + e * c * .12 + t, y, c * .105, 0, TAU); g.fill(); g.stroke(); g.fillStyle = '#3b2a22'; g.beginPath(); g.arc(x + e * c * .12 + t + Math.cos(a) * c * .04, y + Math.sin(a) * c * .04, c * .055, 0, TAU); g.fill(); } }
  /** Сейчас укусит: рот открывается заранее. */
  private hungry(s: Snake, w: Worm) { if (w.out) return false; const a = s.go(w.cells[0], w.dir), b = a < 0 ? -1 : s.go(a, w.dir), tasty = (c: number) => c >= 0 && (c === s.gold || c === s.heart || s.fruits.some(f => f.at === c && !f.lock && f.mat < 0)); return tasty(a) || tasty(b) || this.gone.some(q => q.c === w.cells[0]); }
  /** Солнечный и лунный мир: новый расходится кругом от головы. */
  private sky(s: Snake, now: number) {
    const { g, c, w, h: hh } = this, p = this.wave ? clamp((now - this.wave.t) / 520, 0, 1) : 1, to = this.wave ? this.wave.to : s.world, moon = (a: number) => { g.save(); g.globalAlpha = a; g.fillStyle = '#4a4f9e'; g.fillRect(0, 0, w * c, hh * c); g.restore(); };
    if (p >= 1) { if (to) moon(.42); return; }
    if (!to) moon(.42);
    const r = p * Math.hypot(w, hh) * c, { x, y } = this.wave!; g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip(); g.drawImage(this.lawn!, 0, 0); if (to) moon(.42); g.restore(); g.strokeStyle = to ? 'rgba(210, 205, 255, .8)' : 'rgba(255, 240, 180, .9)'; g.lineWidth = c * .16; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke();
  }
  /** Ночь: светло только вокруг головы, а плоды время от времени вспыхивают, как светлячки. */
  private dusk(s: Snake, now: number, v: View) {
    const { c, w, h: hh } = this, k = .5, W = Math.ceil(w * c * k), H = Math.ceil(hh * c * k); this.mask ??= h('canvas'); const m = this.mask; if (m.width !== W || m.height !== H) { m.width = W; m.height = H; }
    const q = m.getContext('2d')!, glow = (x: number, y: number, r: number, a: number) => { const t = q.createRadialGradient(x * k, y * k, 0, x * k, y * k, r * c * k); t.addColorStop(0, `rgba(0,0,0,${a})`); t.addColorStop(.55, `rgba(0,0,0,${a * .92})`); t.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = t; q.beginPath(); q.arc(x * k, y * k, r * c * k, 0, TAU); q.fill(); };
    const round = s.has('open') ? [0, -1, 1] : [0], shine = (x: number, y: number, r: number, a: number) => { for (const i of round) for (const j of round) { const X = x + i * w * c, Y = y + j * hh * c, R = r * c; if (X > -R && Y > -R && X < w * c + R && Y < hh * c + R) glow(X, Y, r, a); } };          // без забора за краем соседняя клетка: свет достаёт и туда
    q.globalCompositeOperation = 'source-over'; q.clearRect(0, 0, W, H); q.fillStyle = 'rgba(22, 24, 58, .95)'; q.fillRect(0, 0, W, H); q.globalCompositeOperation = 'destination-out';
    for (const e of s.worms) {
      const d = this.heads.get(e.side); if (!d || !e.cells.length) continue;
      const x = d.x || this.at(e.cells[0])[0], y = d.y || this.at(e.cells[0])[1], far = clamp(520 / s.pace, 3.7, 6); shine(x, y, v.live ? far : Math.max(5, far), 1);          // чем быстрее ползёт, тем дальше светит
      if (s.has('mirror') && (!e.out || s.end) && !(s.play === 'two' && e.side === v.doubt)) shine(w * c - x, hh * c - y, 1.5, .85);          // своё отражение несётся навстречу: в темноте от него не увернуться
    }
    for (const e of s.fruits) { const a = Math.max(0, Math.sin(now / 620 + e.id * 1.9) - .35) / .65; if (a > 0) glow(...this.at(e.at), 1.15, a * .8); if (e.mat >= 0) glow(...this.at(e.mat), .9, a * .6); }
    for (const e of [...s.keys, s.gold, s.heart]) if (e >= 0) glow(...this.at(e), 1.1, .7);
    this.g.drawImage(m, 0, 0, w * c, hh * c);
  }
  private sparks(now: number, dt: number) {
    const { g, c } = this, d = dt / 1000;
    for (const q of this.rings) { g.globalAlpha = Math.max(0, 1 - (now - q.t) / 420); g.strokeStyle = q.c; g.lineWidth = c * .1; g.beginPath(); g.arc(q.x, q.y, c * .46, 0, TAU); g.stroke(); } this.rings = this.rings.filter(q => now - q.t < 420);
    for (const b of this.bits) { b.x += b.vx * d; b.y += b.vy * d; b.vy += b.g * d; const p = (now - b.t) / b.life; if (p >= 1 || p < 0) continue; if (b.pic) { this.put(b.pic, b.x, b.y, b.r * (1 - p * .5), (b.spin ?? 0) * p, 1 - p * p); continue; } g.globalAlpha = 1 - p * p; g.fillStyle = b.c; g.beginPath(); g.arc(b.x, b.y, b.r * c * (1 - p * .6), 0, TAU); g.fill(); }
    g.globalAlpha = 1; this.bits = this.bits.filter(b => now - b.t < b.life);
  }
  /** Брызги в клетке. */
  private burst(cell: number, n: number, color: string | string[], now: number, more: Partial<Bit> & { speed?: number } = {}) { if (cell < 0) return; const [x, y] = this.at(cell), { c } = this, cols = [color].flat(), { speed = 3.4, ...rest } = more; if (this.quiet) { this.rings.push({ x, y, c: cols[0], t: now }); return; } for (let i = 0; i < (weak ? n >> 1 : n); i++) { const a = Math.random() * TAU, v = c * speed * (.4 + Math.random() * .8); this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - c * 1.4, g: c * 9, r: .05 + Math.random() * .07, c: cols[i % cols.length], t: now, life: 380 + Math.random() * 260, ...rest }); } }
  private say(cell: number, text: string, now: number, c = '#54823b') { const [x, y] = this.at(cell); this.words.push({ x, y: Math.max(this.c * .9, y), text, t: now, c }); }

  /** Что-то случилось на поле: брызги, пыль, искры. */
  event(e: Ev, all: Ev[], s: Snake, now: number) {
    const q = e.side && this.heads.get(e.side), bite = s.pace * .55;
    switch (e.t) {
      case 'eat': { const f = e.id ?? 0, hole = all.find(q => q.t === 'hole' && q.at === e.at), mate = hole?.id, id2 = mate ? Math.min(f, mate) : f; this.gone.push({ id: f, c: e.at, t: now, dur: bite, id2 }); if (mate) this.gone.push({ id: mate, c: hole!.to!, t: now, dur: s.pace, id2 }); this.late.push({ at: now + bite, fn: () => { this.burst(e.at, 11, [foodOf(id2, this.base)[1], '#fff3d0'], performance.now()); this.say(e.at, '+1', performance.now()); q?.gulps.push(performance.now()); } }); break; }
      case 'bonus': this.burst(e.at, 18, ['#f7cf4a', '#fff2b0'], now); this.say(e.at, '+3', now, '#b27a12'); q?.gulps.push(now); break;
      case 'mouse': this.burst(e.at, 10, ['#d8cbb8', '#fff'], now); this.say(e.at, '+1', now); break;
      case 'steal': this.burst(e.at, 9, ['#c9b48f', '#e8dcc0'], now); break;
      case 'crash': this.late.push({ at: now + 80, fn: () => this.burst(e.to! >= 0 ? e.to! : e.at, 7, '#ffd75e', performance.now(), { pic: 'spark', r: .5, spin: 3, g: 0, life: 520 }) }); break;
      case 'stop': if (q && now - q.bump > 400) q.bump = now; break;
      case 'sleep': case 'life': if (q?.cells.length) this.past.push({ w: { side: e.side!, cells: q.cells.slice(), dirs: q.dirs.slice(), realm: q.realm.slice(), dir: q.dirs[0], grow: 0, out: false, hold: 0, safe: 0, dizzy: 0, ate: 0, warp: -1, flip: false, shed: false, wish: -1, hope: 0, tail: -1, moved: false, leap: -99, strain: 0 }, t: now, hue: this.hue(e.side!) }); if (q) { q.gulps = []; q.seen = 0; } break;
      case 'flip': if (q) { q.seen = 0; q.gulps = []; } this.burst(e.at, 8, '#fff', now, { pic: 'spark', r: .34, g: 0, life: 420 }); this.burst(e.to!, 5, '#fff', now, { pic: 'spark', r: .3, g: 0, life: 380 }); break;
      case 'shed': for (const c of s.skins.at(-1) ?? []) this.burst(c, 3, ['#cfc6ba', '#a99d8f'], now, { speed: 1.8 }); break;
      case 'stone': this.late.push({ at: now + 180, fn: () => this.burst(e.at, 8, ['#a58a63', '#cbb48a'], performance.now(), { speed: 2.4 }) }); break;
      case 'key': this.burst(e.at, 10, '#fff', now, { pic: 'spark', r: .4, g: 0 }); for (const f of s.fruits) this.burst(f.at, 7, ['#8b8794', '#c5c1cd'], now, { speed: 2.6 }); break;
      case 'crate': this.burst(e.at, 14, ['#c58a4e', '#e8bd84', '#8f5a2b'], now); break;
      case 'stuck': this.burst(e.at, 14, ['#d8c39c', '#f0e4c8'], now, { speed: 2.2, g: 0 }); break;
      case 'dizzy': this.burst(e.at, 14, ['#b06ad0', '#e2a8f2', '#d6613f'], now); break;
      case 'world': { const [x, y] = this.at(e.at); this.wave = { x, y, t: now, to: s.world }; break; }
      case 'hop': this.burst(e.at, 5, ['#b9a06f', '#8fae5b'], now, { speed: 1.8 }); break;
      case 'wake': this.burst(e.at, 12, '#e8596b', now, { pic: 'heart', r: .42, g: -this.c * 2, life: 800 }); break;
      case 'gold': this.burst(e.at, 8, '#fff', now, { pic: 'spark', r: .4, g: 0 }); break;
    }
  }
  /** Расцветка стороны: её узнаём из последнего кадра. */
  private hue(side: Side) { return this.hues[side]; }
  hues: Record<Side, number> = { a: 0, b: 2 };
}
/** Змейка на значке цвета: по ней выбирают расцветку. */
export const swatch = (i: number) => { const [a, b, c] = PAINT[i % HUES]; return `radial-gradient(circle at 34% 30%, ${b} 0 22%, transparent 24%), radial-gradient(circle at 66% 68%, ${c} 0 13%, transparent 15%), ${a}`; };
