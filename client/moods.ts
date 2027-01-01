// Как дела у каждого предмета на заводе, словами. Спокойные состояния не мигают и не просят внимания, а где нужен игрок, там сказано, чего не хватает и какая кнопка поможет.
import { D, farmLevel, FUEL, grown, itemName, MACHINES, madeBy } from '../shared/data.ts';
import { BACK, NEED, OPEN, slot } from '../shared/belts.ts';
import { goods } from '../shared/route.ts';
import { down, up } from '../shared/tow.ts';
import { around, DX, DY, Box, IDS, In, KEYS, Maker, Out, Ship, Steam, TICK, Track, type Unit, type Works } from '../shared/works.ts';

/** work - работает, rest - отдыхает, wait - скоро привезут, off - выключен, help - нужен игрок. */
export type Tone = 'work' | 'rest' | 'wait' | 'off' | 'help';
export type Fix = 'recipe' | 'item' | 'take' | 'feed' | 'power' | 'coins' | 'zone' | 'goal' | 'end' | 'fuel' | 'on' | 'when' | 'lay' | 'hatch' | 'farm' | 'buy' | 'own' | 'mine' | 'keep' | 'swap';
export interface Mood { tone: Tone; text: string; /** Картинка груза, о котором речь. */ item?: string; fix?: Fix }
const low = (k: string) => itemName(k).toLowerCase(), secs = (t: number) => Math.round(t * TICK);
const say = (tone: Tone, text: string, item?: string, fix?: Fix): Mood => ({ tone, text, item, fix });

const seen = new WeakMap<Unit, { turn: number; from: Unit[]; to: Unit[] }>();
/** От кого предмет получает груз и кому отдаёт. Меняется, только когда что-то построили, поэтому запоминаем. */
export function links(w: Works, u: Unit) { let v = seen.get(u); if (!v || v.turn !== w.turn) seen.set(u, v = { turn: w.turn, from: [...up(w, u)], to: [...down(w, u)] }); return v; }
/** Везут ли сюда товар k. */
const brought = (w: Works, u: Unit, k: number) => links(w, u).from.some(q => { const l = goods(q); return !l || l.includes(k); });

