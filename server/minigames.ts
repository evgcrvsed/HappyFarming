// Временное: /minigames, вход в игру не нужен. При каждом заходе рисуются две мини-игры по две картинки:
//   1a.png 170×50  - три овоща;                                           1b.png 672×480 - эти же овощи в случайных местах;
//   2a.png 682×620 - овощ и два случайных предмета на прозрачном фоне;    2b.png 672×390 - этот же овощ в случайном месте, тёмный и полупрозрачный.
// Чтобы убрать: удалить этот файл и minigames.png рядом с ним, а в index.ts две строки со словом minigames.
import { readFileSync } from 'node:fs';
import type { ServerResponse } from 'node:http';
import { promisify } from 'node:util';
import { crc32, deflate, inflateSync } from 'node:zlib';
import { seeded } from '../shared/farm.ts';

/** Где на 1a.png стоят овощи: x, y, ширина, высота. */
const SPOTS = [[13, 5, 44, 42], [63, 5, 44, 42], [113, 5, 44, 42]];
const squeeze = promisify(deflate);
type Rnd = () => number;
/** Картинка в памяти: на точку четыре числа, красный, зелёный, синий и непрозрачность. */
interface Pic { w: number; h: number; px: Buffer }
const blank = (w: number, h: number): Pic => ({ w, h, px: Buffer.alloc(w * h * 4) });

// ------------------------------------------------------------ PNG: читаем свой лист рисунков (8 бит, RGBA) и пишем готовые картинки
function read(file: Buffer): Pic {
  const to = blank(file.readUInt32BE(16), file.readUInt32BE(20)), { h, px } = to, row = to.w * 4, parts: Buffer[] = [];
  for (let i = 8; i < file.length;) { const n = file.readUInt32BE(i); if (file.toString('latin1', i + 4, i + 8) === 'IDAT') parts.push(file.subarray(i + 8, i + 8 + n)); i += n + 12; }
  const raw = inflateSync(Buffer.concat(parts));
  for (let y = 0; y < h; y++) {
    const kind = raw[y * (row + 1)];
    for (let x = 0; x < row; x++) {
      const i = y * row + x, a = x > 3 ? px[i - 4] : 0, b = y ? px[i - row] : 0, c = x > 3 && y ? px[i - row - 4] : 0, p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      px[i] = raw[y * (row + 1) + 1 + x] + (kind === 1 ? a : kind === 2 ? b : kind === 3 ? a + b >> 1 : kind === 4 ? pa <= pb && pa <= pc ? a : pb <= pc ? b : c : 0);
    }
  }
  return to;
}
function chunk(name: string, data: Buffer) {
  const b = Buffer.alloc(data.length + 12);
  b.writeUInt32BE(data.length); b.write(name, 4, 'latin1'); data.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, -4)), data.length + 8);
  return b;
}
/** n: 3 - обычная картинка, 4 - с прозрачностью. */
async function write({ w, h, px }: Pic, n: 3 | 4) {
  const row = w * n + 1, raw = Buffer.alloc(row * h), head = Buffer.alloc(13);
  for (let y = 0; y < h; y++) { raw[y * row] = 2; for (let x = 0; x < w; x++) for (let c = 0; c < n; c++) { const i = (y * w + x) * 4 + c; raw[y * row + 1 + x * n + c] = px[i] - (y ? px[i - w * 4] : 0); } }
  head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = n === 4 ? 6 : 2;
  return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', head), chunk('IDAT', await squeeze(raw)), chunk('IEND', Buffer.alloc(0))]);
}

