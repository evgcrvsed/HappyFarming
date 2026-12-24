// Плодовые деревья в 16 состояниях года: 1-4 весна, 5-8 лето, 9-12 осень, 13-16 зима. Плодов здесь нет, их вешает игра.
import { smooth, ell, rnd, mix } from './lib.mjs';
import { Pile, obj, sil, silLine, at, join, inside, ink, sphere, tone, vary, blade, palm, LOBES, tube, horn, fill, flat, pen, lg, rg, M, n2, pol, lerp, clamp } from './things-kit.mjs';
import * as T0 from './things-treefruit.mjs';
import { stump, moss } from './things-trees.mjs';
import { wood, bole, skeleton, snowWood, snowClump, drift, pillow, foliage, filler, flow, deg, SNOW } from './new-wood.mjs';

// ------------------------------------------------------------ краски по временам года
const GREEN = { // [к какому цвету, насколько] для листопадных
  2: ['#cbe07a', .66], 3: ['#cbe07a', .6], 4: ['#bfe068', .5], 5: ['#aeda5c', .3], 6: ['#8fc850', .06], 7: ['#3f8a52', .26], 8: ['#a3a04c', .24], 9: ['#aea64a', .36] };
const EVER = { // для вечнозелёных
  1: ['#4f6f50', .42], 2: ['#5c7f50', .3], 3: ['#6f9a50', .14], 4: ['#a6d25c', .22], 5: ['#aeda5c', .28], 6: ['#8fc850', .06], 7: ['#3f8a52', .22], 8: ['#a3a04c', .22], 9: ['#c4a840', .22], 10: ['#d2ac3c', .3], 11: ['#8d9350', .48], 12: ['#5f7150', .55], 13: ['#93aaa4', .42], 14: ['#7f9c92', .3], 15: ['#7f9c92', .26], 16: ['#4f7260', .4] };
const shift = (c, [to, k]) => mix(c, to, k);
const WARM = { gold: '#f2c64e', honey: '#eaaa44', orange: '#e58e46', red: '#d2705a', rust: '#c07a48', lemon: '#f0d878', wine: '#b8586a', olive: '#b4b45a' };
const FALL = { // какие краски осенью и сколько каждой
  mixed: [['gold', .4], ['honey', .28], ['orange', .2], ['red', .12]], cherry: [['orange', .36], ['red', .3], ['honey', .2], ['gold', .14]], lemon: [['gold', .5], ['lemon', .3], ['honey', .2]], apple: [['gold', .46], ['honey', .22], ['orange', .16], ['red', .16]],
  plum: [['red', .3], ['wine', .24], ['orange', .26], ['honey', .2]], silver: [['lemon', .42], ['olive', .34], ['gold', .24]], oak: [['rust', .4], ['honey', .28], ['orange', .2], ['gold', .12]], berry: [['red', .34], ['orange', .3], ['gold', .24], ['wine', .12]], pink: [['orange', .3], ['gold', .34], ['honey', .24], ['red', .12]] };
const pick = (list, h) => { let s = 0; for (const [n, w] of list) { s += w; if (h < s) return WARM[n]; } return WARM[list[0][0]]; };

// ------------------------------------------------------------ цветы: лёгкие, одним контуром
/** Цветок из n лепестков радиуса r. lit от -1 до 1 - свет. */
export function bud(r, { n = 5, c = '#ffffff', shade = '#d9def0', centre = '#f7c64a', w = .46, pointed = false } = {}, lit = 0, rot = 0) {
  let d = ''; for (let i = 0; i < n; i++) { const a = rot + i * 360 / n, q = (u, v) => { const [x, y] = pol(a, u * r); const [X, Y] = pol(a + 90, v * r); return [x + X, y + Y]; }; d += pointed ? smooth([q(0, 0), q(.42, -w * .9), q(1, 0), q(.42, w * .9)], true, 5) : smooth([q(0, 0), q(.44, -w), q(.92, -w * .62), q(1, 0), q(.92, w * .62), q(.44, w)]); }
  const col = lit > 0 ? c : mix(c, shade, clamp(-lit * 1.3)), s = fill(d, rg(0, 0, r, [[0, mix(shade, c, .1)], [.5, col], [1, col]]), `stroke="${tone(shade, -.12)}" stroke-width=".22"`);
  return obj(s + (centre ? `<circle r="${n2(r * .26)}" fill="${centre}" stroke="${tone(centre, -.3)}" stroke-width=".2"/>` : ''), sil(d));
}
/** Висячая серёжка длиной l. */
const catkin = (l, c, g) => { let s = '', m = ''; const n = Math.max(4, Math.round(l / 1.25)), b = (g() - .5) * 2; for (let i = 0; i < n; i++) { const t = i / (n - 1), x = b * t * t, y = t * l, r = 1.45 * (1 - t * .35), d = ell(x, y, r, 1.05); s += `<path d="${d}" fill="${tone(c, i % 2 ? .12 : -.06)}" stroke="${tone(c, -.35)}" stroke-width=".18"/><path d="${ell(x - r * .3, y - .3, r * .4, .35)}" fill="${tone(c, .55)}"/>`; m += sil(d); } return obj(s, m); };

// ------------------------------------------------------------ породы
const SHAPE = {
  round: [[-16, -71, 15], [15, -72, 15], [0, -77, 15.5], [-25, -56, 14], [25, -57, 14], [-10, -60, 16], [11, -61, 16], [-19, -42, 14], [20, -43, 14], [1, -47, 16]],
  wide: [[-19, -68, 14.5], [18, -69, 14.5], [0, -75, 17], [-26, -54, 14], [26, -55, 14], [-11, -60, 16], [13, -60, 16], [-21, -42, 14], [22, -43, 14], [0, -47, 16]],
  tall: [[-9, -78, 12.5], [9, -78, 12.5], [0, -82, 12], [-18, -65, 13.5], [18, -66, 13.5], [0, -68, 15.5], [-22, -49, 13.5], [22, -50, 13.5], [-8, -53, 15], [9, -54, 15], [-13, -38, 12], [14, -38, 12], [0, -41, 13]],
  oak: [[-14, -72, 14.5], [14, -73, 14.5], [0, -77, 15], [-26, -61, 14], [26, -62, 14], [-9, -62, 16], [11, -62, 16], [-26, -45, 13.5], [26, -46, 13.5], [-11, -45, 14], [13, -46, 14], [1, -50, 15]],
  goose: [[-14, -40, 11], [14, -41, 11], [0, -43, 12], [-27, -29, 11], [27, -30, 11], [-10, -31, 13], [12, -31, 13], [-24, -16, 10], [24, -16, 10], [0, -18, 13]],
};
const bark = { warm: '#ab8058', grey: '#9d8e79', dark: '#8d6a4b', red: '#ad7756', olive: '#a89a7c' };
const L = (w, o = {}) => (x, y, a, l, lit, c) => blade(x, y, a, l, l * w, tone(c, lit), { prof: 'egg', veins: 0, mid: .4, line: .2, bend: 14, n: 8, ...o });
const white = { c: '#ffffff', shade: '#d3dcee', centre: '#f5c94e' };
export const KIND = {
  cherry: { c: '#74b548', leaf: L(.36, { teeth: .1, tn: 6 }), trunk: { c: bark.red, w: 9.5 }, fall: 'cherry', bloom: { type: 'cloud', r: 3.5, c: '#fff1f5', shade: '#f0b7c8', centre: '#ee9fb0', base: '#f3c9d5' } },
  pomegranate: { c: '#58a452', leaf: L(.24), len: 8.8, n: 1.15, trunk: { c: bark.grey, w: 9 }, fall: 'lemon', bloom: { type: 'dots', r: 4, part: .15, n: 6, c: '#f78a62', shade: '#e06444', centre: '#ffd76a', w: .4 } },
  pear: { c: '#7fba48', shape: 'tall', len: 8, leaf: L(.4, { prof: 'heart' }), trunk: { c: bark.warm, w: 9.5, h: 38 }, fall: 'lemon', bloom: { type: 'cloud', r: 3.4, c: '#ffffff', shade: '#d9e4c8', centre: '#e8c866', base: '#e6eed8' } },
  apple: { c: '#6fb44a', shape: 'wide', leaf: L(.36), trunk: { c: bark.warm, w: 11 }, fall: 'apple', bloom: { type: 'cloud', r: 3.6, c: '#fffafa', shade: '#f3c2cb', centre: '#f3cf78', base: '#f4dadd' } },
  plum: { c: '#7dab54', leaf: L(.3, { teeth: .08, tn: 6 }), trunk: { c: bark.dark, w: 9, lean: 2 }, fall: 'plum', bloom: { type: 'cloud', r: 3.3, c: '#ffffff', shade: '#cfd6ee', centre: '#f7dc86', base: '#e3e7f5' } },
  buckthorn: { c: '#9bb892', leaf: L(.15, { prof: 'lance', bend: 8 }), len: 10.5, n: 1.5, trunk: { c: bark.grey, w: 8.5 }, fall: 'silver', bloom: { type: 'dots', r: 2.3, part: .32, n: 4, c: '#ffe67a', shade: '#eebd3c', centre: '#f0ac3a' } },
  lemon: { ever: 1, c: '#7fbb40', leaf: L(.3, { mid: .5 }), trunk: { c: bark.warm, w: 9 }, bloom: { r: 3.5, part: .2, pointed: true, w: .42, ...white } },
  lime: { ever: 1, c: '#4a9c4c', leaf: L(.34), trunk: { c: bark.grey, w: 9 }, bloom: { r: 3.1, part: .22, pointed: true, w: .42, ...white } },
  gooseberry: { c: '#7cb650', shape: 'goose', len: 9, n: 1.1, cy: -24, leaf: (x, y, a, l, lit, c) => palm(...pol(a, l * .45, x, y), l * .56, tone(c, lit), { rot: a, sq: .92, lobes: LOBES.maple, cut: .55, teeth: .1, tn: 12, vein: .32, line: .2 }), stems: [[[-3, 0, 3], [-8, -10, 2.6], [-20, -26, 1.8]], [[3, 0, 3], [9, -11, 2.6], [21, -26, 1.8]], [[-1, 1, 3.2], [-4, -14, 2.6], [-8, -36, 1.8]], [[1, 1, 3.2], [5, -14, 2.6], [9, -36, 1.8]], [[-4, 0, 2.4], [-14, -6, 2], [-26, -14, 1.5]], [[4, 0, 2.4], [15, -6, 2], [26, -14, 1.5]]], trunk: { c: '#ab8d68' }, fall: 'berry', bloom: { type: 'dots', r: 2.4, part: .42, c: '#f6fbe4', shade: '#cfdfa4', centre: '#dcc060' } },
  apricot: { c: '#8dbf4c', len: 8, leaf: L(.42, { prof: 'heart' }), trunk: { c: bark.red, w: 10 }, fall: 'pink', bloom: { type: 'cloud', r: 3.5, c: '#fff0ee', shade: '#f2b9b4', centre: '#ea9a92', base: '#f7d3cd' } },
  hazel: { c: '#7bb14e', shape: 'wide', len: 9.4, n: .86, leaf: L(.46, { prof: 'heart', teeth: .1, tn: 7 }), stems: [[[-5, 0, 4], [-9, -18, 3.4], [-19, -44, 2.4], [-24, -58, 1.8]], [[5, 0, 4], [10, -18, 3.4], [20, -44, 2.4], [25, -58, 1.8]], [[-2, 0, 4.2], [-3, -20, 3.6], [-7, -48, 2.6], [-10, -66, 1.8]], [[2, 1, 4.2], [4, -20, 3.6], [8, -48, 2.6], [11, -66, 1.8]], [[0, 0, 3.6], [.6, -24, 3], [0, -56, 2.2], [0, -72, 1.6]]], trunk: { c: '#a5886a' }, fall: 'lemon', bloom: { type: 'catkin', l: 10, n: 40, c: '#f2d862', leaf: 0 } },
  grapefruit: { ever: 1, c: '#57a552', shape: 'wide', len: 9.2, leaf: L(.4), trunk: { c: bark.warm, w: 11 }, bloom: { r: 3.8, part: .2, ...white } },
  oak: { c: '#6ea848', shape: 'oak', len: 9.4, leaf: (x, y, a, l, lit, c) => blade(x, y, a, l * 1.12, l * .36, tone(c, lit), { teeth: .34, tn: 4, veins: 0, mid: .4, line: .2, bend: 10, prof: 'drop' }), trunk: { c: '#97714e', w: 15, h: 42 }, limb: 5.4, fall: 'oak', bloom: { type: 'catkin', l: 6, n: 60, c: '#dfe47c', leaf: 1 } },
  orange: { ever: 1, c: '#5eab46', leaf: L(.36, { mid: .5 }), trunk: { c: bark.warm, w: 9.5 }, bloom: { r: 3.4, part: .22, pointed: true, w: .44, ...white } },
  olive: { ever: 1, c: '#a0b58a', len: 9.6, n: 1.35, leaf: L(.16, { prof: 'lance', bend: 8 }), trunk: { c: bark.olive, w: 12, h: 42, twist: 2.4 }, bloom: { r: 2.2, part: .34, n: 4, c: '#fffbe6', shade: '#e8dfae', centre: '#ffdc6a' } },
  avocado: { ever: 1, c: '#66aa50', len: 11, n: .82, leaf: L(.34, { mid: .55 }), trunk: { c: bark.grey, w: 10 }, bloom: { r: 2.4, part: .36, n: 6, c: '#e8f09a', shade: '#b4c758', centre: '#f0ca5a', pointed: true } },
};

