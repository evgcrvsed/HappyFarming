// Временные картинки в новой раскладке: 258 листов из pictures.py, прозрачный фон, файлы NNN.webp.
// Здесь только сборка листа: рисунки приходят строкой svg, ноги предмета в (0,0), вверх это минус.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { sharp, HERE, OUT } from './lib.mjs';

let _pics;
/** Листы нового списка: [{n, title, fmt, cols, rows, mode, seq, cells: [{name, ru, h, w}]}] */
export function pics() {
  _pics ??= JSON.parse(execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['-c', 'import json,sys;sys.dont_write_bytecode=True;sys.path.insert(0,sys.argv[1]);import pictures;sys.stdout.reconfigure(encoding="utf-8");print(json.dumps([{k:s.get(k) for k in ("n","title","fmt","cols","rows","mode","seq","cells")} for s in pictures.SHEETS],ensure_ascii=False))',
    path.join(HERE, '..')], { encoding: 'utf8', maxBuffer: 1e8, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } }));
  return _pics;
}
export const fileOf = n => path.join(OUT, `${String(n).padStart(3, '0')}.webp`);
export const WEBP = { quality: 90, alphaQuality: 95, effort: 4, smartSubsample: true };
const RATIO = { '3:2': 1.5, '2:3': 2 / 3, '1:1': 1 };

/** Снимок рисунка: k точек на единицу, box [x0, y0, x1, y1] - окно в единицах. Возвращает точки и рамку непрозрачного. */
export async function shoot(svg, k, box) {
  const [x0, y0, x1, y1] = box, W = Math.round((x1 - x0) * k), H = Math.round((y1 - y0) * k);
  const { data } = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}">${svg}</svg>`), { unlimited: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let a = 1e9, b = 1e9, c = -1, d = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (data[(y * W + x) * 4 + 3] > 12) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; }
  return { data, W, H, ox: -x0 * k, oy: -y0 * k, a, b, c: c + 1, d: d + 1, k };
}
const cutOut = async (s, x, y, w, h) => sharp(s.data, { raw: { width: s.W, height: s.H, channels: 4 } }).extract({ left: x, top: y, width: w, height: h }).raw().toBuffer();

/**
 * Собирает лист n. draw(имя, ячейка, номер) возвращает svg или { svg, mid }: mid - где середина предмета по x (обычно 0).
 * k - точек на единицу игры. На листах anim и year у всех ячеек общий масштаб, уровень земли и середина;
 * на остальных каждый предмет встаёт в середину своей ячейки и получает рост h из описания.
 * after(точки, ширина, высота, ячейка) - правка готовых точек до сборки.
 */
