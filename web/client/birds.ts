// Птицы на ферме: прилетают по общим часам, ходят, клюют, сидят на заборах, в кронах и на крыше. Кто бывает и когда, описано в shared/birds.ts.
// Всё это зависит только от места и часов, поэтому хозяин и гости видят одних и тех же птиц. Спугнуть их может тот, кто подошёл близко.
import { BIRDS, whoComes, type Bird } from '../shared/birds.ts';
import { seeded } from '../shared/farm.ts';
import { scares } from '../shared/game.ts';
import { cost } from '../shared/path.ts';
import { Pic } from './assets.ts';
import { choose, ease, num } from './life.ts';
import { TreeView } from './trees.ts';
import { Ember, hash, iso, rnd, type Shade, type View } from './views.ts';
import type { World } from './world.ts';

/** Раз в столько секунд может прилететь стайка. */
const FLOCK = 17;
/** Сколько секунд гостит обычная, нечастая, редкая и очень редкая птица: от и сколько ещё сверху. */
const STAY = [[14, 14], [20, 15], [45, 25], [60, 30]];
/** Ближе стольких полуклеток к себе не подпускает. Редкие доверчивее, иначе их не записать. */
const SHY = [2.3, 1.9, 1.1, 1.1];
/** На чём можно посидеть, кроме дерева и крыши. */
const POSTS = ['fence', 'birdhouse', 'lamp', 'barrel', 'bench', 'gnome', 'snowman', 'hay', 'cart', 'well'];
/** Ворона-вредитель на грядке крупнее, чем гостья на лугу. */
const SIZE: Record<string, number> = { crow: .78 };
/** Сколько раз в секунду повторяются занятия, которых у остальных птиц нет. */
const RATE: Record<string, number> = { caw: .9, preen: .6 };

/** Место, куда птица садится: точка ног на экране, слой, а если это предмет, то он сам и точка на нём. */
interface Seat { x: number; y: number; z?: number; v?: View; dx?: number; up?: number; roof?: boolean }
interface Step { at: number; time: number; act: string; x: number; y: number; px: number; py: number; dir: number }
/** Одна птица на ферме. */
export interface Birdie {
  id: string; b: Bird; p: Pic; s: Shade; lit: Ember | null; seed: number; size: number; tall: number;
  at: number; till: number; from: number; fall: number; land: number;      // когда прилетает и улетает, с какой высоты, как быстро и сколько секунд снижается
  seat: Seat; dir: number; plan: Step[]; i: number; rare: boolean;
  gone: number; x: number; y: number; z: number; vx: number; vy: number;   // улетает с этого места
  down: boolean; met: boolean; joy: number; star: number;
}
const inCells = (x: number, y: number) => ({ x: x / 48 + y / 24, y: y / 24 - x / 48 });

export class Flocks {
  list: Birdie[] = [];
  private w: World; private key: number; private last = -Infinity; private move = new Float32Array(2);
  constructor(w: World) { this.w = w; this.key = num(w.place()); }

  // ------------------------------------------------------------ расписание
  private arrive(now: number) {
    const k = Math.floor(now / FLOCK);
    if (k < this.last - 2) this.last = k - 1; else if (k <= this.last) return;             // часы чуть подвинулись назад: эта стайка уже была
    for (let n = Math.max(k - 6, this.last + 1); n <= k; n++) this.flock(n, now);           // кто прилетел раньше, чем игрок вошёл, ещё здесь
    this.last = k;
  }
  private flock(n: number, now: number) {
    const { w, key } = this, r = seeded(`птицы|${key}|${n}`), at = n * FLOCK + r() * 8, night = w.sun.night > .5, lazy = r();
    const id = whoComes(r, w.year.season(), night, k => w.art.has(k + '_sit_f1')), b = BIRDS[id], [stay, more] = STAY[b.rare], till = at + stay + r() * more;
    if (lazy < (night && !b.night ? .5 : .12) || now > till) return;                        // ночью почти все спят
    const many = b.flock[0] + Math.floor(r() * (b.flock[1] - b.flock[0] + 1)), dir = r() < .5 ? 1 : -1, flee = r() < .5 ? 1 : -1, perch = r(), size = SIZE[id] ?? 1, rec = w.art.rec(id + '_sit_f1')!, wide = rec.s[0] * size, tall = rec.s[1] * size;
    const seats = (perch < .42 ? this.perch(id, b, many, wide, Math.floor(r() * 1e6)) : null) ?? this.ground(id, b, many, wide, r);
    seats.forEach((seat, j) => {
      const q = seeded(`птица|${key}|${n}|${j}`), from = 260 + j * 30, fall = tall > 40 ? 1 : 1.5, p = new Pic(w.art), land = Math.log((from + 40) / 40) / fall, start = at + j * .2;
      p.visible = false; w.things.addChild(p);
      this.list.push({
        id, b, p, s: w.shadow(wide * .8 + 3, wide * .3 + 1.5, .3), lit: id === 'firebird' ? new Ember(w, p) : null, seed: Math.floor(q() * 1e6), size, tall, at: start, till: till + q() * .8, from, fall, land,
        seat, dir, plan: this.plan(id, b, seat, till + 1 - start - land, dir, tall, q), i: -1, rare: b.rare > 1 && !j, gone: 0, x: 0, y: 0, z: 0, vx: (70 + q() * 80) * flee, vy: -(tall > 40 ? 130 : 190) + q() * 50, down: false, met: false, joy: -9, star: q() * 2,
      });
    });
  }