// ------------------------------------------------------------ сборка дерева
const ready = new Map();
function grow(id, own) {
  if (ready.has(id)) return ready.get(id);
  const K = own || KIND[id], j = rnd('shape' + (K.seed || id)), S = (Array.isArray(K.shape) ? K.shape : SHAPE[K.shape || 'round']).map(([x, y, r]) => [x + (j() - .5) * 4, y + (j() - .5) * 3, r + (j() - .5) * 1.6]);
  const { w = 10, h = 40, lean = 0, twist = 0 } = K.trunk, X = y => lean * Math.min(1, y / h) + Math.sin(Math.min(1, y / h) * TAU) * twist, top = K.top || -Math.min(...S.map(q => q[1])) - 3;
  const stems = K.stems || [[...Array(8)].map((_, i) => { const y = lerp(h * .55, top, i / 7); return [X(y), -y, lerp(w * .8, 2, i / 7)]; })];
  const sk = skeleton(S, stems, { seed: K.seed || id, limb: K.limb || w * .36 || 3.4, cy: K.cy ?? -54, n: K.twigs || 7, sq: K.sq || .9, twig: K.twig || 1.35 }), T = { K, S, sk, clumps: foliage(S, sk, { len: K.len || 8.5, n: K.n || 1, seed: K.seed || id, sq: K.sq || .9 }) };
  T.back = sk.slice(0, 5).flatMap(q => q.wood); T.front = sk.slice(5).flatMap(q => q.wood); T.stems = K.stems ? stems.map(q => flow(q, 16)) : [stems[0].map(q => q)];
  T.bole = K.body || (c => K.stems ? wood(T.stems, c) : bole(c, { w, h, X, top, roots: K.roots ?? 1 }));
  ready.set(id, T); return T;
}
const TAU = Math.PI * 2;
const DRY = { // листопадные: size размер листа, keep доля листьев, full густая крона, off насколько лист сидит на ветке, gold доля жёлтых
  1: { buds: 1 }, 2: { size: .46, keep: .7, off: .9 }, 3: { bloom: 1, size: .42, keep: .4, off: .8 }, 4: { size: .84, keep: 1, full: .8, bloom: .22 }, 5: { size: .98, keep: 1, full: 1 }, 6: { size: 1, keep: 1, full: 1 }, 7: { size: 1, keep: 1, full: 1 }, 8: { size: 1, keep: 1, full: 1, gold: .08 },
  9: { size: 1, keep: 1, full: 1, gold: .36 }, 10: { size: 1, keep: 1, full: 1, gold: .94 }, 11: { size: .96, keep: .5, off: .5, gold: 1 }, 12: { size: .88, keep: .1, off: .85, gold: 1, dull: 1 }, 13: { frost: 1 }, 14: { snow: 1.15 }, 15: { snow: 3.1 }, 16: { snow: 2.2, patch: .25, wet: 1 } };
const EDGE = n => n <= 2 ? '#5f5238' : n === 3 ? '#8a5f6a' : n <= 8 ? '#46602c' : n <= 11 ? '#86562c' : n === 12 ? '#6a4f38' : '#7d88b4';

