// Картинки одежды, причёсок и лиц: что уже нарисовано, загрузка по одной и покраска.
import { paintOf, type Doll, type Wear } from '../shared/wear.ts';

/** Картинки вещей: список приходит с сервера, сами картинки грузятся по одной, когда понадобились. */
export class Closet {
  private subs = new Set<() => void>();
  /** Нарисована ли вещь. */
  has(_w: Wear): boolean { return false; }
  /** Вещь по центру холста нужным цветом. Ненарисованная - размытым пятном её цвета. */
  draw(canvas: HTMLCanvasElement, w: Wear, d: Doll, color?: string) {
    const g = canvas.getContext('2d')!, W = canvas.width, H = canvas.height, r = Math.min(W, H) * .36, c = '#' + (color || paintOf(d, w) || 'c9b79c'), q = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, r);
    q.addColorStop(0, c); q.addColorStop(.45, c + 'b0'); q.addColorStop(1, c + '00'); g.clearRect(0, 0, W, H); g.fillStyle = q; g.fillRect(0, 0, W, H);
  }
  /** Позвать, когда появились новые картинки. Возвращает отписку. */
  onChange(f: () => void) { this.subs.add(f); return () => { this.subs.delete(f); }; }
}
