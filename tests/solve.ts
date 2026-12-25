// Играет в сапёра за проверяющего: видит только то, что видит игрок, и говорит, куда ходить.
import { around, type Size } from '../shared/mines.ts';

/** safe - где жаб точно нет, toad - где они точно есть, guess - куда лучше рискнуть, если точного хода нет. */
export function solve(size: Size, cells: string): { safe: number[]; toad: number[]; guess: number } {
  const safe = new Set<number>(), toad = new Set<number>(), c = [...cells], shut = (j: number) => '.ab'.includes(c[j]) && !toad.has(j) && !safe.has(j), known = (j: number) => c[j] === '*' || toad.has(j);
  const say = (i: number) => { const near = around(size, i); return { near: near.filter(shut), left: Number(c[i]) - near.filter(known).length }; };
  for (let grew = true; grew;) {
    grew = false;
    const put = (to: Set<number>, list: number[]) => { for (const j of list) if (!to.has(j)) { to.add(j); grew = true; } }, rules: { near: number[]; left: number }[] = [];
    c.forEach((v, i) => { if (!(v >= '1' && v <= '8')) return; const r = say(i); if (!r.near.length) return; if (!r.left) put(safe, r.near); else if (r.left === r.near.length) put(toad, r.near); else rules.push(r); });
    if (!grew) for (const a of rules) for (const b of rules) if (a.near.length < b.near.length && a.near.every(j => b.near.includes(j))) { const rest = b.near.filter(j => !a.near.includes(j)); if (a.left === b.left) put(safe, rest); else if (b.left - a.left === rest.length) put(toad, rest); }
  }
  const risk = (i: number) => Math.max(...around(size, i).filter(j => c[j] >= '1' && c[j] <= '8').map(j => { const r = say(j); return r.left / r.near.length; }), 0) || .2;
  return { safe: [...safe], toad: [...toad], guess: c.map((_, i) => i).filter(shut).sort((a, b) => risk(a) - risk(b))[0] ?? -1 };
}
