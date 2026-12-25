// Собирает страницу: node tools/build.ts [куда]. Имена файлов содержат хеш, поэтому браузер держит их в кэше вечно.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, type Metafile, type Plugin } from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = path.resolve(process.argv[2] || path.join(ROOT, 'dist'));
const at = (...p: string[]) => path.join(ROOT, ...p);
rmSync(OUT, { recursive: true, force: true });
mkdirSync(path.join(OUT, 's'), { recursive: true });

const hash = (b: Buffer) => createHash('sha1').update(b).digest('hex').slice(0, 10);
interface Snd { files: string[] }
const sounds: Snd[] = existsSync(at('sounds/list.json')) ? JSON.parse(readFileSync(at('sounds/list.json'), 'utf8')) : [];
for (const s of sounds) s.files = s.files.map(f => { const b = readFileSync(at('sounds', f)), name = `s/${f.replace('.mp3', '')}-${hash(b)}.mp3`; cpSync(at('sounds', f), path.join(OUT, name)); return '/' + name; });

const common = {
  absWorkingDir: ROOT, bundle: true, minify: true, outdir: OUT, publicPath: '/', metafile: true, logLevel: 'warning' as const, target: ['chrome111', 'safari16.4', 'firefox115'], charset: 'utf8' as const,
  entryNames: '[name]-[hash]', chunkNames: '[name]-[hash]', assetNames: '[name]-[hash]', loader: { '.woff2': 'file' as const }, define: { SOUNDS: JSON.stringify(sounds) } as Record<string, string>, legalComments: 'none' as const,
};
const names: Record<string, string> = {}, sizes: string[] = [], used = new Set<string>();
async function make(entry: string, format: 'esm' | 'iife', plugins: Plugin[] = []) {
  const meta = (await build({ ...common, format, plugins, entryPoints: [`client/${entry}`] })).metafile as Metafile;
  for (const f of Object.keys(meta.inputs)) { const m = /^.*node_modules\/((?:@[^/]+\/)?[^/]+)/.exec(f); if (m) used.add(m[0]); }
  for (const [file, o] of Object.entries(meta.outputs)) {
    const url = '/' + path.basename(file);
    if (o.entryPoint) names[entry.replace('.ts', '.js')] = url;
    if (/nunito-cyrillic-wght.*woff2$/.test(url)) names.font = url;
    sizes.push(`${path.basename(file)} ${Math.round(o.bytes / 1024)} КБ`);
  }
}
// Игра рисует только через WebGL2: остальные способы, которые PixiJS носит с собой, в файл не кладём.
const lean: Plugin = { name: 'lean', setup(b) { b.onLoad({ filter: /(WebGPURenderer|CanvasRenderer)\.mjs$/ }, () => ({ contents: 'export const WebGPURenderer = null, CanvasRenderer = null;' })); } };
// Уменьшенные рисунки видеокарта берёт с запасом, и издалека всё мылится. Просим её брать копию чуть крупнее.
const crisp: Plugin = { name: 'crisp', setup(b) { b.onLoad({ filter: /shader-bits[\\/](generateTextureBatchBit|textureBit)\.mjs$/ }, a => {
  const was = readFileSync(a.path, 'utf8'), contents = was.replace(/(outColor = texture\((?:uTextures\[\$\{i\}\]|uTexture), vUV)\)/, '$1, -.6)');
  if (contents === was) throw new Error('PixiJS изменился: не нашёл, где он читает рисунки');
  return { contents, loader: 'js' };
}); } };
// Иван думает над шахматным ходом в отдельном потоке, у него свой файл. Его имя нужно самой игре.
await make('thinker.ts', 'iife');
common.define = { ...common.define, THINKER: JSON.stringify(names['thinker.js']) };
await make('app.ts', 'esm', [lean, crisp]);
// Экран входа и игра лежат в разных файлах: первый крошечный, второй подгружается по имени с хешем.
await make('main.ts', 'esm', [{ name: 'app', setup(b) { b.onResolve({ filter: /^\.\/app\.ts$/ }, () => ({ path: names['app.js'], external: true })); } }]);
await Promise.all([make('art-page.ts', 'esm'), make('sounds-page.ts', 'esm'), make('boot.ts', 'iife'), make('style.css', 'esm')]);
names.build = hash(Buffer.from(readFileSync(at('client/index.html'), 'utf8') + Object.values(names).join()));      // по этому имени открытая страница узнаёт, что вышло обновление
for (const page of ['index', 'art', 'sounds']) {
  const html = readFileSync(at('client', page + '.html'), 'utf8').replace(/%([\w.-]+)%/g, (_, k) => { if (!names[k]) throw new Error('не собрано: ' + k); return names[k]; });
  writeFileSync(path.join(OUT, page + '.html'), html);
}
// Чужой код и шрифт внутри сборки едут вместе со своими лицензиями: /licenses.txt
writeFileSync(path.join(OUT, 'licenses.txt'), [...used].sort().map(dir => {
  const p = path.resolve(ROOT, dir), about = JSON.parse(readFileSync(path.join(p, 'package.json'), 'utf8')) as { name: string; version: string; license?: string }, file = readdirSync(p).find(f => /^licen[cs]e/i.test(f));
  return `${about.name} ${about.version} (${about.license ?? 'см. ниже'})\n\n${file ? readFileSync(path.join(p, file), 'utf8').trim() : ''}`;
}).join(`\n\n${'='.repeat(78)}\n\n`) + '\n');
console.log('собрано:', sizes.join(', '));
