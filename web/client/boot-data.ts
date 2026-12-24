// То, что сервер вписал в страницу, и то, что успел начать boot.ts до загрузки игры.
import { wait } from './dom.ts';

export interface Boot { art: string; cover: [string, string]; eve: [string, string] }
export const boot: Boot = JSON.parse(document.getElementById('boot')?.textContent || '{}');
declare global { interface Window { early?: Promise<Response> } }

/** Версия картинок. На самом первом запуске служба нарезки может быть ещё не готова: ждём её. */
export async function catchUpArt(): Promise<string> {
  while (!boot.art) { await wait(1500); const t = await (await fetch('/')).text().catch(() => ''), m = /id="boot">({.*?})<\/script>/s.exec(t); if (m) Object.assign(boot, JSON.parse(m[1])); }
  return boot.art;
}
