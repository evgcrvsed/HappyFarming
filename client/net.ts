// Связь с сервером: вход, сохранение, «ферма открыта на другом устройстве».
import type { Game, Save } from '../shared/game.ts';

export class ApiError extends Error {
  code: number; data: Record<string, unknown>;
  constructor(code: number, msg: string, data: Record<string, unknown> = {}) { super(msg); this.code = code; this.data = data; }
}
async function squeeze(text: string): Promise<{ body: BodyInit; headers: Record<string, string> }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (text.length < 4000 || !('CompressionStream' in window)) return { body: text, headers };
  const body = await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
  return { body, headers: { ...headers, 'Content-Encoding': 'gzip' } };
}
async function answer(r: Response): Promise<any> {
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(r.status, d.error || 'Ошибка сервера', d);
  return d;
}
export async function post(name: string, data: unknown = {}, timeout = 15000): Promise<any> {
  const z = await squeeze(JSON.stringify(data));
  let r: Response;
  try { r = await fetch('/api/' + name, { method: 'POST', ...z, signal: AbortSignal.timeout(timeout) }); } catch { throw new ApiError(0, 'Нет связи с сервером'); }
  return answer(r);
}
export async function get(name: string): Promise<any> {
  let r: Response;
  try { r = await fetch('/api/' + name); } catch { throw new ApiError(0, 'Нет связи с сервером'); }
  return answer(r);
}

/** Картинки и звуки качаем не больше чем по четыре сразу. Браузер держит с сервером шесть соединений, по одному всё время приходят известия, и сообщению или ходу в игре должно оставаться свободное: иначе они ждут, пока докачается картинка. */
export const LOADS = 4;
let most = LOADS, busy = 0; const line: (() => void)[] = [];
const next = () => { while (line.length && busy < most) { busy++; line.shift()!(); } };
export async function heavy<T>(load: () => Promise<T>): Promise<T> {
  await new Promise<void>(go => { line.push(go); next(); });
  try { return await load(); } finally { busy--; next(); }
}
/** Идёт игра, где дорог каждый миг: пока она на экране, качаем по одному. */
export function sparing(on: boolean) { most = on ? 1 : LOADS; next(); }

/** news - кто заходил в гости, пока игрока не было. stored - ферма лежала в архиве. works - открыт ли этому игроку завод. */
export interface Opened { stored?: boolean; works: boolean; state: Save; now: number; away: number; lease: string; login: string; news?: { guest: string; helped: number }[] }
export interface Aided { who: string; act: string; x: number; y: number }
export type Status = 'ok' | 'saving' | 'offline' | 'taken';