function bloomOn(p, T, st, n) {
  const B = T.K.bloom, g = rnd('bl' + T.K.c);
  if (B.type === 'catkin') { if (st.bloom < 1) return; const tips = T.sk.flatMap(q => q.tips).filter((_, i) => i % 3 === 0).map(q => [q[0], q[1], g()]).sort((a, b) => a[2] - b[2]).slice(0, B.n).sort((a, b) => a[1] - b[1]); for (const [x, y] of tips) p.add(at(catkin(B.l * (.8 + g() * .4), B.c, g), x * .94, y * .985), .2, .4, 1); return; }
  const part = B.type === 'cloud' ? .13 : (B.part || .3) * (st.bloom < 1 ? .4 : 1), list = T.clumps.flatMap(q => q.L).filter(f => f.h < part && f.t > .2).sort((a, b) => a.y - b.y);
  for (const f of list) p.add(at(bud(B.r * (.86 + f.q * .28), B, f.lit + .1, f.a), f.x, f.y), .22, .4, 1);
}
function deciduous(id, n, own) {
  const T = grow(id, own), { K, S, sk, clumps } = T, st = { ...DRY[n] }, shade = c => st.wet ? tone(c, -.2) : n === 1 ? tone(c, -.12) : st.frost || st.snow ? mix(c, '#c9d2e4', st.frost ? .3 : .16) : c, bk = shade(K.trunk.c);
  const cloud = n === 3 && K.bloom.type === 'cloud', dots = n === 3 && K.bloom.type === 'dots'; if (dots) Object.assign(st, { size: .66, keep: .85, off: .45 });
  const p = new Pile(cloud ? '#b07f92' : n >= 9 && n <= 12 ? '#5a3010' : n >= 13 ? '#5a628c' : undefined), green = GREEN[n] ? shift(K.c, GREEN[n]) : K.c, fall = FALL[K.fall || 'mixed'];
  const colour = f => { if (st.gold && f.q < st.gold) { const c = st.gold < .2 ? WARM.gold : st.gold < .5 ? mix(pick(fall, f.h), WARM.gold, .45) : pick(fall, f.h); return st.dull ? mix(c, '#a87a54', .45) : c; } return st.gold > .5 ? WARM.olive : green; };
  const base = st.gold > .5 ? mix(pick(fall, .3), '#a0622e', .55) : st.gold ? mix(green, '#9a8a3a', .3) : green;
  if (st.full) {
    p.add(wood(T.back.concat(T.front), K.twigC ? shade(K.twigC) : bk), 0); p.add(T.bole(bk, n), 0); p.add(filler(S, tone(base, -.42)), 0);
    clumps.forEach((q, i) => { const o = new Pile(p.c), lit = (-(q.y - (K.cy ?? -58)) / 34) * .13 - q.x / 40 * .08; o.add(obj(flat(q.base, tone(base, -.42 + lit)), sil(q.base)), 0); for (const f of q.L) if (f.rank >= (K.thin || 0)) o.add(K.leaf(f.x, f.y, f.a, f.len * st.size, f.lit + lit, colour(f)), f.s * .8, .5, 1.1); p.add(o.obj(), i ? .34 : 0, .7, 3); });
  } else if (cloud) {
    const B = K.bloom; p.add(wood(T.back, bk), 0); p.add(T.bole(bk, n), 0); p.add(wood(T.front, bk), 0);
    clumps.forEach((q, i) => { const o = new Pile('#b98a9c'), lit = (-(q.y + 58) / 34) * .2 - q.x / 40 * .14; const small = smooth([...Array(9)].map((_, k) => pol(k * 40 + q.r, q.r * (.74 + .06 * Math.sin(k * 2.4 + i)), q.x, q.y - 1)).map(([x, y]) => [x, q.y + (y - q.y) * .9])); o.add(obj(flat(small, mix(B.base, B.shade, clamp(.35 - lit))), sil(small)), 0);
      for (const f of q.L) if (f.h < .82) o.add(at(bud(B.r * (.88 + f.q * .3), B, f.lit * 1.6 + lit + .06, f.a), f.x, f.y), f.s * .55, .4, .9); else if (f.t > .5) o.add(K.leaf(f.x, f.y, f.a, f.len * .5, f.lit, green), .16, .4, .8); p.add(o.obj(), i ? .3 : 0, .6, 2.4); });
  } else {
    p.add(wood(T.back, tone(K.twigC ? shade(K.twigC) : bk, -.1)), 0);
    const list = st.keep ? clumps.flatMap(q => q.L).filter(f => 1 - f.rank < st.keep || (st.keep < .3 && f.rank > 1 - st.keep)) : [], spot = f => [lerp(f.x, f.bx, st.off || 0), lerp(f.y, f.by, st.off || 0)];
    const leaves = part => { for (const f of list.filter(part).map(f => [f, ...spot(f)]).sort((a, b) => a[2] - b[2])) p.add(K.leaf(f[1], f[2], f[0].a, f[0].len * st.size, f[0].lit * .8 + (part.back ? -.14 : 0), colour(f[0])), .22, .4, 1); };
    const back = f => f.t < .4, front = f => f.t >= .4; back.back = 1;
    if (st.keep > .3) leaves(back);
    p.add(T.bole(bk, n), 0); p.add(wood(T.front, K.twigC ? shade(K.twigC) : bk), 0);
    if (st.buds) { const g = rnd('buds' + id); for (const [x, y, w] of sk.flatMap(q => q.tips)) if (g() < .75) { const d = ell(x, y - .3, 1, 1.35); p.add(obj(`<path d="${d}" fill="${g() < .4 ? '#c98d78' : '#b9c46a'}" stroke="#7a6a3a" stroke-width=".18"/><path d="${ell(x - .3, y - .8, .4, .45)}" fill="#f0eec0"/>`, sil(d)), 0); } }
    leaves(st.keep > .3 ? front : () => true);
    if (st.frost) { const k = snowWood(T.back.concat(T.front, T.stems), .62, { seed: id }); p.add(k, 0); }
    if (st.snow) { p.add(snowWood(T.back.concat(T.front, T.stems), st.snow, { seed: id, patch: st.patch }), .16, .3, .9); if (st.snow > 2) { const g = rnd('caps' + id), caps = S.flatMap(([x, y, r], i) => { const W = sk[i].wood, L = W[0], out = []; for (const [q, k] of [[L[12], .27], [L[7], .2], [W[1 + 3 * (i % 3)][4], .19], [W[10][4], .19], [W[16][4], .17]]) if (!st.patch || g() < .5) out.push(...pillow(q[0], q[1] - r * k * (st.patch ? .3 : .55), r * k * (st.patch ? .62 : 1) * (.85 + g() * .3), g)); return out; }); p.add(drift(caps), .12, .3, .8); } }
  }
  if (st.bloom && !cloud) bloomOn(p, T, st, n);
  if (K.after) K.after(p, n, T);
  return ink(p.obj().s, .5, EDGE(n));
}
function evergreen(id, n, own) {
  const T = grow(id, own), { K, S, clumps } = T, bk = n === 1 || n === 16 ? tone(K.trunk.c, -.18) : n >= 13 ? mix(K.trunk.c, '#c9d2e4', .16) : K.trunk.c, c = shift(K.c, EVER[n]), p = new Pile(n >= 13 ? '#2c4038' : undefined);
  const keep = n === 11 ? .92 : n === 12 ? .87 : 1, tips = { 2: .3, 3: .24, 4: .7, 5: .3 }[n] || 0, tip = mix(K.c, '#cfe87a', .62), frost = { 13: .55, 14: .3, 15: .2 }[n] || 0, snow = { 14: 1, 15: 3, 16: 2 }[n];
  if (!K.body) p.add(wood(T.back.concat(T.front), bk), 0); p.add(T.bole(bk, n), 0); p.add(filler(S, tone(c, -.44)), 0);
  clumps.forEach((q, i) => {
    const o = new Pile(p.c), lit = (-(q.y - (K.cy ?? -58)) / 34) * .13 - q.x / 40 * .08; o.add(obj(flat(q.base, tone(c, -.44 + lit)), sil(q.base)), 0);
    for (const f of q.L) { if (f.rank > keep - (K.thin || 0)) continue; let k = c; if (f.t > .5 && f.h < tips) k = tip; if (n === 10 && f.q < .1) k = WARM.gold; if (n === 9 && f.q < .03) k = WARM.gold; if (frost) k = mix(k, '#e6eef8', clamp(frost * (.55 + f.lit * 1.1), 0, .8)); o.add(K.leaf(f.x, f.y, f.a, f.len * (n === 4 && k === tip ? .92 : 1), f.lit + lit, k), f.s * .8, .5, 1.1); }
    p.add(o.obj(), i ? .34 : 0, .7, 3);
    if (snow) snowClump(q.x, q.y, q.r, snow, id + i).forEach((s, j) => { p.add(s, .16, .3, .9); if (snow === 3) for (const f of q.L.filter(f => j ? f.t < .5 && f.y > q.y - q.r * .1 : f.t > .3 && f.t < .7 && f.y < q.y).filter((_, m) => m % 3 === j).slice(0, 3)) p.add(K.leaf(f.x, f.y + 1.4, f.a, f.len * .9, f.lit + lit, mix(c, '#e6eef8', .12)), .16, .3, .8); });
  });
  if (K.after) K.after(p, n, T); else { if (n === 3) bloomOn(p, T, { bloom: 1 }, n); if (n === 4) bloomOn(p, T, { bloom: .3 }, n); }
  return ink(p.obj().s, .5, n >= 14 ? '#64789a' : n >= 9 && n <= 11 ? '#6a6428' : '#3c5a30');
}
export const SPECIAL = {};
/** Дерево id в состоянии n (1-16). */
export const yearTree = (id, n) => SPECIAL[id] ? SPECIAL[id](n) : KIND[id].ever ? evergreen(id, n) : deciduous(id, n);

