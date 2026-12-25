// Иван за столом: спрашивает у потока thinker.ts, как пойти.
import { answer, type Task } from './thinker.ts';

declare const THINKER: string;

export class Rival {
  private w: Worker | null = null; private n = 0;
  private wait = new Map<number, { ok: (move: string) => void; task: Task }>();

  /** Ход Ивана словом. */
  move(task: Task): Promise<string> {
    const n = ++this.n;
    return new Promise(ok => {
      this.wait.set(n, { ok, task });
      try { this.hire().postMessage({ ...task, n }); } catch { this.alone(n); return; }
      setTimeout(() => this.alone(n), 9000);
    });
  }
  private hire(): Worker {
    if (this.w) return this.w;
    const w = this.w = new Worker(THINKER);
    w.onmessage = (e: MessageEvent<{ n: number; move: string }>) => { this.wait.get(e.data.n)?.ok(e.data.move); this.wait.delete(e.data.n); };
    w.onerror = () => { if (this.w === w) for (const n of [...this.wait.keys()]) this.alone(n); };
    return w;
  }
  /** Отдельный поток не завёлся или молчит: думаем прямо здесь, но недолго, чтобы ферма не замерла. */
  private alone(n: number) { const q = this.wait.get(n); if (!q) return; this.wait.delete(n); this.w?.terminate(); this.w = null; q.ok(answer(q.task, 200)); }
}
