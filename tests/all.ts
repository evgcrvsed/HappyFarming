// Все проверки разом. Они друг от друга не зависят, поэтому идут рядом, каждая в своём процессе: так в несколько раз быстрее.
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
const list = ['sim', 'belts', 'parity', ...[1, 2, 3, 4, 5, 6].map(i => `works ${i}/6`)], most = Math.max(2, Math.min(list.length, Math.floor(availableParallelism() * .6))); let bad = 0;
const run = (t: string) => new Promise<void>(done => { const [f, ...a] = t.split(' '), p = spawn(process.execPath, [`tests/${f}.ts`, ...a]); let out = ''; p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; }); p.on('close', code => { if (code) bad++; console.log(`--- ${t}${code ? ': НЕ ПРОШЛО' : ''}\n${out.trim()}`); done(); }); });
await Promise.all(Array.from({ length: most }, async () => { for (let t = list.shift(); t; t = list.shift()) await run(t); }));
console.log(bad ? `Не прошло проверок: ${bad}` : 'Все проверки прошли'); if (bad) process.exit(1);