// ------------------------------------------------------------ лист рисунков: трава, правее овощи с тенью, ниже они же мелко, ещё ниже овощи без тени и предметы
let sheet: Pic | null = null;
const GRASS = 512, KINDS = 16, BIG = 112, BARE = 120;
const big = (k: number) => [GRASS + k % 4 * BIG, Math.floor(k / 4) * BIG, BIG, BIG], small = (k: number) => [k * 44, GRASS, 44, 42], bare = (k: number) => [k % 8 * BARE, 554 + Math.floor(k / 8) * BARE, BARE, BARE];
/** Кладёт кусок листа на картинку в точку x, y. light - насколько светлый, solid - насколько непрозрачный. */
function put(to: Pic, [ax, ay, w, h]: number[], x: number, y: number, light = 1, solid = 1) {
  const from = sheet!;
  for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) {
    const i = ((ay + v) * from.w + ax + u) * 4, j = ((y + v) * to.w + x + u) * 4, a = from.px[i + 3] / 255 * solid, b = to.px[j + 3] / 255 * (1 - a);
    if (!a) continue;
    for (let c = 0; c < 3; c++) to.px[j + c] = Math.round((from.px[i + c] * light * a + to.px[j + c] * b) / (a + b));
    to.px[j + 3] = Math.round((a + b) * 255);
  }
}
/** Поле травы: рисунок повторяется без шва и каждый раз сдвинут. */
function lawn(w: number, h: number, r: Rnd) {
  const to = blank(w, h), dx = Math.floor(r() * GRASS), dy = Math.floor(r() * GRASS);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) to.px.writeUInt32LE(sheet!.px.readUInt32LE(((y + dy) % GRASS * sheet!.w + (x + dx) % GRASS) * 4), (y * w + x) * 4);
  return to;
}
const pick = (r: Rnd, n: number) => { const all = Array.from({ length: KINDS }, (_, i) => i); return Array.from({ length: n }, () => all.splice(Math.floor(r() * all.length), 1)[0]); };
/** Случайные места для n клеток на картинке: друг друга не закрывают и за край не выходят. */
function scatter(r: Rnd, n: number, w: number, h: number, size: number) {
  const at: [number, number][] = [];
  while (at.length < n) { const x = Math.floor(r() * (w - size + 1)), y = Math.floor(r() * (h - size + 1)); if (at.every(p => Math.abs(p[0] - x) >= size || Math.abs(p[1] - y) >= size)) at.push([x, y]); }
  return at;
}

/** Одно и то же слово всегда даёт одни и те же овощи и места: так обе картинки игры получаются из одной пары. */
export function deal(word: string) {
  const r = seeded('minigames ' + word), three = pick(r, 3), spots = scatter(r, 3, 672, 480, BIG), veg = pick(r, 1)[0], things = pick(r, 2), set = scatter(r, 3, 682, 620, BARE), [shade] = scatter(r, 1, 672, 390, BARE);
  return { r, three, spots, veg, things, set, shade };
}
const DRAW: Record<string, (word: string) => Promise<Buffer>> = {
  '1a.png': word => { const to = blank(170, 50); to.px.fill(Buffer.from([255, 250, 240, 255])); deal(word).three.forEach((k, i) => put(to, small(k), SPOTS[i][0], SPOTS[i][1])); return write(to, 3); },
  '1b.png': word => { const d = deal(word), to = lawn(672, 480, d.r); d.three.forEach((k, i) => put(to, big(k), ...d.spots[i])); return write(to, 3); },
  '2a.png': word => { const d = deal(word), to = blank(682, 620); [d.veg, ...d.things.map(k => k + KINDS)].forEach((k, i) => put(to, bare(k), ...d.set[i])); return write(to, 4); },
  '2b.png': word => { const d = deal(word), to = lawn(672, 390, d.r); put(to, bare(d.veg), ...d.shade, .4, .6); return write(to, 3); },
};
const page = (n: number) => `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><title>Мини-игры</title><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:16px;background:#fffaf0;color:#5b4632;font:700 18px/1.4 system-ui,sans-serif;text-align:center}h2{margin:20px 0 10px;font-size:inherit}img{display:block;margin:0 auto 12px;max-width:100%;height:auto;outline:1px solid #e3d5bb}</style></head>
<body><h2>Игра 1</h2><img src="/minigames/1a.png?n=${n}" width="170" height="50" alt="Три овоща"><img src="/minigames/1b.png?n=${n}" width="672" height="480" alt="Поле, где лежат эти овощи">
<h2>Игра 2</h2><img src="/minigames/2a.png?n=${n}" width="682" height="620" alt="Овощ и два предмета"><img src="/minigames/2b.png?n=${n}" width="672" height="390" alt="Поле, где этот овощ тёмный и полупрозрачный"></body></html>
`;
/** Отвечает на /minigames и на адреса картинок. Если такого адреса нет, говорит об этом: false. */
export async function minigames(res: ServerResponse, url: URL): Promise<boolean> {
  const name = url.pathname.slice('/minigames/'.length), draw = Object.hasOwn(DRAW, name) ? DRAW[name] : null, word = (url.searchParams.get('n') ?? String(Math.random())).slice(0, 40);
  if (!draw && name) return false;
  sheet ??= read(readFileSync(new URL('./minigames.png', import.meta.url)));
  const body = draw ? await draw(word) : page(Math.floor(Math.random() * 1e9));
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', draw ? 'image/png' : 'text/html; charset=utf-8');
  if (!draw) res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'");
  res.end(body);
  return true;
}