export async function bake(n, draw, { k = 3.4, gap = 14, after, reach = 1.5, quality = 90 } = {}) {
  const s = pics()[n - 1], one = s.mode === 'anim' || s.mode === 'year';
  const k0 = k; if (s.mode === 'year') { const c = s.cells[5], R = c.h * 1.3 + 30, q = await shoot(draw(c.name, c, 5), 3, [-R, -R * 1.2, R, R * .4]); k *= Math.min(c.h * 3 / (q.d - q.b), c.w * 3 / (q.c - q.a)); } // шестое состояние (густое лето) должно получить рост из описания
  const shots = await Promise.all(s.cells.map(async (c, i) => {
    let r = draw(c.name, c, i); if (typeof r === 'string') r = { svg: r };
    const h = c.h ?? 60, w = c.w ?? Infinity, R = r.r ?? Math.max(h, c.w ?? h) * reach + 16, box = r.box ?? [-R, -R * 1.25, R, R * .5];
    let q = await shoot(r.svg, k * (r.k ?? 1), box);
    if (q.c < 0) throw Error('пустая ячейка ' + c.name);
    if (!one && !r.k) { const f = Math.min(h * k / (q.d - q.b), w * k / (q.c - q.a)); if (Math.abs(f - 1) > .01) q = await shoot(r.svg, k * f, box); }
    if (q.a <= 0 || q.b <= 0 || q.c >= q.W || q.d >= q.H) console.log('  ! не поместился в окно:', c.name);
    if (after) after(q.data, q.W, q.H, c);
    q.mid = q.ox + (r.mid ?? 0) * q.k; return q;
  }));
  const unit = s.mode === 'year' ? k0 / k : 1; let cw, ch, up = 0;
  if (one) { const side = Math.max(...shots.map(q => Math.max(q.mid - q.a, q.c - q.mid))); up = Math.max(...shots.map(q => q.oy - q.b)); const low = Math.max(...shots.map(q => q.d - q.oy)); cw = Math.ceil(side * 2) + gap; ch = Math.ceil(up + low) + gap; }
  else { cw = Math.max(...shots.map(q => q.c - q.a)) + gap; ch = Math.max(...shots.map(q => q.d - q.b)) + gap; }
  let W = cw * s.cols, H = ch * s.rows; const ratio = RATIO[s.fmt]; if (W / H < ratio) W = H * ratio; else H = W / ratio;
  cw = Math.ceil(W / s.cols); ch = Math.ceil(H / s.rows); W = cw * s.cols; H = ch * s.rows;
  const at = [], comp = await Promise.all(shots.map(async (q, i) => {
    const w = q.c - q.a, h = q.d - q.b, X = i % s.cols * cw, Y = Math.floor(i / s.cols) * ch;
    const left = Math.round(one ? X + cw / 2 - (q.mid - q.a) : X + (cw - w) / 2), low = one ? Math.max(...shots.map(p => p.d - p.oy)) : 0, top = Math.round(one ? Y + (ch - up - low) / 2 + up - (q.oy - q.b) : Y + (ch - h) / 2);
    at[i] = [left + q.mid - q.a, top + q.oy - q.b, q.k * unit].map(v => +v.toFixed(3));
    return { input: await cutOut(q, q.a, q.b, w, h), raw: { width: w, height: h, channels: 4 }, left, top };
  }));
  const info = await sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(comp).webp({ ...WEBP, quality }).toFile(fileOf(n));
  note(n, at);
  console.log('лист', n, s.title, `${W}x${H}`, Math.round(info.size / 1024) + ' КБ');
}

/** Рядом с листами лежит frames.json: номер листа -> для каждой ячейки [x опоры, y опоры, точек на единицу игры]. По нему кадры можно нарезать точно, без подгонки силуэтов. */
function note(n, at) {
  const f = path.join(OUT, 'frames.json'); let all = {}; try { all = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { /* первого листа ещё нет */ }
  all[n] = at; fs.writeFileSync(f + '.tmp', '{\n' + Object.keys(all).map(Number).sort((a, b) => a - b).map(k => `"${k}": ${JSON.stringify(all[k])}`).join(',\n') + '\n}\n'); fs.renameSync(f + '.tmp', f);
}

/** Проверка глазами: лист на светлой траве. */
export async function look(nums, file, { scale = 1, cols = 1, bg = '#aeb97a' } = {}) {
  const parts = await Promise.all(nums.map(async n => { const m = await sharp(fileOf(n)).metadata(), w = Math.round(m.width * scale); return { b: await sharp(fileOf(n)).resize(w).png().toBuffer(), w, h: Math.round(m.height * scale) }; }));
  const cw = Math.max(...parts.map(p => p.w)), rows = []; for (let i = 0; i < parts.length; i += cols) rows.push(parts.slice(i, i + cols)); let y = 0; const comp = [];
  for (const r of rows) { r.forEach((p, i) => comp.push({ input: p.b, left: i * cw, top: y })); y += Math.max(...r.map(p => p.h)); }
  await sharp({ create: { width: cw * Math.min(cols, parts.length), height: y, channels: 3, background: bg } }).composite(comp).png().toFile(file);
}