// ------------------------------------------------------------ ель: ярусы пушистых лап
const LIFT = { 13: .5, 14: .22, 15: .14 }; // насколько листва побелела от инея
function spruce(n, { tiers = [[-15, 37, 17], [-27, 33, 16], [-39, 28, 15], [-51, 23, 14], [-62, 18, 13], [-72, 13, 11], [-81, 8, 9]], top = -82, w0 = 8, seed = 'spruce', keep = 1 } = {}) {
  const [to, k0] = EVER[n], c0 = mix('#4b9468', to, k0 * (n === 9 || n === 10 ? .7 : .85)), c = LIFT[n] ? mix(c0, '#e6eef8', LIFT[n]) : c0, g = rnd(seed), p = new Pile('#1c3a2a'), snow = { 14: 1.15, 15: 3, 16: 2 }[n], tips = { 2: .45, 3: 1, 4: .8, 5: .4 }[n] || 0;
  const paw = (x, y, a, l, w, lit) => blade(x, y, a, l, w, tone(c, lit), { prof: t => .16 + .84 * Math.sin(Math.PI * Math.min(1, t * .92 + .06)) ** .8, teeth: .5, tn: 11, veins: 0, mid: .7, vc: tone(c, .4), line: .18, bend: 16, n: 10 });
  const flakes = (x, y, a, l, w, r) => { if (n !== 14) return null; const s = Math.sign(Math.cos(a * Math.PI / 180)) || 1, q = [], t0 = n === 15 ? .3 : n === 16 ? .5 + r * .1 : .46, t1 = n === 15 ? .95 : n === 16 ? .86 : .9, m = Math.max(4, Math.ceil(l * (t1 - t0) / (snow * .75))), R0 = (n === 14 ? 1 : n === 16 ? 1.7 : 2.3) * (.72 + w * .06); for (let i = 0; i < m; i++) { const u = i / (m - 1), t = lerp(t0, t1, u), [X, Y] = pol(a - s * 8 * t, l * t, x, y), R = R0 * (.5 + .55 * Math.sin(Math.PI * (u * .86 + .1)) + .08 * Math.sin(u * 9 + a)); q.push([X, Y - w * .12 - R * .35, R, .8]); } return drift(q); };
  p.add(bole(n === 1 || n === 16 ? '#7a5a40' : '#9a7450', { w: w0, h: 26, top: 30, end: w0 * .7 }), 0);
  tiers.forEach(([y, w, d], j) => {
    const o = new Pile('#1c3a2a'), m = Math.max(4, Math.round(w / 3.3)), base = `M${n2(-w * .8)} ${n2(y + d * .1)}Q0 ${n2(y + d * .55)} ${n2(w * .8)} ${n2(y + d * .1)}L0 ${n2(y - d * 1.1)}z`, U = [], S = [];
    o.add(obj(flat(base, tone(c, -.46)), sil(base)), 0); for (let i = 0; i <= m; i++) U.push((i / m - .5) * 2); U.sort((a, b) => Math.abs(b) - Math.abs(a));
    for (const u of U) {
      const r1 = g(), r2 = g(), r3 = g(), tx = u * w, ty = y + d * (.62 - Math.abs(u) * .62) + (r1 - .5) * 2, bx = tx * .25, by = y - d * .72, a = deg(Math.atan2(-(ty - by), tx - bx) * 180 / Math.PI), l = Math.hypot(tx - bx, ty - by) * 1.06, pw = 3.1 + w * .062; if (r3 > keep && Math.abs(u) < .9) continue;
      o.add(paw(bx, by, a, l, pw, -u * .1 - .04 + j * .02 + (1 - Math.abs(u)) * .06), .26, .4, 1.2);
      if (r2 < tips) { const [X, Y] = pol(a - (Math.cos(a * Math.PI / 180) >= 0 ? 1 : -1) * 9, l * .74, bx, by); o.add(blade(X, Y, a, l * .3 + 2, pw * .62, mix(K_TIP, c, .12), { teeth: .4, tn: 5, veins: 0, mid: .5, line: .16, bend: 18 }), .12, .2, .6); }
      const f = flakes(bx, by, a, l, pw, r2); if (f) S.push([ty, f]);
    }
    S.sort((a, b) => a[0] - b[0]).forEach(q => o.add(q[1], .14, .2, .8));
    if (n >= 15) { const L = [], N = Math.max(3, Math.round(w / (n === 15 ? 4.2 : 6))), gg = rnd('band' + j); for (let i = 0; i <= N; i++) { const u = (i / N - .5) * 2 * .92, q = gg(), R = (n === 15 ? 3.5 : 2.5) * (.8 + q * .45) * (w < 15 ? .74 : 1); if (n === 16 && Math.sin(i * 2.3 + j * 2.9) < -.1) continue; L.push(...pillow(u * w * .84, y + d * (.62 - Math.abs(u) * .62) - d * (n === 15 ? .46 : .44) + (q - .5) * 2, R, gg).map(z => [...z, .72])); } if (L.length) o.add(drift(L), .16, .3, 1); }
    p.add(o.obj(), j ? .34 : 0, .3, 2.6);
  });
  for (const a of [90, 64, 116]) p.add(paw(0, top, a, 13, 2.6, a > 90 ? .14 : .04), .24);
  if (snow) p.add(drift(n === 14 ? [[0, top - 9, 1.2, .8], [-1.6, top - 5, 1.3, .7]] : n === 15 ? [[0, top - 9, 2.7, .95], [-1, top - 6.4, 2.9, .85], [1.6, top - 5.6, 2.9, .85], [-3.2, top - 3, 2.8, .8], [3.4, top - 2.6, 2.7, .8], [0, top - 2.6, 3, .8]] : [[-1.6, top - 5, 1.9, .8], [.6, top - 6, 1.6, .8]]), .14, .2, .8);
  return ink(p.obj().s, .5, n >= 14 ? '#5f7898' : '#2c5240');
}
const K_TIP = '#bfe48a';
SPECIAL.spruce = n => spruce(n);

// ------------------------------------------------------------ опята: старый пень, грибы вешает игра
function oldStump(n, { mossy = 1, k = 1, bare = false, rear } = {}) {
  const g = rnd('honey16'), wet = n === 1 || n === 12 || n === 16, wc = mix(wet ? '#8a6a4c' : '#ab8259', '#c9d2e4', n >= 13 ? .14 : 0), p = new Pile(n >= 13 ? '#4c5478' : '#3a2410');
  const mc = { 1: null, 2: '#a9cf62', 3: '#9cc85a', 4: '#92c252', 5: '#8fc352', 6: '#84b94c', 7: '#6aa24c', 8: '#a0ad50', 9: '#c9b150', 10: '#d0a848', 11: '#9a9050', 12: '#75804a', 13: '#b9c8b4', 14: '#94a68a', 15: '#8a9c84', 16: '#76935c' }[n], much = mossy * ({ 1: 0, 2: .5, 3: .72, 4: 1, 12: .55, 16: .8 }[n] ?? 1), shoots = bare ? 0 : { 3: 1, 4: 2, 5: 3, 6: 4, 7: 4, 8: 4, 9: 3, 10: 2 }[n] || 0, sc = n >= 9 ? '#d3ac4c' : n === 8 ? '#a4b04e' : '#94cc58';
  const sprig = (x, y, l, a) => { p.add(tube([[x, y], [lerp(x, pol(a, l, x, y)[0], .5) + 1, y - l * .5], pol(a, l, x, y)], 1, tone(sc, -.1), { line: .2 }), .12); const m = Math.round(l / 4.6); for (let i = 1; i <= m; i++) for (const s of i === m ? [-1, 1, 0] : [-1, 1]) { const [X, Y] = pol(a, l * i / (m + .2), x, y); p.add(blade(X, Y, deg(a + s * 58), 7.4 - i * .7, 2.3, n === 8 && i === 2 && s < 0 ? '#f0cb52' : tone(sc, s < 0 ? .14 : -.04), { prof: 'egg', veins: 0, mid: .3, line: .18 }), .12, .2, .5); } };
  if (rear || shoots > 1) sprig(-14, -25, rear || 11.6, 96); if (shoots > 3) sprig(-8, -28, 7.4, 78); // побег сзади задаёт общий рост, сам пень всегда одного размера
  p.add(stump(23, 9.4, 24, wc, 'honey'), 0);
  const patch = (pts, s, seed) => { if (!mc || much < s) return; const cx = pts.reduce((a, q) => a + q[0], 0) / pts.length, cy = pts.reduce((a, q) => a + q[1], 0) / pts.length, z = lerp(.62, 1, clamp((much - s) * 2 + .3)); p.add(moss(pts.map(([x, y]) => [cx + (x - cx) * z, cy + (y - cy) * z]), mc, seed), .2); };
  patch([[-24, -24], [-18, -29], [-8, -26], [-10, -19], [-16, -11], [-20, -5], [-25, -10]], .1, 'h1'); patch([[12, -4], [20, -9], [30, -4], [31, 0], [20, 1]], .4, 'h2'); patch([[4, -30], [13, -31], [21, -27], [23, -21], [17, -17], [13, -22], [6, -26]], .7, 'h3'); patch([[-33, 0], [-29, -6], [-21, -5], [-19, 1], [-26, 2]], .6, 'h4');
  if (shoots) sprig(23, -3, 12, 68); if (shoots > 2) sprig(-25, -3, 10, 112);
  if (n === 3) for (const [x, y] of [[-14, -2], [-7, .4], [-19, 1.4]]) { p.add(tube([[x, y + 1], [x, y - 4]], .8, '#8cba5a', { line: .18 }), .1); p.add(at(bud(2.7, { n: 5, c: '#b7a2ea', shade: '#8f76cf', centre: '#ffd95c' }, .1, 20), x, y - 5), .16, .2, .5); p.add(blade(x, y + 1, 150, 4, 1.4, '#8cc45c', { veins: 0, mid: .3, line: .18 }), .1); }
  if (n === 6 || n === 7) for (const [x, y, a] of [[-29, 0, 140], [-27, 1, 40], [29, 0, 40], [27, 1, 140]]) p.add(blade(x, y, a, 5.4, 2.6, tone('#86bd54', a > 90 ? .1 : -.06), { prof: 'wide', veins: 0, mid: .35, line: .18 }), .14, .2, .6);
  const fall = { 9: 2, 10: 9, 11: 5 }[n] || 0, spots = [[4, -26, 20], [-6, -22, -30], [12, -23, 60], [-13, -27, 10], [18, -27, -50], [2, -20, 100], [-19, -22, 150], [10, -29, 170], [-2, -29, 70]];
  spots.slice(0, fall).forEach(([x, y, r], i) => { const c = n === 11 ? tone(['#b58250', '#a4744a'][i % 2], 0) : [WARM.gold, WARM.orange, WARM.red, WARM.honey][i % 4]; p.add(i % 2 ? palm(x, y, 5.4, c, { rot: r, sq: .62, lobes: LOBES.maple, cut: .6, teeth: .06, tn: 12, line: .18, vein: .3 }) : blade(x, y, deg(r), 7.4, 2.9, c, { prof: 'heart', veins: 2, mid: .4, line: .18 }), .2, .3, .7); });
  if (n === 13) { let d = ''; for (let i = 0; i < 90; i++) { const a = g() * 360, r = Math.sqrt(g()), q = pol(a, 1); d += ell(q[0] * 22 * r, -24 + q[1] * 8.6 * r, .55, .45); } p.over(flat(d, '#ffffff', .85) + flat(ell(0, -24, 22, 8.8), '#dfe9f7', .42)); }
  if (n === 14) p.add(drift([[-12, -25, 7, .4], [-2, -27, 9, .42], [9, -25.6, 8, .42], [15, -23, 5, .4], [-4, -22.6, 9, .4], [5, -22, 8, .4], [-27, -4, 3, .5], [27, -4, 3.4, .5]]), .14, .2, .7);
  if (n === 15) p.add(drift([[-15, -26, 9.4, .72], [-5, -30, 12, .78], [8, -30, 12, .78], [17, -26, 8.6, .72], [-9, -23, 9, .66], [3, -23.4, 11, .7], [13, -22.6, 8, .66], [-28, -3.4, 5, .7], [28, -3, 5.4, .7], [-20, 0, 3.4, .7]]), .18, .3, 1.1);
  if (n === 16) p.add(drift([[-10, -26.4, 7, .6], [-2, -28, 8, .66], [6, -27, 6.4, .6], [-5, -24, 6, .55], [15, -24, 3.6, .55], [-28, -2.4, 2.8, .6]]), .16, .3, .9);
  return ink(at(p.obj(), 0, 0, { k }).s, .5, n >= 14 ? '#64789a' : '#4e3a24');
}
SPECIAL.honey_fungus = n => oldStump(n);

