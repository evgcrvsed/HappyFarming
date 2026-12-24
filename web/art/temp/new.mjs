// Временные картинки по новому списку (pictures.py): node new.mjs [номера листов или 9-24 через запятую].
// Рисует по имени ячейки. DEPS - путь к package.json с sharp, node_modules в проекте не нужен.
import { pathToFileURL } from 'node:url';
import { pics, bake } from './new-sheet.mjs';

const small = (svg, k) => `<g transform="scale(${k})">${svg}</g>`;
/** Кто что рисует: [образец имени ячейки, (разбор имени, ячейка, номер) => svg, настройки листа] */
export const ARTISTS = [];
export const artist = (re, draw, opts) => ARTISTS.push([re, draw, opts]);

// ---- люди
const people = await import('./new-people.mjs');
artist(/^(farmer|girl|ivan)_(stand|walk|dig|water|sow|pick|reach|pet)_([fb])(\d+)$/, ([, who, act, dir, n]) => small(people.filmPerson(who, act, dir, +n), .93), { k: 3.6 });

// ---- деревья
const trees = await import('./new-trees.mjs');
artist(/^tree_(.+)_y(\d+)$/, ([, id, n]) => trees.yearTree(id, +n), { k: 3.25, quality: 84 });
artist(/^env_(birch|pine|bush1|bush2)_y(\d+)$/, ([, id, n], c) => trees.yearEnv(id, +n), { k: 3.25, quality: 84 });
artist(/^tree_(.+)_a([1-4])$/, ([, id, a]) => trees.youngTree(id, +a), { k: 3.4 });
artist(/^fruit_(.+)_([1-4])$/, ([, id, i]) => trees.fruitSvg(id, +i), { k: 6 });

// ---- растения
const crops = await import('./new-crops.mjs');
artist(/^crop_(.+)_g(\d+)$/, ([, id, n]) => ({ svg: crops.cropStep(id, +n), r: 118 }), { k: 3.5 });
artist(/^crop_(.+)_dry$/, ([, id]) => ({ svg: crops.cropDry(id), r: 118 }), { k: 3.5 });
artist(/^withered_low$/, () => crops.dryLow(), { k: 3.4 });

// ---- животные. Числа - во сколько раз рисунок меньше или больше роста h из списка
const film = await import('./living-film.mjs');
const TALL = { cow: 1.018, pig: .984, goat: .91, horse: .875, dapple: .875, foal: .781, lion: 1.04, raccoon: 1.045, turtle: .92, mouse: .779, hen: .893, goose: 1.007, swan: 1.03, parrot: .905, peacock: 1.17, turkey: 1.027, ostrich: .951 };
const beast = ([, kind, act, dir, n]) => ({ svg: small(film.filmAnimal(kind, act, dir, +n), TALL[kind]), r: 120 });
artist(/^animal_(peacock)_(walk|idle|eat|happy|sleep)_([fb])(\d+)$/, beast, { k: 3.5, quality: 82 }); // хвост с сотней глазков, иначе лист тяжёлый
artist(/^animal_([a-z]+)_(walk|idle|eat|happy|sleep)_([fb])(\d+)$/, beast, { k: 3.6 });

// ---- Кукусик
const kitty = await import('./living-pet.mjs');
artist(/^pet_(walk|sit|eat|happy|sleep|wash|stretch|play)_([fb])(\d+)$/, ([, act, dir, n]) => ({ svg: small(kitty.filmPet(act, dir, +n), .94), r: 80 }), { k: 3.8 });

// ---- ворона, воробей, снегирь
const wings = await import('./living-birds.mjs');
artist(/^crow_(sit|peck|fly)_([fb])(\d)$/, ([, act, dir, n]) => ({ svg: small(wings.filmTiny('crow', act, dir, +n), .86), r: 70 }), { k: 4 });
artist(/^(sparrow|bullfinch)_(sit|peck|fly)_([fb])(\d)$/, ([, kind, act, dir, n]) => ({ svg: small(wings.filmTiny(kind, act, dir, +n), .47), r: 40 }), { k: 8 });

artist(/^toad_(sit|croak|jump)_([fb])(\d)$/, ([, act, dir, n]) => ({ svg: small(wings.filmToad(act, dir, +n), 1.12), r: 60 }), { k: 4.4 });

// ---- машины, насекомые, огонь
const { filmMachine } = await import('./living-tractors.mjs'), { filmBug } = await import('./living-bugs.mjs'), { campfire } = await import('./new-flame.mjs');
artist(/^tractor_(dig|sow|water|harvest)_(drive|work)_([fb])(\d)$/, ([, kind, act, dir, n]) => ({ svg: small(filmMachine(kind, act, dir, +n), kind === 'harvest' ? 1.06 : 1), r: 110 }), { k: 3.6 });
artist(/^(butterfly\d|bee|dragonfly)_\d$/, ([name]) => ({ svg: small(filmBug(name), .92), r: 26, k: 1 }), { k: 8 });
artist(/^flame_(\d+)$/, ([, n]) => ({ svg: campfire(+n), r: 60 }), { k: 5 });

