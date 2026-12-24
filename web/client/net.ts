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

/** news - кто заходил в гости, пока игрока не было. */
export interface Opened { state: Save; now: number; away: number; lease: string; login: string; news?: { guest: string; helped: number }[] }
export interface Aided { who: string; act: string; x: number; y: number }
export type Status = 'ok' | 'saving' | 'offline' | 'taken';

/**
 * Следит за сохранением: раз в несколько секунд при изменениях, сразу после важного, при сворачивании вкладки.
 * grown - до какого момента по часам сервера выросла ферма. Он идёт только вместе с кадрами игры и уезжает с каждым
 * сохранением. Вкладка спала, компьютер засыпал, связь пропадала: на первом же ответе сервера видно, сколько не хватает.
 */
export class Keeper {
  lease = '';
  status: Status = 'ok';
  onStatus: (s: Status) => void = () => {};
  onTaken: () => void = () => {};
  onReplace: (o: Opened) => void = () => {};      // пришло новое состояние фермы
  onAway: (sec: number) => void = () => {};       // ферма доросла за время, пока игра спала
  onArt: (v: string) => void = () => {};
  onTalk: (ev: string, d: unknown) => void = () => {};           // люди на ферме: кто пришёл, что делает
  onAids: (list: Aided[]) => void = () => {};                    // гости помогли, пока эта вкладка спала
  more: () => object = () => ({});                               // что ещё приложить к сохранению
  private game: Game | null = null;
  private seq = 0;
  private saved = -1;                              // какой game.dirty уже на сервере
  private last = 0;                                // когда сохраняли, performance.now()
  private busy: Promise<void> | null = null;
  private retry = 0;
  private es: EventSource | null = null;
  private base = 0; private at = 0;                // время сервера и момент, когда мы его узнали
  private grown = 0;

  /** Время сервера в секундах. Часам устройства не верим, а этот счётчик у спящего телефона может стоять. */
  private now() { return this.base + (performance.now() - this.at) / 1000; }
  private clock(t: number) { this.base = t; this.at = performance.now(); }
  private set(s: Status) { if (this.status !== s) { this.status = s; this.onStatus(s); } }

  /** Берёт ферму себе. early - запрос, который страница отправила ещё до загрузки игры. */
  async open(early?: Promise<Response>): Promise<Opened> {
    this.es?.close();                                      // иначе «открыта на другом устройстве» пришло бы и нам самим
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

  private listen() {
    this.es?.close();
    const es = this.es = new EventSource('/api/events?lease=' + this.lease);
    es.addEventListener('handover', () => { this.save(true).catch(() => {}); });
    es.addEventListener('taken', () => { es.close(); this.lost(); });
    const art = (e: MessageEvent) => { const v = JSON.parse(e.data).art || JSON.parse(e.data).v; if (v) this.onArt(v); };
    es.addEventListener('hello', art);
    es.addEventListener('art', art);
    for (const t of ['hello', 'people', 'word', 'farm', 'help']) es.addEventListener(t, e => this.onTalk(t, JSON.parse(e.data)));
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
  get clean() { return !this.game || this.game.dirty === this.saved; }

  async save(final = false): Promise<void> {
    while (this.busy) { await this.busy; if (this.clean && !final) return; }
    const g = this.game;
    if (!g || this.status === 'taken') return;
    const mark = g.dirty, state = g.dump(), grown = this.grown;
    this.busy = (async () => {
      this.set('saving');
      try {
        const r = await post('save', { lease: this.lease, seq: ++this.seq, state, grown, final, ...this.more() }, 12000);
        this.saved = mark;
        this.last = performance.now();
        this.set('ok');
        if (r.now) { this.clock(r.now); this.credit(r.now); }
        if (r.aids) this.onAids(r.aids);
      } catch (e) {
        const x = e as ApiError;
        this.retry = performance.now() + 4000;
        if (x.data?.taken) this.lost();
        else if (x.data?.stale) this.onReplace(await this.open());
        else if (x.code === 401) location.reload();
        else this.set('offline');
        throw e;
      } finally { this.busy = null; }
    })();
    return this.busy;
  }
  /** Прощальный запрос: вкладку сворачивают или закрывают, ждать ответа некогда. */
  farewell() {
    const g = this.game;
    if (!g || this.status === 'taken' || this.clean) return;
    const mark = g.dirty, body = JSON.stringify({ lease: this.lease, seq: ++this.seq, state: g.dump(), grown: this.grown, ...this.more() });
    fetch('/api/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: body.length < 60000 }).then(r => { if (r.ok) this.saved = mark; }).catch(() => {});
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