/** Ждёт ли грузовик: через сколько секунд приедет. */
const truck = (w: Works, key: string) => w.p.way.filter(q => q[0] === key).reduce((m, q) => Math.min(m, q[2]), Infinity);
/** Как дела с этим урожаем на ферме. Правила завода про грядки ничего не знают, поэтому спрашиваем у игры. */
let field: (key: string) => { ready: number; grows: number; soon: string; level: number } = () => ({ ready: 0, grows: 0, soon: '', level: 99 });
export const ask = (fn: typeof field) => { field = fn; };
/** Своего урожая нет: он созрел, ещё растёт или его пора посадить. */
export function crop(key: string): Mood {
  const q = field(key), name = low(key), lvl = farmLevel(key), who = key[0] === '#' ? D.TREES[key.slice(1)].name : key[0] === '@' ? D.ANIMALS[key.slice(1)].name : '';
  if (q.ready) return say('help', `Созрело, собери на ферме: ${name}`, key, 'farm'); if (q.grows) return say('wait', `Растёт на ферме: ${name}, ${q.soon}`, key, 'farm');
  return lvl > q.level ? say('help', `Нужен урожай: ${name}. На ферме с ${lvl} уровня`, key, 'buy') : say('help', who ? `Нужен урожай: ${name}. ${key[0] === '#' ? 'Растёт на дереве' : 'Его даёт'} «${who}»` : `Кончился урожай: ${name}`, key, 'farm');
}
/** Почему этого нет на складе. */
function gone(w: Works, k: number): Mood {
  const key = KEYS[k], t = truck(w, key), [own, buy] = w.rule(key); if (t < 99) return say('wait', `Едет грузовик: ${Math.max(1, Math.ceil(t))} с`, key);
  if (!w.raw(k)) return w.shelf(k) > 0 ? say('rest', `Всё, что есть, отложено для «Запасов»: ${low(key)}`, key) : say('help', `На складе нет: ${low(key)}`, key, 'goal');
  if (!buy) return !grown(key) ? say('help', `Кончилось, а заказывать запрещено: ${low(key)}`, key, 'buy') : !own ? say('help', `Брать свой урожай запрещено: ${low(key)}`, key, 'own') : w.s.items[key] > 0 ? say('help', w.rule(key)[2] < 0 ? `Урожай отложен для соседей, они его просят: ${low(key)}` : `Весь урожай оставлен ферме: ${low(key)}`, key, 'mine') : crop(key);
  return !w.short ? say('wait', `Заказываем: ${low(key)}`, key) : w.p.keep > 0 ? say('help', `Не на что купить: ${low(key)}. Последние ${w.p.keep} монет завод бережёт`, key, 'keep') : say('help', `Мало монет, чтобы заказать: ${low(key)}`, key, 'coins');
}
/** Кто делает этот товар. */
const maker = (key: string) => MACHINES[madeBy(key)[0]?.by ?? '']?.name ?? '';
/** deep - сколько станков мы уже прошли вверх по линии в поисках причины. */
export function mood(w: Works, u: Unit, deep = 0): Mood {
  const n = u.node; if (u.off) return say('off', 'Выключено', undefined, 'on'); if (u.when && !u.met) return say('rest', `Ждёт, пока на складе станет ${u.when.op === '<' ? 'меньше' : 'больше'} ${u.when.n}: ${low(u.when.item)}`, u.when.item);
  if (n instanceof Maker) {
    if (!u.set) return say('help', 'Выбери, что делать', undefined, 'recipe');
    if (n.planned) {
      if (!n.port) return say('help', w.fleet.ports.length ? 'Дроны сюда не долетают' : 'Нужен дронопорт: сырьё носят дроны', undefined, 'zone');
      if (n.busy) return slow(w); if (n.next) return say('wait', 'Дрон несёт сырьё', KEYS[n.next.job.gives[0][0]]);
      const asked = w.p.goals.filter(g => !g.off); return asked.length ? say('rest', asked.every(g => w.fleet.notes.get(g)?.t === 'done') ? 'Отдыхает: запасы собраны' : 'Отдыхает: сейчас для него нет дела') : say('rest', 'Ждёт, что ты попросишь в «Запасах»');
    }
    if (n.busy) return slow(w);
    if (n.full) { const j = n.job!, i = j.gives.findIndex(([, q], a) => n.out[a] > q * 2), key = KEYS[j.gives[i][0]]; return n.sent(IDS.get(key)!, TAKEN) || u.bot & 2 && n.port ? say('rest', `Отдыхает, пока хватает: ${low(key)}`, key) : say('help', n.sent(IDS.get(key)!) ? `Лента никуда не ведёт: ${low(key)}` : `Никто не забирает: ${low(key)}`, key, 'take'); }
    const l = n.lacks, bare = u.bot & 1 && n.port ? undefined : l.find(q => !brought(w, u, q)), k = bare ?? l[0]; if (!k) return say('wait', 'Начинает'); const key = KEYS[k];          // сначала о том, чего сюда никто не несёт
    if (bare) return w.raw(k) ? say('help', `Не хватает, и никто не несёт: ${low(key)}`, key, 'hatch') : say('help', `Не хватает, и никто не несёт: ${low(key)}. Это делает «${maker(key)}»`, key, 'feed');
    if (!w.free(k) && links(w, u).from.some(q => q.id === 'out' && q.set === key && !q.off)) return gone(w, k);          // люк стоит, но пуст: беда не в станке
    if (deep < 6 && links(w, u).from.some(q => q.maker && goods(q)?.includes(k) && ['help', 'wait', 'off'].includes(mood(w, q, deep + 1).tone))) return say('wait', `Ждёт: ${low(key)}`, key);          // беда у того, кто это делает, там о ней и сказано
    return secs(w.tick - Math.max(n.fed, n.born)) < 60 ? say('wait', `Ждёт: ${low(key)}`, key) : say('help', `Не хватает: ${low(key)}`, key, 'feed');
  }
  if (n instanceof Out) { if (!u.set) return say('help', 'Выбери, что доставать со склада', undefined, 'item'); const k = IDS.get(u.set)!; if (n.lost) return stray(w, u, k); if (!n.sent(k, TAKEN)) return say('help', `Лента никуда не ведёт: ${low(u.set)}`, u.set, 'lay'); return n.empty && !w.free(k) ? gone(w, k) : w.tick - n.busy < 24 ? say('work', 'Сыплет', u.set) : say('rest', 'Рядом всего хватает, ждёт', u.set); }
  if (n instanceof In) { const full = u.num ? sent(w, u).find(k => w.count(k) >= u.num) : undefined; return w.tick - n.busy < 40 ? say('work', 'Принимает') : full ? say('rest', `Хватит: на складе уже ${w.count(full)}, больше люк не берёт`, KEYS[full]) : say('rest', 'Ждёт груз'); }
  if (n instanceof Ship) return u.set && w.raw(IDS.get(u.set)!) ? say('help', RAW, u.set, 'item') : w.tick - n.busy < 40 ? say('work', 'Продаёт') : dear(w, u);
  if (n instanceof Steam) return n.burning ? say('work', `Горит ещё ${Math.ceil(n.left)} с`) : n.wanted ? n.total ? say('wait', 'Разжигается') : say('help', 'Нужно топливо', '%coal', 'fuel') : say('rest', 'Отдыхает: энергии хватает и без неё');
  if (n instanceof Box) return say(n.total ? 'work' : 'rest', n.total ? `Внутри ${n.total} из ${n.cap}` : 'Пусто');
  if (n instanceof Track) return belt(w, u);
  return say('work', 'Работает');
}
const RAW = 'Сырьё не продаётся: сделай из него что-нибудь';
/** Кому-то это правда нужно, а не просто лежит на оборванной ленте. */
const TAKEN = NEED | OPEN | BACK;
/** Какой груз сюда везут. */
const sent = (w: Works, u: Unit) => u.set ? [IDS.get(u.set)!] : [...new Set(links(w, u).from.flatMap(q => goods(q) ?? []))];
/** Ворота стоят: ждут товар или хорошую цену. */
function dear(w: Works, u: Unit): Mood { const k = u.num ? sent(w, u).find(q => !w.raw(q) && w.mood(q) * 100 < u.num) : undefined; return k ? say('rest', `Ждёт, пока вернётся цена: ${low(KEYS[k])}, сейчас ${Math.round(w.mood(k) * 100)}%`, KEYS[k]) : say('rest', 'Ждёт товар'); }
/** Люк стоит, а его товар рядом никому не нужен. */
function stray(w: Works, u: Unit, k: number): Mood {
  const near = [...new Set(around(u).map(c => w.at(c.x, c.y)).filter((q): q is Unit => !!q))], key = KEYS[k]; if (!near.length) return say('help', 'Рядом никого: поставь люк вплотную к станку или к ленте', undefined, 'lay');
  if (near.some(q => q.maker && !q.set)) return say('wait', 'Станок рядом ещё не знает, что делать'); if (near.every(q => q.node instanceof Maker && q.node.planned)) return say('help', 'Этому станку всё носят дроны, люк ему не нужен');
  return near.some(q => q.id === 'ship') && w.raw(k) ? say('help', RAW, key) : say('help', near.some(q => q.track) ? `На том конце ленты это не нужно: ${low(key)}` : `Рядом это никому не нужно: ${low(key)}`, key, 'item');
}
const slow = (w: Works) => w.ratio < .97 ? say('work', 'Работает медленно: мало энергии', undefined, 'power') : say('work', 'Работает');
/** Лента стоит: хотя бы один её ряд забит и не двигается уже пару секунд. */
function stuck(w: Works, u: Unit): boolean { const t = u.node as Track, { net } = w; if (t.first < 0) return false; return [0, 1].some(l => [0, 1].every(k => { const s = slot(t.first + t.count - 1, l, k); return net.skip[s] ? true : net.item[s] > 0 && w.tick - net.at[s] > 40; })); }
/** Последняя клетка ленты: куда она смотрит. */
function belt(w: Works, u: Unit): Mood {
  if (!u.belt) return load(w, u).length && !links(w, u).to.length ? say('help', 'Дальше груз никто не берёт', undefined, 'end') : say('work', u.id === 'router' ? 'Раздаёт груз' : 'Везёт'); const q = w.at(u.x + DX[u.rot], u.y + DY[u.rot]), full = stuck(w, u);
  if (q?.id === 'out') return say('help', 'Люк со склада груз не берёт: здесь нужен «Люк на склад»', undefined, 'swap'); if (q?.id === 'port') return say('help', 'Дронопорту лента не нужна: дроны сами берут и приносят');
  if (!q) return say(full ? 'help' : 'rest', 'Лента никуда не ведёт', undefined, 'end'); if (q.track && !(q.belt ? q.rot !== ((u.rot + 2) & 3) : q.id === 'router' || q.id === 'cross' || q.rot === u.rot && q.x === u.x + DX[u.rot] && q.y === u.y + DY[u.rot])) return say('help', q.belt ? 'Ленты смотрят навстречу: одну надо развернуть' : 'На мост отсюда не въехать: он смотрит в другую сторону'); if (q.track) return say('work', full ? 'Полная: дальше пока не нужно' : 'Везёт');
  if (q.node instanceof Maker && q.node.planned) return say('help', 'Этому станку всё носят дроны, лента ему не нужна'); const from = links(w, u).from, sent = from.flatMap(v => goods(v) ?? []);
  if (sent.length && !from.some(v => !goods(v)) && !sent.some(k => q.node.want.of[k])) return say('help', q.id === 'ship' && sent.every(k => w.raw(k)) ? RAW : `Впереди это не нужно: ${low(KEYS[sent[0]])}`, KEYS[sent[0]]);
  return say('work', full ? 'Полная: дальше пока не нужно' : 'Везёт');
}
/** Что лежит на этой клетке. */
export function load(w: Works, u: Unit): number[] { const t = u.node as Track, out: number[] = []; if (t.first >= 0) for (let s = t.first * 4; s < (t.first + t.count) * 4; s++) if (w.net.item[s]) out.push(w.net.item[s]); return out; }
/** Что показать на значке предмета. */
export function sign(w: Works, u: Unit): string { const n = u.node; return n instanceof Maker ? n.job ? KEYS[n.job.gives[0][0]] : '' : n instanceof Box ? u.set || (n.total ? KEYS[[...n.have].sort((a, b) => b[1] - a[1])[0][0]] : '') : u.set; }
export const fuels = Object.keys(FUEL); export const title = (u: Unit) => MACHINES[u.id].name;