// ------------------------------------------------------------ маракуйя: лоза на столбе
const passionLeaf = (x, y, a, l, lit, c) => palm(...pol(a, l * .4, x, y), l * .6, tone(c, lit), { rot: a, sq: .92, lobes: [[0, 1, 34], [62, .84, 32], [128, .4, 40]], cut: .62, teeth: .03, tn: 14, vein: .4, line: .18 });
let flowerP; const passionFlower = () => flowerP ??= (() => { const f = new Pile('#5a4a8a'); for (let i = 0; i < 10; i++) f.add(at(blade(0, 0, 0, 6.4, 1.7, '#ffffff', { prof: 'oval', veins: 0, mid: 0, line: .2, grad: .5 }), 0, 0, { r: i * 36 }), .1, 0, .3); let fr = ''; for (let i = 0; i < 26; i++) fr += M(pol(i * 360 / 26, 1.4), pol(i * 360 / 26, 4)); f.over(pen(fr, '#8a72dc', .62) + pen(fr, '#c9b9ff', .25) + '<circle r="1.5" fill="#fdf6c0" stroke="#7a5ab4" stroke-width=".3"/>'); for (const a of [90, 210, 330]) f.over(pen(M([0, 0], pol(a, 2.2)), '#6a4a9a', .5)); return f.obj(); })();
function post(c, H, arms = 1) { const p = new Pile('#3a2410'); if (arms) p.add(tube([[-29 * arms, -H * .6], [29 * arms, -H * .61]], 4, c, { smoothing: false, line: .3 }), 0); p.add(join(tube([[0, 0], [0, -H]], 6.4, c, { smoothing: false, line: .3 }), at(sphere(0, 0, 3.6, 1.8, tone(c, .3), { gloss: 0, line: .3 }), 0, -H)), .16); let gr = ''; for (const x of [-1.6, .4, 1.9]) gr += `M${x} -3v-14m.4 -3v-12`; p.over(pen(gr, tone(c, -.4), .5, .5)); for (let y = -2; y > -H * .42; y -= 11) p.add(tube([[-4.4, y], [0, y - 4.6], [4.6, y - 7.6]], 2.2, '#86a950', { line: .24 }), .2); return p.obj(); }
KIND.passion = { ever: 1, c: '#66ac54', len: 10.4, n: 1.05, leaf: passionLeaf, trunk: { c: '#b98a58', w: 5 }, cy: -56, body: c => post(c, 88), shape: [[-14, -72, 13], [14, -73, 13], [0, -80, 13.5], [-25, -58, 12.5], [25, -59, 12.5], [-10, -62, 14.5], [11, -62, 14.5], [-24, -43, 11.5], [25, -43, 11.5], [-8, -47, 13], [10, -47, 13], [-28, -31, 8], [28, -31, 8]],
  after: (p, n) => { const L = [[-15, -76], [3, -83], [18, -74], [-28, -60], [-8, -64], [11, -62], [29, -58], [-20, -46], [0, -49], [21, -45], [-29, -33], [9, -35]], list = n === 3 ? L : n === 4 ? [L[1], L[4], L[9]] : []; list.forEach(([x, y], i) => p.add(at(passionFlower(), x, y, { r: i * 23 }), .26, .5, 1.4)); } };

// ------------------------------------------------------------ банан: огромные листья
function banana(n, { k = 1, leaves = 1, tall = 46, curl = 0 } = {}) {
  const [to, q0] = EVER[n], c0 = mix('#74bb4e', to, q0), c = LIFT[n] ? mix(c0, '#e6eef8', LIFT[n]) : c0, p = new Pile(n >= 13 ? '#34504a' : undefined), tc = n >= 13 ? '#aab684' : '#adbf6c', snow = { 14: 1.1, 15: 3, 16: 1.9 }[n], g = rnd('ban');
  const leaf = (a, l, w, lit, bend = 78, i = 0) => {
    const col = n === 10 && i % 5 === 1 ? '#dcc04e' : n === 9 && i === 6 ? '#c6c456' : (n === 2 || n === 4) && i > 6 ? mix(c, '#cfe87a', .5) : c, O = { prof: t => t < .1 ? .1 + t * 4 : .5 + .52 * Math.sin((t - .1) / .9 * Math.PI) ** .7 * (t < .995 ? 1 : 0) - (t > .8 ? (t - .8) * 2.4 : 0), teeth: .1, tn: 7, bend: bend + 14, veins: 9, vein: .4, mid: 1.3, vc: tone(col, .5), n: 18, fold: .72, line: .2 };
    p.add(blade(0, -tall, a, l, w, tone(col, lit), O), .28, .6, 2.2);
    if (snow) { const L = [], side = a <= 90 ? -1 : 1; let x = 0, y = -tall; for (let t = 0; t <= 1; t += 1 / 54) { const an = (a + side * (bend + 14) * t ** 1.2) * Math.PI / 180, hf = Math.abs(Math.cos(an)); x += Math.cos(an) * l / 54; y -= Math.sin(an) * l / 54; const r = snow * (.5 + hf * .8) * Math.sin(Math.PI * clamp((t - .16) / .8)) ** .55 * (.9 + .14 * Math.sin(t * 21 + a)); if (t > .2 && t < .92 && hf > .3 && (n !== 16 || Math.sin(t * 14 + a) > -.1)) L.push([x, y - r * .5 - w * .12, r * 1.25, .8]); } if (L.length) p.add(drift(L), .14, .2, .8); }
  };
  const A = [[98, 46, 8.4, -.12, 52], [70, 48, 8.6, -.16, 62], [124, 48, 8.6, -.06, 64], [44, 49, 8.8, -.12, 74], [150, 49, 8.8, .02, 76]], B = [[108, 40, 8, .1, 66], [62, 40, 8, -.03, 72], [164, 44, 8.4, .1, 60], [18, 44, 8.4, -.06, 60], [88, 34, 7, .14, 84]], cut = (L, off) => L.filter((_, i) => (i + off) / 10 < leaves);
  cut(A, 3).forEach((q, i) => leaf(...q, i));
  const st = new Pile('#4a5028'), h = tall + 4, d = smooth([[-6.4, .6], [-7.4, -4], [-5.8, -14], [-5, -h * .64], [-4.2, -h], [4.2, -h], [5, -h * .64], [6, -14], [7.6, -4], [6.6, .8], [0, 1.6]], true, 7);
  st.add(obj(fill(d, lg(-7, 0, 7, 0, [[0, tone(tc, .1)], [.3, tone(tc, .34)], [.6, tc], [1, tone(tc, -.4)]]), `stroke="${tone(tc, -.55)}" stroke-width=".3"`) + inside(sil(d), pen('M-6 -8Q0 -4 6.4 -11M-5.6 -20Q0 -15 5.8 -24M-5 -32Q0 -27 5.4 -36M-4.6 -43Q0 -39 5 -46', '#9a8c4c', .9, .6) + fill(d, lg(0, -h - 2, 0, -h + 16, [[0, '#2c4418', .5], [1, '#2c4418', 0]]))), sil(d)), 0); p.add(st.obj(), .24);
  if (n === 3 || n === 4) { p.add(tube([[2, -47], [13, -54], [18, -46], [18, -38]], 2.6, '#b4bc64', { line: .24 }), .2); const b = new Pile('#4a1418'); for (const [a, l, w, lit] of [[290, 15, 4.6, -.14], [250, 15, 4.6, .04], [270, 19, 6, .12]]) b.add(blade(0, 0, deg(a), l, w, tone('#b3454c', lit), { prof: 'egg', veins: 3, mid: .5, vc: '#e28a7c', line: .24, bend: 0 }), .2); p.add(at(b.obj(), 18, -39, { k: n === 4 ? .8 : 1 }), .3, .6, 1.8); }
  cut(B, 0).forEach((q, i) => leaf(...q, i + 5));
  return ink(at(p.obj(), 0, 0, { k: k * .98 }).s, .5, n >= 14 ? '#64789a' : n === 9 || n === 10 ? '#6a6428' : '#3c5a30');
}
SPECIAL.banana = n => banana(n);
export { deciduous, evergreen, grow, spruce, oldStump, banana, post, passionLeaf, passionFlower, catkin, EVER, GREEN, WARM, shift, L as leafKind, SHAPE, bark };

// ------------------------------------------------------------ берёза, сосна и кусты вокруг фермы
const FEW = { mid: .3, prof: 'heart', bend: 24 };
KIND.birch = { c: '#a0cc58', len: 5.8, n: 1.2, seed: 'birch', leaf: L(.42, FEW), cy: -88, limb: 2.5, twig: 1, twigs: 6, twigC: '#b09a88', fall: 'lemon', trunk: { c: '#f3f0e8', w: 8.6, h: 96 }, top: 146, bloom: { type: 'catkin', l: 5.6, n: 46, c: '#dfd873', leaf: 1 },
  shape: [[-16, -100, 12], [17, -98, 12], [0, -128, 11], [-24, -78, 12], [25, -76, 12], [0, -139, 9], [-10, -122, 11], [11, -120, 11], [-3, -108, 11.5], [-23, -90, 11], [23, -88, 11], [10, -92, 11], [-9, -84, 11], [-30, -64, 9.5], [30, -62, 9.5], [-15, -64, 10], [16, -64, 10], [-27, -50, 7], [28, -49, 7]],
  body: (c, n) => { const X = y => Math.sin(y / 46) * 1.4, p = new Pile('#5a4a3a'), b = bole(c, { w: 8.6, h: 96, top: 142, X, end: 1.6, roots: .7 }); p.add(b, 0); let bl = ''; const g = rnd('birch'); for (let i = 0; i < 25; i++) { const y = 13 + i * 4.3 + g() * 2, hw = 4.1 * (1 - y / 160), x = (g() - .5) * hw; bl += `M${n2(X(y) + x - hw * .5)} ${n2(-y)}q${n2(hw * .5)} ${n2(.8)} ${n2(hw * (.5 + g() * .5))} 0`; } p.over(inside(b.m, pen(bl, n >= 13 ? '#6a6670' : '#5c5650', 1.2, .8) + pen('M-3.4 0q1.8 -4 1.2 -7.4M2.6 1q-.4 -3.4 .8 -6', '#5c5650', 1.3, .55))); return p.obj(); } };