/** Последнее, что не успело уехать на сервер. Лежит в браузере, пока сервер не ответит, что всё принял. */
const draft = {
  get() { try { return localStorage.getItem('draft'); } catch { return null; } },
  set(b: string | null) { try { if (b) localStorage.setItem('draft', b); else localStorage.removeItem('draft'); } catch { /* приватный режим */ } },
  /** Досылаем раньше, чем просим ферму: она ещё числится за прошлой вкладкой. Если ферму успели открыть на другом устройстве, сервер это не примет. */
  async send() {
    const body = this.get();
    if (!body) return;
    let r: Response;
    try { r = await fetch('/api/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, signal: AbortSignal.timeout(20000) }); } catch { throw new ApiError(0, 'Нет связи с сервером'); }
    if (r.status < 500 && r.status !== 401 && r.status !== 413) this.set(null);
  },
};

/**
 * Следит за сохранением: раз в несколько секунд при изменениях, сразу после важного, при сворачивании вкладки.
 * grown - до какого момента по часам сервера выросла ферма. Он идёт только вместе с кадрами игры и уезжает с каждым
 * сохранением. Вкладка спала, компьютер засыпал, связь пропадала: на первом же ответе сервера видно, сколько не хватает.
 */
export class Keeper {
  lease = '';
  status: Status = 'ok';
  private cut = 0;                                // когда оборвалась постоянная связь, 0 - она есть
  /** Доходят ли до нас известия. Короткий обрыв не считаем: такая связь возвращается сама. */
  get linked() { return !this.cut || performance.now() - this.cut < 2500; }
  onStatus: (s: Status) => void = () => {};
  onTaken: () => void = () => {};
  onReplace: (o: Opened) => void = () => {};      // пришло новое состояние фермы
  onAway: (sec: number) => void = () => {};       // ферма доросла за время, пока игра спала
  onArt: (v: string) => void = () => {};
  onWear: (v: string) => void = () => {};        // какие картинки одежды сейчас на сервере
  onFresh: (v: string) => void = () => {};       // какая версия игры сейчас на сервере
  onTalk: (ev: string, d: unknown) => void = () => {};           // люди на ферме и чат: кто пришёл, что делает, что сказал
  onAids: (list: Aided[]) => void = () => {};                    // гости помогли, пока эта вкладка спала
  more: () => object = () => ({});                               // что ещё приложить к сохранению
  private game: Game | null = null;
  private seq = 0;
  private saved = -1;                              // какой game.dirty уже на сервере
  private last = 0;                                // когда сохраняли, performance.now()
  private busy: Promise<void> | null = null;
  private retry = 0;
  private es: EventSource | null = null;
  said = 0; near = 0;                              // последние сообщения общего чата и чата на ферме, которые здесь уже есть
  private awake = false; private early: (() => void)[] = [];      // что пришло, пока игра ещё загружалась
  private base = 0; private at = 0;                // время сервера и момент, когда мы его узнали
  private grown = 0;

  /** Время сервера в секундах. Часам устройства не верим, а этот счётчик у спящего телефона может стоять. */
  get time() { return this.now(); }
  private now() { return this.base + (performance.now() - this.at) / 1000; }
  private clock(t: number) { this.base = t; this.at = performance.now(); }
  private set(s: Status) { if (this.status !== s) { this.status = s; this.onStatus(s); } }

  /** Берёт ферму себе. early - запрос, который страница отправила ещё до загрузки игры. */
  async open(early?: Promise<Response>): Promise<Opened> {
    this.es?.close();                                      // иначе «открыта на другом устройстве» пришло бы и нам самим
    if (!early) await draft.send();
    const o = await (early ? early.then(answer, () => post('open')) : post('open')) as Opened;
    this.lease = o.lease; this.seq = 0; this.listen();
    this.clock(o.now); this.grown = o.now;
    return o;
  }
  /** Доращивает ферму до времени t, если она отстала. */
  private credit(t: number) {
    const lag = t - this.grown;
    if (!this.game || this.status === 'taken' || lag < 2) return;
    this.grown = t; this.game.skip(lag); this.onAway(lag);
  }
  attach(g: Game) { this.game = g; this.saved = g.dirty; this.last = performance.now(); this.set('ok'); }

  /** Игра загрузилась: отдаём ей всё, что пришло раньше. */
  ready() { this.awake = true; for (const f of this.early.splice(0)) f(); }
  private soon(fn: () => void) { if (this.awake) fn(); else this.early.push(fn); }
  private listen() {
    this.es?.close();
    const es = this.es = new EventSource(`/api/events?lease=${this.lease}&said=${this.said}&near=${this.near}`);
    const on = (ev: string, fn: (d: any) => void) => es.addEventListener(ev, e => { const d = JSON.parse((e as MessageEvent).data); this.soon(() => fn(d)); });
    es.addEventListener('handover', () => { this.save(true).catch(() => {}); });
    es.addEventListener('taken', () => { es.close(); this.soon(() => this.lost()); });
    es.addEventListener('open', () => { if (es === this.es) this.cut = 0; });
    es.addEventListener('error', () => { if (es === this.es) this.cut ||= performance.now(); if (es.readyState === EventSource.CLOSED) setTimeout(() => { if (es === this.es && this.status !== 'taken') this.listen(); }, 3000); });      // на ответ 502 браузер закрывает связь навсегда, открываем заново сами
    on('hello', d => { if (document.hidden) this.away(true); if (d.art) this.onArt(d.art); if (typeof d.wear === 'string') this.onWear(d.wear); if (d.build) this.onFresh(d.build); });      // сервер могли перезапустить, пока игра свёрнута
    on('art', d => this.onArt(d.v));
    on('wear', d => this.onWear(d.v));
    for (const t of ['hello', 'people', 'word', 'farm', 'help', 'say', 'renamed', 'game']) on(t, d => this.onTalk(t, d));
  }
  private lost() { this.es?.close(); this.set('taken'); this.onTaken(); }

  /** Вызывается каждый кадр: правила только что прожили dt секунд. */
  tick(dt: number) {
    const g = this.game, t = performance.now();
    this.grown += dt;
    if (!g || this.status === 'taken' || this.busy || document.hidden || t < this.retry) return;
    const age = t - this.last;
    if (g.dirty !== this.saved && age > 3000 || age > 30000) this.save().catch(() => {});
  }
  private body(more: object) { return { lease: this.lease, seq: ++this.seq, state: this.game!.dump(), grown: this.grown, away: document.hidden, ...more, ...this.more() }; }
  get clean() { return !this.game || this.game.dirty === this.saved; }

  async save(final = false): Promise<void> {
    while (this.busy) { await this.busy; if (this.clean && !final) return; }
    const g = this.game;
    if (!g || this.status === 'taken') return;
    const mark = g.dirty, body = this.body({ final });
    this.busy = (async () => {
      this.set('saving');
      try {
        const r = await post('save', body, 12000);
        this.saved = mark; draft.set(null);
        this.last = performance.now();
        if (this.status === 'saving') this.set('ok');                       // пока сохраняли, ферму могли открыть в другом месте
        if (r.now) { this.clock(r.now); this.credit(r.now); }
        if (r.aids) this.onAids(r.aids);
      } catch (e) {
        const x = e as ApiError;
        this.retry = performance.now() + 4000;
        if (x.data?.taken) this.lost();
        else if (x.data?.stale) { draft.set(null); this.onReplace(await this.open()); }
        else {
          if (!x.code || x.code > 499 || x.code === 401) draft.set(JSON.stringify({ ...body, bye: true }));      // вкладку могут закрыть раньше, чем вернётся связь
          if (x.code === 401) location.reload(); else if (this.status === 'saving') this.set('offline');
        }
        throw e;
      } finally { this.busy = null; }
    })();
    return this.busy;
  }
  /** Прощальный запрос: вкладку сворачивают или закрывают, ждать ответа некогда. */
  farewell() {
    const g = this.game;
    if (!g || this.status === 'taken' || this.clean) return;
    const mark = g.dirty, seq = this.seq + 1, body = JSON.stringify(this.body({ bye: true }));
    draft.set(body);
    fetch('/api/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: new Blob([body]).size < 60000 }).then(r => { if (r.ok && this.seq === seq) { this.saved = mark; draft.set(null); } }).catch(() => {});
  }
  /** Игру свернули или снова открыли: другие игроки увидят, что меня пока нет. */
  away(on: boolean) { if (this.game && this.status !== 'taken') fetch('/api/away', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lease: this.lease, on }), keepalive: true }).catch(() => {}); }
  /** Вкладка проснулась. Пока она спала, игра считалась закрытой: сохраняемся, и сервер говорит, сколько прошло и наша ли ещё ферма. */
  async wake(): Promise<void> {
    if (!this.game || this.status === 'taken') return;
    if (this.es?.readyState === EventSource.CLOSED) this.listen();
    try { await this.save(true); } catch { if (this.status === 'offline') { this.last = -Infinity; this.credit(this.now()); } }      // связи нет: растим по своим часам, остальное добавит первый ответ сервера
  }
  /** Страницу покидают: связь закрываем сами, иначе браузер может держать её ещё долго и для друзей игрок так и останется на ферме. Вернутся назад - wake откроет снова. */
  part() { this.es?.close(); }
  stop() { this.es?.close(); this.game = null; }
}
