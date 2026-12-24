// Свой человек игрока: кукла из костей и зеркало. (Пока только договорённость о том, что отсюда можно звать.)
import { portrait, type Art } from './assets.ts';
import type { Closet } from './closet.ts';
import type { Look } from '../shared/game.ts';
import type { Pose } from '../shared/live.ts';
import type { Doll } from '../shared/wear.ts';

/** Живой человек в зеркале. Сам останавливается, когда холст убрали со страницы. */
export class Mirror {
  /** Показать со спины. */
  back = false;
  constructor(_closet: Closet, _canvas: HTMLCanvasElement, _d: Doll) { }
  /** Переодеть. */
  set(_d: Doll) { }
  /** Показать движение: помахать, вскопать, полить. Потом снова стоит. */
  act(_pose: Pose) { }
}
/** Лицо для карточек: у своего человека голова куклы, у остальных прежний фермер. */
export async function face(_closet: Closet, art: Art, canvas: HTMLCanvasElement, look: Look): Promise<void> {
  await portrait(art, canvas, look.girl ? 'girl_stand_f1' : 'farmer_stand_f1', look, r => [r.s[0] / 2 - 19, -1, 38, 38]);
}