  // ------------------------------------------------------------ куда сесть
  /** Возле пугала вороны не садятся. */
  private safe(id: string, o: { cx: number; cy: number }) { return id !== 'crow' || !this.w.g.farm.objs.some(q => q.id === 'scarecrow' && scares(q, o)); }
  /** Дерево, забор или крыша. null - сесть не на что. */
  private perch(id: string, b: Bird, many: number, wide: number, salt: number): Seat[] | null {
    const { w } = this, like = (v: View) => hash(v.o.x * 41 + v.o.y, v.o.y * 37 + v.o.x, salt), all = [...w.views.values()].filter(v => this.safe(id, v.o)), ways: (() => Seat[])[] = [];
    const row = (j: number) => (j % 2 ? 1 : -1) * Math.ceil(j / 2) * (wide * .9 + 3);
    if (b.tree) ways.push(() => {
      const v = choose(all.filter((q): q is TreeView => q instanceof TreeView), like), out: Seat[] = [];
      if (v) for (let j = 0; j < many; j++) { const dx = row(j) + (hash(salt, j) - .5) * 22, up = v.tree.crest(dx) - 5; if (up > 24) out.push({ x: v.bx + dx, y: v.by - up, z: v.depth + .02 + j * .001, v, dx, up }); }
      return out;
    });
    if (b.post) ways.push(() => all.filter(v => POSTS.includes(v.o.id)).sort((p, q) => like(q) - like(p)).slice(0, many).map(v => ({ v, up: v.crest() - 1 })).filter(q => q.up > 6).map(({ v, up }) => ({ x: v.bx, y: v.by - up, z: v.depth + .02, v, dx: 0, up })));
    if (b.roof) ways.push(() => { const out: Seat[] = [], mid = (hash(salt, 7) - .5) * 90; for (let j = 0; j < many; j++) { const x = mid + row(j), up = w.house.crest(x) - 2; if (up > 30) out.push({ x, y: -26 - up, z: -3.98 + j * .001, roof: true }); } return out; });
    for (let i = 0, k = Math.floor(hash(salt, 3) * ways.length); i < ways.length; i++) { const out = ways[(k + i) % ways.length](); if (out.length) return out; }
    return null;
  }
  /** Свободная трава. Водяные птицы держатся у воды, а редкие садятся на самой ферме, чтобы их было видно. */
  private ground(id: string, b: Bird, many: number, wide: number, r: () => number): Seat[] {
    const f = this.w.g.farm, salt = r() * 1e6, pool = b.water ? choose(f.objs.filter(o => o.id === 'pond' || o.id === 'fountain' || o.id === 'well'), o => hash(o.x, o.y, salt)) : null, pad = b.rare > 1 ? 0 : 4;
    for (let i = 0; i < 26; i++) {
      const u = r(), v = r(), near = pool && i < 12, cx = near ? pool.x - 1 + Math.floor(u * (pool.w + 2)) : Math.floor(-pad + u * (f.n + pad * 2 + 1)), cy = near ? pool.y - 1 + Math.floor(v * (pool.h + 2)) : Math.floor(-pad + v * (f.n + pad * 2 + 1));
      if (!this.free(id, cx, cy)) continue;
      const out: Seat[] = [];
      for (let j = 0; j < many; j++) {
        const [x0, y0] = iso(cx + .15 + r() * .7, cy + .15 + r() * .7), x = x0 + (j % 2 ? 1 : -1) * Math.ceil(j / 2) * (wide * 1.05 + 4), y = y0 + (j ? (r() - .5) * 16 : 0), c = inCells(x, y);
        if (!j || this.free(id, Math.floor(c.x), Math.floor(c.y))) out.push({ x, y });
      }
      return out;
    }
    return [];
  }
  private free(id: string, x: number, y: number) { return cost(this.w.g.farm, x, y) === 1 && this.safe(id, { cx: x + .5, cy: y + .5 }); }