KIND.bush1 = { c: '#7ab650', len: 7.6, seed: 'b1', cy: -20, leaf: L(.42, { prof: 'oval' }), fall: 'pink', trunk: { c: '#a98a68' }, stems: [[[-2, 0, 2.6], [-7, -10, 2.2], [-15, -24, 1.5]], [[2, 0, 2.6], [8, -10, 2.2], [16, -24, 1.5]], [[-1, 1, 2.8], [-3, -14, 2.2], [-6, -34, 1.5]], [[1, 1, 2.8], [4, -14, 2.2], [7, -34, 1.5]], [[-3, 0, 2], [-10, -5, 1.7], [-18, -12, 1.3]], [[3, 0, 2], [11, -5, 1.7], [18, -12, 1.3]]], limb: 2.2, bloom: { type: 'cloud', r: 2.9, c: '#ffe4ea', shade: '#f0a9bd', centre: '#f6d27a', base: '#f2bccb' },
  shape: [[-13, -36, 10], [12, -37, 10], [0, -40, 10.5], [-20, -22, 10.5], [20, -23, 10.5], [-7, -26, 12.5], [8, -26, 12.5], [-14, -11, 9.5], [14, -11, 9.5], [0, -13, 11]] };
const BERRY = [[-22, -29], [-6, -32], [9, -31], [21, -28], [-30, -16], [-15, -21], [1, -23], [16, -20], [31, -16], [-22, -9], [-6, -12], [9, -11], [24, -8]];
KIND.bush2 = { c: '#66a84c', len: 6.4, seed: 'b2', cy: -14, leaf: L(.4, { prof: 'egg' }), fall: 'berry', trunk: { c: '#9c7f62' }, stems: [[[-3, 0, 2.4], [-12, -8, 2], [-25, -16, 1.4]], [[3, 0, 2.4], [13, -8, 2], [25, -16, 1.4]], [[-1, 1, 2.6], [-6, -10, 2], [-13, -24, 1.4]], [[1, 1, 2.6], [6, -10, 2], [13, -24, 1.4]], [[0, 0, 2.4], [0, -12, 2], [0, -26, 1.4]]], limb: 2, bloom: { type: 'dots', r: 2.3, part: .5, c: '#ffffff', shade: '#d3dcec', centre: '#f5cf5e' },
  shape: [[-18, -26, 9], [17, -27, 9], [0, -29, 10], [-27, -15, 9], [27, -15, 9], [-9, -18, 11], [10, -18, 11], [-19, -8, 8], [19, -8, 8], [0, -9, 9.5]],
  after: (p, n) => { if (n < 8) return; const g = rnd('b2b'), c = n >= 13 ? '#d9574e' : '#e25546'; BERRY.forEach(([x, y], i) => { if (n === 8 && i % 2 || n === 16 && i % 4 === 1) return; for (const [dx, dy] of [[-1.9, 0], [1.8, -.6], [.2, 2.2]]) p.add(sphere(x + dx, y + dy, 1.9, 1.9, vary(c, g, .03, 5), { gloss: .7, line: .16 }), .18, .2, .6); if (n >= 14) p.add(drift(n === 15 ? [[x - .6, y - 2.6, 2.2, .7], [x + 1.4, y - 2.3, 1.7, .7]] : [[x - .4, y - 2.2, 1.2, .6]]), .1, .1, .4); }); } };

/** Пучок хвои: веер иголок в четыре тона. */
function needles(x, y, rx, ry, c, seed, lit = 0, tip = 0) {
  const g = rnd('needle' + seed), p = new Pile('#1c3a2a'), d = smooth([...Array(10)].map((_, i) => { const q = pol(i * 36 + g() * 14, 1); return [x + q[0] * rx * (.78 + g() * .1), y + q[1] * ry * (.72 + g() * .14)]; })), T3 = ['', '', '', ''], new_ = [];
  for (let i = 0; i < rx * ry * .42; i++) { const a = g() * 360, r = Math.sqrt(g()), q = pol(a, 1), X = x + q[0] * rx * r * .84, Y = y + q[1] * ry * r * .8, up = -q[1] * r * .7 - q[0] * r * .35 + (g() - .5) * .5, k = clamp(Math.floor(up * 2 + 2), 0, 3), l = 5 + g() * 1.4; let s = ''; for (const o of [-52, -26, 0, 26, 52]) s += M([X, Y], pol(90 - q[0] * 34 * r + o + (g() - .5) * 10, l, X, Y)); T3[k] += s; if (g() < tip * .5 && q[1] < .25) new_.push([X, Y - 1.5, 90 - q[0] * 30]); }
  const all = T3.join('');
  p.add(obj(pen(all, tone(c, -.55), 1.5) + flat(d, tone(c, -.42 + lit)) + T3.map((t, i) => t ? pen(t, tone(c, [-.34, -.1, .16, .4][i] + lit), 1) : '').join(''), sil(d) + silLine(all, 1.4)), 0);
  for (const [X, Y, a] of new_) p.add(blade(X, Y, a, 4.6, .95, '#cfe88e', { veins: 0, mid: .25, line: .14, bend: 6 }), .1, .1, .4);
  return p.obj();
}
const PINE = [[-8, -128, 16, 10], [16, -112, 15, 9], 0, [0, -152, 13, 11], [-14, -138, 14, 9.5], [14, -134, 14, 9.5], [0, -128, 17, 10], [-23, -116, 16, 9.5], [23, -112, 17, 9.5], [-1, -108, 17, 9.5], [-29, -96, 15, 9], [27, -92, 17, 9.5], [-10, -88, 15, 9], [-32, -72, 13, 8], [31, -74, 14, 8.5], [-16, -66, 11, 7]];
function pine(n) {
  const [to, k0] = EVER[n], c0 = mix('#66a862', to, k0 * (n === 10 ? 1.1 : .9)), c = LIFT[n] ? mix(c0, '#e6eef8', LIFT[n]) : c0, wet = n === 1 || n === 16, bk = n >= 13 ? mix('#c48a5a', '#c9d2e4', .16) : wet ? '#a4704a' : '#c98f5e', p = new Pile('#1c3a2a'), snow = { 14: 1, 15: 3, 16: 2 }[n], tip = { 2: .5, 3: 1, 4: .7, 5: .25 }[n] || 0;
  const X = y => Math.sin(y / 48) * 1.2, tr = bole(bk, { w: 11, h: 100, top: 146, X, end: 3, roots: .8 });
  PINE.forEach((q, i) => {
    if (!q) { p.add(tr, .2); p.over(inside(tr.m, fill('M-10 2h20v-70h-20z', lg(0, 0, 0, -66, [[0, '#7a5642', .5], [1, '#7a5642', 0]])))); p.add(wood([[[1, -58], [-14, -66], [-28, -66]], [[1, -64], [14, -74], [28, -74]], [[0, -84], [-12, -92], [-24, -94]], [[0, -90], [12, -98], [24, -98]], [[0, -110], [-8, -117], [-16, -118]]].map(L => flow(L.map((v, i) => [...v, 3.4 - i]))), bk), .16); return; }
    const [x, y, rx, ry] = q; p.add(needles(x, y, rx, ry, n === 10 && i % 5 === 1 ? mix(c, WARM.gold, .22) : c, i, (-(y + 104) / 60) * .1 - x / 36 * .06, tip), .34, .6, 3);
    if (snow) snowClump(x, y - ry * .1, rx * .92, snow, 'pine' + i, ry / rx * 1.05).slice(0, snow === 3 ? 2 : 1).forEach(s => p.add(s, .14, .3, .9));
  });
  return ink(p.obj().s, .5, n >= 14 ? '#5f7898' : '#2f5238');
}
SPECIAL.pine = pine;
/** Берёза, сосна и кусты вокруг фермы: env_birch_y1 и так далее. */
export const yearEnv = (id, n) => yearTree(id, n);