// ---- трава, земля, горизонт: без прозрачности
const { BASE } = await import('./new-base.mjs');

// ---- облака, окрестности, мелочи на лугу
const meadow = await import('./new-meadow.mjs');
artist(/^(cloud\d)(!rain)?$/, ([, name, rain]) => ({ svg: meadow.cloud(name, rain ? 'rain' : 'day'), r: 110 }), { k: 3.3 });
artist(/^env_(rock|stump|sign|reeds)(?:!(autumn|winter|spring))?$/, ([, id, s]) => ({ svg: meadow.surround(id, s), r: 80 }), { k: 4 });
artist(/^deco_(tuft1|tuft2|tuft3|daisy|yellow|clover|pebbles|mushroom)(?:!(autumn|winter|spring))?$/, ([, id, s]) => ({ svg: meadow.deco(id, s), r: 46 }), { k: 7 });

// ---- здания
const { building, pastel, soft } = await import('./new-build.mjs');
artist(/^(house_\d(?:!lit)?|mill_[fb](?:!work)?|mill_wings|(?:kitchen|juicer)_[fb](?:!work)?)$/, ([name]) => ({ svg: building(name), r: 240 }), { k: 3.2, after: pastel() });

// ---- Иван крупно
const { ivanMood } = await import('./living-ivan.mjs');
artist(/^ivan_face_([a-z]+\d?)$/, ([, mood]) => ({ svg: ivanMood(mood), r: 150 }), { k: 3.2, gap: 11, quality: 84 });

// ---- значки, продукты, украшения, эффекты, портреты: прежние рисунки в новой раскладке
const { icon } = await import('./things-ui.mjs'), { item } = await import('./things-items.mjs'), { decor } = await import('./things-decor.mjs'), { fx } = await import('./things-fx.mjs'), { face } = await import('./living-faces.mjs');
artist(/^ui_(?!(?:spring|summer|autumn|winter|sun|cloud|rain|snow|wind|moon|sunset|calendar)$)([a-z]+)$/, ([, id]) => ({ svg: soft(() => icon(id).svg), r: 60 }), { k: 5 });
artist(/^item_(.+)$/, ([, id]) => ({ svg: soft(() => item(id).svg), r: 70 }), { k: 4.4 });
artist(/^decor_[a-z_]+$/, ([name]) => ({ svg: soft(() => decor[name]().svg), r: 130 }), { k: 3.6, after: pastel(.92, .05) });
artist(/^fx_(?!raindrop|rainsplash|fluff|flake)([a-z0-9]+)$/, ([name]) => ({ svg: soft(() => fx(name)), r: 60 }), { k: 8 });
artist(/^face_(\d+|boy|girl)$/, ([, id]) => ({ svg: face(id), r: 80 }), { k: 4.2 });

// ---- улей
const { hive } = await import('./things-hive.mjs');
artist(/^hive_([fb])(?:!(autumn|winter))?$/, ([, side, season]) => ({ svg: soft(() => hive(side === 'b', season)), r: 60 }), { k: 4.4, after: pastel(.95, .03) });

// ---- времена года и погода
const sky = await import('./new-weather.mjs');
artist(/^ui_(spring|summer|autumn|winter|sun|cloud|rain|snow|wind|moon|sunset|calendar)$/, ([, id]) => ({ svg: sky.weatherIcon(id), r: 60 }), { k: 5 });
artist(/^fx_(raindrop|rainsplash\d|fluff|flake\d|leaf_(?:maple|oak|birch|rowan))$/, ([, id]) => ({ svg: sky.falling(id), r: 26 }), { k: 12 });
artist(/^ground_([a-z]+\d?)$/, ([, id]) => ({ svg: sky.onGround(id), r: 70 }), { k: 4.2 });

export async function make(n) {
  if (BASE[n]) return BASE[n]();
  const s = pics()[n - 1], hit = c => { for (const [re, draw, opts] of ARTISTS) { const m = c.name.match(re); if (m) return [m, draw, opts]; } };
  const first = hit(s.cells[0]); if (!first || s.cells.some(c => !hit(c))) return console.log('лист', n, s.title, '- нет рисунка для', s.cells.find(c => !hit(c))?.name);
  await bake(n, (name, c, i) => { const [m, draw] = hit(c); return draw(m, c, i); }, first[2]);
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const list = process.argv.slice(2).join(',').split(',').filter(Boolean).flatMap(v => { const [a, b = a] = v.split('-').map(Number); return Array.from({ length: b - a + 1 }, (_, i) => a + i); });
  for (const n of list) await make(n);
}
