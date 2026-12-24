// Команды хозяина сервера. Запуск из папки web:  docker compose exec app node server/cli.ts <команда>
import { readFileSync } from 'node:fs';
import { randomInt } from 'node:crypto';
import { Farm } from '../shared/farm.ts';
import { upgrade } from '../shared/game.ts';
import { hashPassword } from './auth.ts';
import * as db from './db.ts';
import { check, now } from './farms.ts';

const HELP = `Команды:
  users                              список игроков
  import-save <имя> <файл>           положить ферму из save.json в аккаунт
  reset-password <имя>               новый случайный пароль (все входы этого игрока закроются)
  backups <имя>                      прошлые снимки фермы
  restore <имя> <номер снимка>       вернуть ферму из снимка`;

const [cmd, login, arg] = process.argv.slice(2);
const when = (d: Date | null) => d ? d.toISOString().replace('T', ' ').slice(0, 16) + ' UTC' : 'ещё не играл';
async function user() {
  const u = login && await db.userByLogin(login);
  if (!u) throw new Error(login ? `Игрока ${login} нет. Сначала он должен зарегистрироваться в игре.` : 'Не указано имя игрока. Если в нём есть пробелы или значки, возьми его в кавычки.');
  return u;
}
try {
  await db.init();
  if (cmd === 'users') for (const u of await db.users()) console.log(`${u.login}: уровень ${u.level ?? '-'}, последнее сохранение ${when(u.saved_at)}${u.archived_at ? ', ферма в архиве' : ''}`);
  else if (cmd === 'import-save') {
    const u = await user();
    const raw = JSON.parse(readFileSync(arg, 'utf8').replace(/^\uFEFF/, '')), s = upgrade(raw, now()), bad = check(s);
    if (bad) throw new Error('Сохранение не подходит: ' + bad);
    await db.replaceFarm(u.id, s);
    const f = Farm.load(s.farm);
    console.log(`Ферма перенесена к игроку ${u.login}: уровень ${s.level}, опыт ${s.xp}, монет ${s.gold}, бриллиантов ${s.gems}, участок ${f.size}x${f.size}, предметов ${f.objs.length}, на складе ${Object.values(s.items).reduce((a, b) => a + b, 0)}.`);
    console.log('Прежняя ферма этого игрока, если была, лежит в снимках (команда backups).');
  } else if (cmd === 'reset-password') {
    const u = await user(), abc = 'абвгдежиклмнпрстуфхя23456789', pass = Array.from({ length: 10 }, () => abc[randomInt(abc.length)]).join('');
    await db.setPassword(u.id, await hashPassword(pass));
    console.log(`Новый пароль для ${u.login}: ${pass}`);
  } else if (cmd === 'backups') {
    const list = await db.backups((await user()).id);
    if (!list.length) console.log('Снимков пока нет.');
    for (const b of list) console.log(`${b.id}: ${when(b.saved_at)}, уровень ${b.level}, монет ${b.gold}`);
  } else if (cmd === 'restore') {
    const u = await user(), s = await db.backupState(u.id, arg);
    if (!s) throw new Error('Такого снимка нет.');
    await db.replaceFarm(u.id, { ...s, time: now() });
    console.log('Ферма возвращена из снимка', arg);
  } else console.log(HELP);
} catch (e) { console.error((e as Error).message); process.exitCode = 1; }
await db.pool.end();