// ------------------------------------------------------------ молодые деревца: саженец, подросло, молодое, почти взрослое
const GROW = { 2: [[-6, -34, 7.6], [6.6, -35, 7.6], [0, -41, 8.2], [0, -31, 8.2]], 3: [[-10, -46, 9.8], [10, -47, 9.8], [0, -54, 10.4], [-16, -36, 9], [16, -36, 9], [0, -41, 11]] };
const young = (id, a) => { // описание деревца для общей сборки
  const K = KIND[id], k = [0, 0, .52, .7, .875][a], seed = id + a, base = { ...K, seed, thin: a === 4 ? .1 : .06, after: undefined };
  if (K.stems) return { ...base, stems: K.stems.slice(0, a === 2 ? 4 : 9).map(q => q.map(([x, y, w]) => [x * k, y * k, w * (.55 + k * .45)])), shape: SHAPE[K.shape].filter((_, i) => a > 2 || i % 2 === 0 || i > 6).map(([x, y, r]) => [x * k, y * k, r * (k + .06)]), cy: (K.cy ?? -54) * k, limb: (K.limb || 3) * k, len: (K.len || 8.5) * (.62 + .38 * k), trunk: { ...K.trunk, w: undefined } };
  const t = K.trunk, S = a === 4 ? (Array.isArray(K.shape) ? K.shape : SHAPE[K.shape || 'round']).map(([x, y, r]) => [x * k, y * k, r * k]) : GROW[a].map(([x, y, r]) => K.shape === 'tall' ? [x * .82, y * 1.02, r] : K.shape === 'wide' || K.shape === 'oak' ? [x * 1.08, y * .98, r] : [x, y, r]);
  return { ...base, shape: S, trunk: { ...t, w: { 2: 3.6, 3: 6, 4: (t.w || 10) * .86 }[a], h: { 2: 23, 3: 29, 4: (t.h || 40) * k }[a], twist: (t.twist || 0) * k, lean: (t.lean || 0) * k }, roots: a === 2 ? .7 : 1, cy: { 2: -35, 3: -45, 4: -48 }[a], limb: { 2: 1.6, 3: 2.4, 4: 3.2 }[a], twigs: a === 2 ? 5 : 6, len: (K.len || 8.5) * (a === 2 ? .8 : a === 3 ? .9 : .96), body: undefined };
};
function sapling(id) {
  const K = KIND[id], p = new Pile(), c = shift(K.c, GREEN[5]), g = rnd('sap' + id), l = Math.min(9, (K.len || 8.5) * .96);
  if (!K.stems) { p.add(tube([[6, 1], [6, -21]], 2.4, '#c9a06c', { smoothing: false, line: .22 }), 0); p.add(obj(flat(ell(6, -21, 1.2, .6), '#ecd2a4'), ''), 0); }
  const stems = K.stems ? [[[-1.4, 0, 1.6], [-5, -10, 1.3], [-9, -24, .8]], [[1.4, 0, 1.6], [5, -11, 1.3], [9, -25, .8]], [[0, .4, 1.8], [.6, -13, 1.4], [0, -29, .8]]] : [[[0, .6, 2.2], [-.8, -12, 1.8], [.6, -28, 1]]];
  p.add(wood(stems.map(q => flow(q, 9)), K.trunk.c), .14);
  if (!K.stems) p.add(tube([[-1.6, -13.6], [2.6, -14.6], [7, -13.8]], 1.3, '#f0e2b4', { line: .2 }), .2);
  const all = []; for (const q of stems) { const F = flow(q, 12); for (let i = K.stems ? 5 : 4; i <= 12; i += K.stems ? 2.5 : 1.35) { const [x, y] = F[Math.round(i)], s = all.length % 2 ? 1 : -1; all.push([x, y, s > 0 ? 24 + g() * 16 : 156 - g() * 16, l * (.78 + g() * .2), s < 0 ? .1 : -.04]); } const [x, y] = F.at(-1); all.push([x, y, 96, l * .9, .16], [x, y, 48, l * .8, 0], [x, y, 138, l * .8, .12]); }
  for (const [x, y, a, n, lit] of all.sort((a, b) => a[1] - b[1])) p.add(K.leaf(x, y, deg(a), n, lit, c), .16, .3, .8);
  return ink(p.obj().s, .45, '#46602c');
}
export function youngTree(id, a) {
  if (id === 'spruce') { const T = [[-15, 37, 17], [-27, 33, 16], [-39, 28, 15], [-51, 23, 14], [-62, 18, 13], [-72, 13, 11], [-81, 8, 9]], f = [0, .37, .53, .7, .875][a], pick = [0, [0, 2, 4, 6], [0, 2, 3, 4, 6], [0, 1, 3, 4, 5, 6], [0, 1, 2, 3, 4, 5, 6]][a], L = pick.map((i, j) => { const y = lerp(-15, -81, j / (pick.length - 1)), [, w, d] = T[i]; return [y * f - (1 - f) * 2, w * f * (1 + (1 - f) * .2), d * (f * .7 + .3)]; }); return spruce(5, { tiers: L, top: L.at(-1)[0] - 1, w0: 8 * f + .6, seed: 'spruce' + a, keep: 1 }); }
  if (id === 'honey_fungus') return a === 1 ? oldStump(5, { mossy: .001, bare: true }) : a === 2 ? oldStump(2, { rear: 5.4 }) : a === 3 ? oldStump(4, { rear: 9.4 }) : oldStump(5, { rear: 11.6 });
  if (id === 'passion') {
    const H = [0, 33, 48, 64, 80][a], p = new Pile(), c = shift(KIND.passion.c, EVER[5]), put = (L, l) => L.forEach(([x, y, r, t]) => p.add(passionLeaf(x, y, r, l, t, c), .18, .4, 1));
    if (a > 2) { const k = H / 88, S = KIND.passion.shape.filter((_, i) => a === 4 || ![0, 1, 11, 12, 7, 8].includes(i)).map(([x, y, r]) => [x * k * (a === 3 ? .8 : 1), y * k, r * (a === 3 ? .74 : .88)]); return evergreen('passion' + a, 5, { ...KIND.passion, shape: S, seed: 'pas' + a, thin: .06, after: undefined, body: q => post(q, H, a === 3 ? .55 : .85), len: 9.6 }); }
    const q = new Pile('#3a2410'), pc = KIND.passion.trunk.c; q.add(join(tube([[0, 0], [0, -H]], 5.4, pc, { smoothing: false, line: .26 }), at(sphere(0, 0, 3.1, 1.6, tone(pc, .3), { gloss: 0, line: .26 }), 0, -H)), 0); p.add(q.obj(), 0);
    const vine = a === 1 ? [[-5, .4], [-6.6, -5], [-1, -9], [4, -13]] : [[-5, .4], [-6, -5], [0, -9], [5, -13], [0, -18], [-5, -22], [1, -27]]; p.add(tube(vine, 1.5, '#86a950', { line: .22 }), .2);
    put(a === 1 ? [[-6, -3, 160, .1], [-5, -7, 60, .1], [1, -10, 20, -.02], [4, -13, 100, .14], [-4, 0, 200, 0]] : [[-6, -3, 160, .1], [4, -11, 10, -.04], [5, -14, 60, .06], [-4, -21, 170, .1], [-5, -23, 120, .14], [1, -27, 80, .16], [3, -26, 20, 0], [-2, -9, 200, .02], [1, -18, 330, -.06]], a === 1 ? 8.4 : 9.4);
    return ink(p.obj().s, .5, '#3c5a30');
  }
  if (id === 'banana') {
    if (a > 1) return banana(5, { k: [0, 0, .56, .72, .9][a], leaves: [0, 0, .4, .7, .9][a], tall: 46 });
    const p = new Pile(), c = mix('#74bb4e', '#aeda5c', .3), t = '#adbf6c'; p.add(horn([[0, 1], [0, -8], [.6, -18]], 7, 3.6, t, { line: .24 }), 0);
    for (const [x, y, A, l, w, q] of [[.4, -13, 101, 21, 2.3, .06], [1, -12, 76, 17, 2, -.06]]) { p.add(blade(x, y, A, l, w, tone(c, q), { prof: 'lance', veins: 0, mid: .7, line: .2, bend: 6 }), .2, .4, 1); const [X, Y] = pol(A, l * .5, x, y); p.over(pen(`M${n2(X - 1.4)} ${n2(Y + 3)}q2 -2 2.4 -6`, tone(c, -.3), .4, .6)); }
    p.add(blade(-.6, -7, 150, 9, 2.4, tone(c, .1), { prof: 'lance', veins: 3, mid: .5, line: .2, bend: 40 }), .2, .3, .9); p.add(blade(.8, -6, 28, 8.4, 2.3, tone(c, -.08), { prof: 'lance', veins: 3, mid: .5, line: .2, bend: 40 }), .2, .3, .9);
    return ink(p.obj().s, .45, '#46602c');
  }
  if (a === 1) return sapling(id);
  const K = young(id, a); return K.ever ? evergreen(id + '_a' + a, 5, K) : deciduous(id + '_a' + a, 5, K);
}

