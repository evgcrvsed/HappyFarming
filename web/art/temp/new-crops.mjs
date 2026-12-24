// Временные картинки: 37 растений, у каждого 16 шагов роста, и 37 засохших.
// Сами растения живут в things-crops.mjs, здесь мягкая подача: тонкие цветные края и солнечный свет сверху слева.
import { ink, inside, fill, lg, lerp, SOFT, obj } from './things-kit.mjs';
import { step16, growth, familyOf, dye, withered, CROP_IDS } from './things-crops.mjs';

export { CROP_IDS, growth, familyOf };
const soft = f => { const was = { ...SOFT }; Object.assign(SOFT, { k: .42, sh: .78 }); try { return f(); } finally { Object.assign(SOFT, was); } };
/** Общий свет: верх теплее и светлее, у земли лёгкая прохладная тень. */
const sunny = (o, H, a = 1) => inside(o.m, o.s + fill(`M-120 ${-H - 20}h240v${H + 40}h-240z`, lg(-H * .3, -H, H * .2, 3, [[0, '#fff6c4', .26 * a], [.42, '#fff6c4', .04], [.62, '#24402c', 0], [1, '#24402c', .22 * a]])));
const EDGE = '#46602c';
/** Шаг роста n (1..16). */
export const cropStep = (id, n) => soft(() => ink(sunny(step16(id, n), growth(id, n).k * 50, n < 5 ? .6 : 1), .5, EDGE));
/** Засохшее растение: то же самое, но листья поникли, свернулись и побурели. */
export const cropDry = id => soft(() => ink(sunny(dye(step16(id, 16, { wilt: 1, bare: true }), '#6aa542', '#b28a54', .93), 44, .8), .5, '#7a5530'));
export const dryLow = () => soft(() => ink(sunny(withered.withered_low(), 26, .8), .5, '#7a5530'));