  // ------------------------------------------------------------ чем заняться
  /** Все дела птицы до отлёта. Числа берутся по пять на дело, чтобы у всех вышло одно и то же. */
  private plan(id: string, b: Bird, seat: Seat, len: number, dir: number, tall: number, r: () => number): Step[] {
    const out: Step[] = [], high = !!seat.v || !!seat.roof, does = ['peck', 'caw', 'preen'].filter(k => (k !== 'peck' || !high || b.still) && this.w.art.has(`${id}_${k}_f1`)), reach = Math.max(26, tall * 1.6);
    let x = 0, y = 0;
    for (let at = 0; at < len;) {
      const v = r(), a = r(), c = r(), d = r(), e = r(), px = x, py = y; let act = 'sit', time = 1 + a * 2.4;
      if (does.length && v < (high ? .35 : .45)) { act = does[Math.floor(c * does.length)]; const rate = act === 'peck' ? b.busy : RATE[act]; time = Math.max(1, Math.round((1 + a * 1.8) * rate)) / rate; }
      else if (!high && v < .8) {                                                          // смотреть спиной птицы не умеют: идут вбок и чуть вниз
        const way = c < .68 ? dir : -dir, far = reach * (.5 + d), nx = x - way * far, ny = y + far * (e * .56 - .2), q = inCells(seat.x + nx, seat.y + ny);
        dir = way;
        if (Math.hypot(nx, ny) < reach * 3.2 && this.free(id, Math.floor(q.x), Math.floor(q.y))) { act = 'walk'; x = nx; y = ny; time = far / (b.pace * 26.8); }
      } else if (v > .9) dir = -dir;
      out.push({ at, time, act, x, y, px, py, dir });
      at += time;
    }
    return out;
  }

