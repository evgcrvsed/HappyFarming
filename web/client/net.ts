// Связь с сервером: вход, сохранение, «ферма открыта на другом устройстве».
import { catchUp, type Game, type Save } from '../shared/game.ts';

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

export interface Opened { state: Save; now: number; away: number; lease: string; login: string }
export type Status = 'ok' | 'saving' | 'offline' | 'taken';

/** Следит за сохранением: раз в несколько секунд при изменениях, сразу после важного, при сворачивании вкладки. */
export class Keeper {
  lease = '';
  status: Status = 'ok';
  onStatus: (s: Status) => void = () => {};
  onTaken: () => void = () => {};
  onReplace: (o: Opened) => void = () => {};      // пришло новое состояние фермы
  onArt: (v: string) => void = () => {};
  private game: Game | null = null;
  private seq = 0;
  private saved = -1;                              // какой game.dirty уже на сервере
  private last = 0;                                // когда сохраняли, performance.now()
  private busy: Promise<void> | null = null;
  private retry = 0;
  private es: EventSource | null = null;
  private base = 0; private at = 0;                // время сервера и момент, когда мы его узнали
  private slept = 0;                               // время сервера, когда вкладку свернули

  /** Время сервера в секундах. Часам устройства не верим. */
  now() { return this.base + (performance.now() - this.at) / 1000; }
  private clock(t: number) { this.base = t; this.at = performance.now(); }
  private set(s: Status) { if (this.status !== s) { this.status = s; this.onStatus(s); } }

  /** early - запрос, который страница отправила ещё до загрузки игры. */
  async open(take = true, early?: Promise<Response>): Promise<Opened | null> {
    const o = await (early ? early.then(answer, () => post('open')) : post('open', take ? {} : { lease: this.lease })) as Opened & { taken?: true };
    if (o.taken) return null;
    if (take) { this.lease = o.lease; this.seq = 0; this.listen(); }
    this.clock(o.now);
    return o;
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
  }
  private lost() { this.es?.close(); this.set('taken'); this.onTaken(); }

  /** Вызывается каждый кадр. */
  tick() {
    const g = this.game, t = performance.now();
    if (!g || this.status === 'taken' || this.busy || document.hidden || t < this.retry) return;
    const age = t - this.last;
    if (g.dirty !== this.saved && age > 3000 || age > 30000) this.save().catch(() => {});
  }
  get clean() { return !this.game || this.game.dirty === this.saved; }

  async save(final = false): Promise<void> {
    if (this.busy) { await this.busy; if (this.clean && !final) return; }
    const g = this.game;
    if (!g || this.status === 'taken') return;
    const mark = g.dirty, state = g.dump();
    this.busy = (async () => {
      this.set('saving');
      try {
        const r = await post('save', { lease: this.lease, seq: ++this.seq, state, final }, 12000);
        this.saved = mark;
        this.last = performance.now();
        if (r.now) this.clock(r.now);
        this.set('ok');
      } catch (e) {
        const x = e as ApiError;
        if (x.data?.taken) this.lost();
        else if (x.data?.stale) { const o = await this.open(); if (o) this.onReplace(o); }
        else if (x.code === 401) location.reload();
        else { this.retry = performance.now() + 4000; this.set('offline'); }
        throw e;
      } finally { this.busy = null; }
    })();
    return this.busy;
  }
  /** Прощальный запрос: вкладку сворачивают или закрывают, ждать ответа некогда. */
  farewell() {
    const g = this.game;
    this.slept = this.now();
    if (!g || this.status === 'taken' || this.clean) return;
    const mark = g.dirty, body = JSON.stringify({ lease: this.lease, seq: ++this.seq, state: g.dump() });
    fetch('/api/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: body.length < 60000 }).then(r => { if (r.ok) this.saved = mark; }).catch(() => {});
  }
  /** Вкладка проснулась. Пока она спала, игра считалась закрытой. */
  async wake(): Promise<void> {
    if (!this.game || this.status === 'taken') return;
    if (this.es?.readyState === EventSource.CLOSED) this.listen();
    let o: Opened | null;
    try { o = await this.open(false); } catch (e) { if ((e as ApiError).code === 401) location.reload(); this.set('offline'); this.localCatchUp(this.slept + (this.now() - this.slept)); return; }
    if (!o) return this.lost();
    if (this.clean) this.onReplace(o);
    else { this.localCatchUp(o.now); this.save().catch(() => {}); }            // последнее не успело сохраниться: доращиваем у себя
  }
  private localCatchUp(now: number) {
    const g = this.game!, s = g.dump(), from = this.slept || now;
    s.time = from;
    const away = catchUp(s, now);
    this.onReplace({ state: s, now, away, lease: this.lease, login: '' });
    g.dirty++;
  }
  stop() { this.es?.close(); this.game = null; }
}