// ------------------------------------------------------------ плоды: цветок, завязь, незрелый, зрелый. Висят на коротком черешке
const RAW = '#a6cf68';
const HALF = { '#c4283c': '#e2855c', '#dd5145': '#e0a05a', '#d3dc56': '#bcd35c', '#e2463a': '#dfa552', '#6e60bd': '#a3ad86', '#6a4688': '#9aa26c' }; // незрелый: ещё зеленоватый, но уже с румянцем
const ripeness = (c, i) => i === 4 ? c : i === 3 ? HALF[c] || mix(c, RAW, .5) : RAW;
const FRUIT = { // (i, k) => плод примерно в 12-15 единиц высотой, верх у черешка; y - где у него верх
  cherry: (i, k) => at(T0.cherries(3.4 * k, { c: ripeness('#c4283c', i) }), 0, 10 * k), pomegranate: (i, k) => at(T0.pomegranate(5.6 * k, { c: ripeness('#dd5145', i) }), 0, 6.6 * k), pear: (i, k) => at(T0.pear(13 * k, { c: ripeness('#d3dc56', i) }), 0, 7.6 * k), apple: (i, k) => at(T0.apple(5.8 * k, { c: ripeness('#e2463a', i) }), 0, 7 * k), plum: (i, k) => at(T0.plum(5.2 * k, { c: ripeness('#6e60bd', i) }), 0, 7 * k),
  buckthorn: (i, k) => at(T0.seaberries(14 * k, { r: 2 * k, n: 13, seed: 3, c: ripeness('#ffa638', i) }), 0, 8 * k), lemon: (i, k) => at(T0.lemon(4.8 * k, { c: ripeness('#ffe04a', i) }), 0, 7 * k, { r: 78 }), lime: (i, k) => at(T0.lime(4.6 * k, { c: i === 2 ? '#6f9f4c' : i === 3 ? '#93c44e' : '#b8e052' }), 0, 6.6 * k, { r: 82 }), apricot: (i, k) => at(T0.apricot(5.6 * k, { c: ripeness('#ffb550', i), stem: i > 2 }), 0, 6.8 * k),
  grapefruit: (i, k) => at(T0.round(6.2 * k, ripeness('#ffae66', i), { green: false, blush: i > 2 ? '#f27a6e' : undefined, stem: .4 }), 0, 7.6 * k), orange: (i, k) => at(T0.round(5.6 * k, ripeness('#ffa23a', i), { green: false, stem: .4 }), 0, 7 * k), passion: (i, k) => at(T0.passion(5.2 * k, { c: ripeness('#6a4688', i) }), 0, 6.8 * k), avocado: (i, k) => at(T0.avocado(15 * k, { c: i === 2 ? '#9cc85c' : i === 3 ? '#6f9a4a' : '#4f7c3c' }), 0, 9 * k),
  gooseberry: (i, k) => { const p = new Pile('#3a4a18'), c = i === 4 ? '#cfe474' : i === 3 ? '#b4d668' : RAW; for (const [x, y] of i === 2 ? [[-2.6, 6], [2.8, 6.8]] : [[-3.6, 6], [3.8, 6.4], [0, 9.6]]) { p.add(tube([[0, 0], [x * k * .7, y * k * .5], [x * k, y * k - 2.6 * k]], .7, '#93b05a', { line: .2 }), .1); p.add(at(T0.gooseberry(3.2 * k, { c }), x * k, y * k), .22, .3, .9); } return p.obj(); },
  spruce: (i, k) => i === 2 ? at(T0.cone(9 * k, { c: '#9cc26a' }), 0, 1.4) : at(T0.cone(13.6 * k, { c: i === 3 ? '#a99a5a' : '#b98450' }), 0, 1.4), hazel: (i, k) => { if (i > 2) return at(T0.nuts(4 * k), 0, 6 * k); const p = new Pile('#3a4a18'); for (const [x, r] of [[-2.8, 18], [2.8, -18]]) p.add(at(T0.hazelnut(3.4 * k, { c: '#b9d27a' }), x * k, 5.6 * k, { r }), .2, .3, .8); return p.obj(); },
  oak: (i, k) => { if (i === 2) return at(T0.acorn(9 * k, { c: '#b4d06a', cupC: '#8fae5a' }), 0, 5.6 * k); const p = new Pile('#3a2410'), c = i === 3 ? '#b9b45c' : '#d09a50', q = i === 3 ? '#8f8a52' : '#977048'; p.add(at(T0.acorn(11 * k, { c, cupC: q }), -3.4 * k, 7.4 * k, { r: 14 }), 0); p.add(at(T0.acorn(11 * k, { c, cupC: q }), 3.4 * k, 8 * k, { r: -12 }), .26, .3, 1); return p.obj(); },
  olive: (i, k) => { const p = new Pile('#24281a'), c = i === 2 ? '#b4cc7c' : i === 3 ? '#8f9c5c' : '#54496e'; for (const [x, y, r] of i === 2 ? [[-2.6, 6, 10], [2.8, 6.6, -10]] : [[-3.6, 6, 14], [3.6, 6.4, -14], [0, 9, 0]]) { p.add(tube([[0, 0], [x * k * .8, y * k * .5]], .7, '#93a060', { line: .2 }), .1); p.add(at(T0.olive(3.3 * k, { c }), x * k, y * k, { r }), .22, .3, .8); } return p.obj(); },
  honey_fungus: (i, k) => { const p = new Pile('#3a2410'), L = i === 1 ? [[-5, 0, 6, -.3], [0, .4, 7, 0], [5, 0, 5.6, .3]] : i === 2 ? [[-4, -1, 9, -.5], [3.6, -1, 10, .4], [-.4, .4, 8, 0]] : [[-7, -2, 11, -.7], [0, -3, 13.4, 0], [7, -2, 11.4, .7], [-3.6, 0, 10, -.3], [4, .2, 9.6, .4]]; for (const [x, y, h, lean] of L) p.add(at(T0.mushroom(h * k, { lean, w: h * k * (i < 3 ? .34 : .46), c: i === 3 ? '#e0bd76' : i < 3 ? '#d9a662' : '#eeb866' }), x * k, y * k), .28, .4, 1.1); return p.obj(); },
  banana: (i, k) => { if (i > 2) { const p = T0.bananas(17 * k); if (i === 4) return at(p, 0, 2); } const p = new Pile('#4a4a14'), c = i === 2 ? '#9ccb58' : '#cfd45a', l = (i === 2 ? 11 : 17) * k; p.add(tube([[0, l * .1], [0, -l * .16]], l * .16, '#a8b05a', { line: .24 }), 0); for (const [s, r] of i === 2 ? [[-1, 14], [1, -14], [1, 8]] : [[-1, 26], [1, -26], [-1, 6], [1, -6], [1, 16]]) p.add(at(T0.banana(l, { bend: s, c }), s * l * .02, 0, { r }), .26, 0, l * .03); return at(p.obj(), 0, 2); },
};
const cluster = (B, L, r) => { const p = new Pile('#8a6a7a'); for (const [x, y, a] of L) p.add(at(bud(r, B, -x * .05 - (y - 6) * .06 + .1, a), x, y), .16, .2, .7); return p.obj(); };
function blossom(id) {
  const K = KIND[id], B = K?.bloom || {};
  if (B.type === 'cloud') return cluster(B, [[-3.4, 5, 10], [3.4, 4.8, 40], [0, 3.4, 0], [-4, 9.4, 60], [4, 9.2, 20], [0, 8, 34], [0, 12.4, 10]], 3.4);
  if (id === 'passion') return at(passionFlower(), 0, 8, { k: 1.05 });
  if (id === 'hazel') { const p = new Pile(), g = rnd('hz'); p.add(at(catkin(14, B.c, g), -2.6, 1, { r: 6 }), 0); p.add(at(catkin(12, B.c, g), 2.6, 1.4, { r: -6 }), .2); return p.obj(); }
  if (id === 'oak') return at(catkin(12.6, B.c, rnd('ok')), 0, 1);
  if (id === 'spruce') { const p = new Pile(); for (const [a, l] of [[232, 9], [308, 9], [250, 11.5], [290, 11.5], [270, 13]]) p.add(blade(0, 1, a, l, 2, tone(K_TIP, a > 270 ? -.04 : .1), { teeth: .4, tn: 6, veins: 0, mid: .5, line: .18 }), .16, .2, .6); return p.obj(); }
  if (id === 'banana') { const b = new Pile('#4a1418'); for (const [a, l, w, lit] of [[290, 14, 4.4, -.14], [250, 14, 4.4, .04], [270, 17, 5.6, .12]]) b.add(blade(0, 0, a, l, w, tone('#b3454c', lit), { prof: 'egg', veins: 3, mid: .5, vc: '#e28a7c', line: .24, bend: 0 }), .2); return at(b.obj(), 0, 1); }
  const one = { pomegranate: [[0, 6, 0]], lemon: [[0, 6, 0]], lime: [[0, 5, 0]], grapefruit: [[0, 6.4, 0]], orange: [[0, 6, 0]] }[id]; if (one) return cluster(B, one, { pomegranate: 6, lime: 4.4 }[id] || 5.6);
  if (id === 'gooseberry') return cluster(B, [[-2.8, 5, 0], [2.9, 6.4, 30]], 3);
  const L = [[-1.4, 1.6, 0], [1.6, 2.6, 30], [-2.4, 5, 10], [2.4, 6, 50], [-1.8, 8.6, 20], [2, 9.6, 0], [-.2, 12, 40], [0, 4.4, 15], [.2, 7.6, 25]]; const p = new Pile(); p.add(tube([[0, 0], [.6, 6], [0, 12]], .9, '#93a060', { line: .2 }), 0); p.add(cluster(B, L, 2.3), .12); return p.obj();
}
/** Плод дерева id: i = 1 цветок, 2 завязь, 3 незрелый, 4 зрелый. */
export function fruitSvg(id, i) {
  if (id === 'honey_fungus') return ink(FRUIT.honey_fungus(i, 1).s, .4, '#6a4424');
  const p = new Pile(), K = KIND[id], k = { 1: 1, 2: .62, 3: .88, 4: 1 }[i], green = K ? shift(K.c, GREEN[5]) : '#7cc05a';
  p.add(tube([[.3, -2.6], [0, 0], [0, 3]], 1, '#9a7a50', { line: .22 }), 0);
  p.add(i === 1 ? blossom(id) : FRUIT[id](i, k), 0);
  const leaf = id === 'banana' || id === 'spruce' ? (x, y, a, l, t) => blade(x, y, a, l, l * (id === 'spruce' ? .2 : .3), tone(id === 'spruce' ? '#5a9c6c' : green, t), { prof: 'egg', teeth: id === 'spruce' ? .4 : 0, tn: 6, veins: 0, mid: .35, line: .18 }) : (x, y, a, l, t) => K.leaf(x, y, a, l, t, green), q = ({ buckthorn: 1.3, olive: 1.2, gooseberry: .9, passion: 1 }[id] || 1) * (i === 2 ? .8 : 1);
  p.add(leaf(-.2, -.2, 158, 6.6 * q, .1), .2, .2, .6); p.add(leaf(.3, -.3, 26, 6 * q, -.02), .2, .2, .6);
  return ink(p.obj().s, .4, i === 4 || i === 1 ? '#6a4a30' : '#4e6630');
}