  // ------------------------------------------------------------ каждый кадр
  tick(dt: number, now: number) {
    const { w } = this;
    this.arrive(now);
    const people = [w.sim.me, w.sim.pet, ...(w.g.visit ? [] : [w.sim.ivan]), ...[...w.folk.values()].filter(q => q.k.seen).map(q => q.k)];
    this.list = this.list.filter(q => this.live(q, dt, now, people));
  }
  private live(q: Birdie, dt: number, now: number, people: { x: number; y: number }[]): boolean {
    const { w } = this, { p, s, b, seat } = q, age = now - q.at, id = q.id;
    if (age < 0) { p.visible = s.visible = false; return true; }
    let { x, y } = seat, z = 0, dir = q.dir, name = '';
    const flap = Math.max(1.3, Math.min(4.5, 62 / q.tall)), t = age - q.land;
    if (q.gone) {
      const u = now - q.gone;
      if (u > 3.2) { this.drop(q); return false; }
      x = q.x + q.vx * u; y = q.y; z = q.z - q.vy * u; dir = q.vx > 0 ? -1 : 1;
      name = w.art.frame(id + (w.art.count(id + '_fly_b') ? '_fly_b' : '_fly_f'), now * flap * 1.1 + q.seed % 97 / 97);
    } else {
      if (seat.v instanceof TreeView && t > -.6) { seat.v.tree.sway(seat.dx!, -seat.up!, this.move); x += this.move[0]; y += this.move[1]; }       // ветка качается
      if (t < 0) { z = Math.max(0, (q.from + 40) * Math.exp(-q.fall * age) - 40); x += z * q.dir * .9; name = w.art.frame(id + '_fly_f', now * flap + q.seed % 97 / 97); }
      else {
        while (q.i + 1 < q.plan.length && (q.i < 0 || q.plan[q.i + 1].at <= t)) { q.i++; if (q.plan[q.i].act === 'caw' && t - q.plan[q.i].at < 1) w.noise('crow', x, y, .35); }
        const st = q.plan[q.i]; let k = 1, hop = 0; dir = q.dir;
        if (st) {
          const e = t - st.at; dir = st.dir; k = Math.min(1, e / st.time);
          if (st.act !== 'walk') name = st.act === 'sit' ? '' : w.art.frame(`${id}_${st.act}_f`, e * (st.act === 'peck' ? b.busy : RATE[st.act]));
          else {
            const far = Math.hypot(st.x - st.px, st.y - st.py), own = w.art.has(id + '_walk_f1');
            if (own && b.gait === 'walk') name = w.art.frame(id + '_walk_f', far * k / (q.tall * .8));
            else {                                                                        // прыжок: присела, взлетела, приземлилась
              const n = Math.max(1, Math.round(far / (q.tall * 1.1))), c = Math.min(n - 1e-4, k * n), u = c - Math.floor(c), up = Math.max(0, Math.min(1, (u - .18) / .7));
              name = own ? w.art.frame(id + '_walk_f', u) : ''; hop = Math.sin(up * Math.PI) * q.tall * .26; k = (Math.floor(c) + ease(up)) / n;
            }
          }
          x += st.px + (st.x - st.px) * k; y += st.py + (st.y - st.py) * k;
        }
        z = hop; name ||= this.calm(q, t);
        if (!q.down) this.landed(q, x, y, t);
        const c = seat.v ? { x: seat.v.o.cx, y: seat.v.o.cy } : inCells(x, y), shy = seat.v ? 1.2 : SHY[b.rare];
        const scared = !seat.roof && people.some(o => Math.hypot(o.x - c.x, o.y - c.y) < shy) || !!seat.v && w.views.get(seat.v.o.uid) !== seat.v;
        if (scared || now > q.till) { q.gone = now; q.x = x; q.y = y; q.z = z; if (scared) this.voice(q, x, y, .6); }
      }
    }
    const joy = now - q.joy, on = w.seen(x, y - z, 60);
    if (joy < .7) z += Math.abs(Math.sin(joy * 9)) * q.tall * .3 * (1 - joy / .7);
    p.visible = on; s.visible = on && !seat.v && !seat.roof;
    if (on) {
      p.show(name || id + '_sit_f1'); p.dir = dir; p.kx = p.ky = q.size; p.fit(); p.position.set(x, y - z); p.zIndex = q.gone || t < 0 ? 8e3 : seat.z ?? y / 12;
      s.position.set(x, y); s.alpha = .3 * Math.max(0, 1 - z / 80);
      // редкие искрятся всегда, а новая для альбома изредка подмигивает звёздочкой
      if (t > 0 && !q.gone && (b.rare > 1 || !w.g.s.birds[id]) && (q.star -= dt) < 0) { q.star = b.rare > 1 ? rnd(.5, 1.1) : rnd(2.2, 4); w.sparks.twinkle(x, y - q.tall * .6, 1, q.tall * .55); }
      if (q.lit && Math.random() < dt * 7) w.sparks.fly('fx_spark', { x: x + rnd(-24, 24), y: y - z - rnd(4, q.tall), vx: rnd(-8, 8), vy: rnd(-22, -6), life: rnd(.8, 1.6), size: rnd(4, 7), add: true, tint: 0xffc04a, alpha: .9 });
    }
    q.lit?.burn(w, 1);
    return true;
  }
  /** Стоит спокойно: моргает, оглядывается, иногда распушится. */
  private calm(q: Birdie, t: number): string {
    const n = this.w.art.count(q.id + '_sit_f'), k = Math.floor(t / 1.5), u = t / 1.5 - k, v = hash(q.seed, k);
    return q.id + '_sit_f' + (n < 4 ? v < .4 ? Math.min(n, 2) : 1 : v < .3 ? u < .12 ? 2 : 1 : v < .62 ? u > .1 && u < .85 ? 3 : 1 : v < .74 && u < .5 ? 4 : 1);
  }
  private landed(q: Birdie, x: number, y: number, t: number) {
    const { w } = this, { g } = w;
    q.down = true;
    if (t < 1 && q.seed % 5 < 3) this.voice(q, x, y, .4);
    if (q.rare && !g.s.birds[q.id]) { g.toast('Прилетел кто-то редкий! Найди его и нажми'); g.sound('gift'); }
    else if (w.seen(x, y, -30)) g.bird();
  }
  /** Голоса есть у ворон и мелких птиц, крупные молчат. */
  private voice(q: Birdie, x: number, y: number, vol: number) { if (q.id === 'crow') this.w.noise('crow', x, y, vol * .8); else if (q.tall < 22) this.w.noise('sparrow', x, y, vol); }
  private drop(q: Birdie) { q.p.destroy(); q.s.destroy(); q.lit?.destroy(); }

  // ------------------------------------------------------------ нажатие
  /** Птица в этой точке мира. pad - насколько можно промахнуться. */
  at(x: number, y: number, pad: number): Birdie | null {
    let best: Birdie | null = null, near = 1;
    for (const q of this.list) {
      const { p } = q, r = p.rec;
      if (!p.visible || !r) continue;
      const w = r.s[0] * q.size / 2, h = r.s[1] * q.size / 2, d = Math.hypot((x - p.x - (w - r.o[0] * q.size) * p.dir) / (w + pad), (y - p.y + r.o[1] * q.size - h) / (h + pad));
      if (d < near) { near = d; best = q; }
    }
    return best;
  }
  /** Обрадовалась: подпрыгнула и подала голос. true - эту птицу ещё не трогали. */
  greet(q: Birdie): boolean {
    const { w } = this, fresh = !q.met;
    q.met = true; q.joy = w.now; this.voice(q, q.p.x, q.p.y, .9); w.sparks.twinkle(q.p.x, q.p.y - q.tall * .5, 5, q.tall * .7);
    return fresh;
  }
  destroy() { for (const q of this.list) this.drop(q); this.list = []; }
}
