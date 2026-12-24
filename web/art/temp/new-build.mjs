// Здания для нового списка (листы 101-105): домик трёх уровней, мельница, кухня, соковыжималка; днём, с огнями в окнах и за работой.
import { INK, SOFT } from './things-kit.mjs';
import { MOOD } from './things-iso.mjs';
import * as B from './things-build.mjs';

/** Мягкая подача: тонкие цветные контуры вместо тёмных. */
export const soft = f => { const was = { ...SOFT }, cap = INK.cap; Object.assign(SOFT, { k: .55, sh: .8 }); INK.cap = .46; try { return f(); } finally { Object.assign(SOFT, was); INK.cap = cap; } };
const DRAW = { mill_f: B.millFront, mill_b: B.millBack, kitchen_f: B.kitchenFront, kitchen_b: B.kitchenBack, juicer_f: B.juicerFront, juicer_b: B.juicerBack, mill_wings: B.millWings };
/** Здание по имени ячейки: house_2, house_2!lit, mill_f, mill_f!work ... */
export function building(name) {
  const [id, mood] = name.split('!'), h = id.match(/^house_(\d)$/);
  MOOD.lamp = mood === 'lit' ? 1 : 0;
  try { const r = soft(() => h ? B.house(+h[1]) : DRAW[id](mood === 'work' ? 1 : 0)); return typeof r === 'string' ? r : r.svg; } finally { MOOD.lamp = 0; }
}
/** Краски спокойнее и светлее, как на открытке: k - сколько насыщенности оставить, up - на сколько поднять тени. */
export const pastel = (k = .88, up = .07) => px => { for (let i = 0; i < px.length; i += 4) { if (!px[i + 3]) continue; const l = .3 * px[i] + .59 * px[i + 1] + .11 * px[i + 2]; for (let j = 0; j < 3; j++) { const v = l + (px[i + j] - l) * k; px[i + j] = Math.max(0, Math.min(255, Math.round(v + ([255, 246, 236][j] - v) * up))); } } };
