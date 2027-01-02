// Кому открыт завод. Он ещё доделывается, поэтому открыт не всем. Остальным сервер его не отдаёт, а то, что они уже построили, лежит в базе нетронутым и вернётся, когда завод откроют.
import { createHash } from 'node:crypto';
import { loginKey } from './db.ts';

/** Отпечатки имён: сами имена в открытом коде не пишем. */
const OPEN = new Set(['2e7e7869034368a4fa0a923a0b28e15153f45ca13703574ecd69d0709e2dc391']);
/** Ещё имена можно дать серверу в настройке WORKS_FOR через запятую, а звёздочка откроет завод всем. */
const more = (process.env.WORKS_FOR ?? '').split(',').map(s => s.trim()).filter(Boolean).map(s => s === '*' ? s : loginKey(s));
export const worksFor = (login: string): boolean => { const key = loginKey(login); return more.includes('*') || more.includes(key) || OPEN.has(createHash('sha256').update('завод:' + key).digest('hex')); };
