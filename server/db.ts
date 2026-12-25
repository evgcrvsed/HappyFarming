// База: таблицы, пользователи, сессии, фермы и их прошлые снимки.
import pg from 'pg';
import { cleanNick } from '../shared/nick.ts';
import type { Save } from '../shared/game.ts';
import type { Say } from '../shared/live.ts';

export const pool = new pg.Pool({
  host: process.env.PGHOST || 'db', user: process.env.PGUSER || 'ferma', password: process.env.PGPASSWORD || 'ferma', database: process.env.PGDATABASE || 'ferma',
  port: Number(process.env.PGPORT || 5432), max: 10, connectionTimeoutMillis: 8000,
});
pool.on('error', e => console.error('база:', e.message));

const SCHEMA_SQL = `
create table if not exists users(
  id serial primary key, login text not null, login_key text not null unique, pass_hash text not null, created_at timestamptz not null default now());
create table if not exists sessions(
  token_hash bytea primary key, user_id int not null references users on delete cascade, expires_at timestamptz not null);
create index if not exists sessions_user on sessions(user_id);
create table if not exists farms(
  user_id int primary key references users on delete cascade, state jsonb not null, version int not null default 1, saved_at timestamptz not null default now(), lease text);
alter table farms add column if not exists aids jsonb not null default '[]';
alter table farms add column if not exists archived_at timestamptz;
create table if not exists chat(
  id serial primary key, user_id int not null references users on delete cascade, text text not null, at timestamptz not null default now());
create table if not exists farm_backups(
  id bigserial primary key, user_id int not null references users on delete cascade, saved_at timestamptz not null, state jsonb not null);
create index if not exists farm_backups_user on farm_backups(user_id, saved_at desc);
create table if not exists guest_notes(
  user_id int not null references users on delete cascade, guest text not null, helped int not null default 0, at timestamptz not null default now(), primary key(user_id, guest));
create table if not exists sound_marks(
  id text primary key, note text not null default '', marked_at timestamptz not null default now());
create table if not exists kept(key text primary key, value jsonb not null);
`;

/** Ждёт, пока база поднимется, и создаёт таблицы. */
export async function init() {
  for (let i = 0; ; i++) {
    try { await pool.query(SCHEMA_SQL); return; } catch (e) {
      if (i >= 40) throw e;
      if (i % 5 === 0) console.log('жду базу:', (e as Error).message);
      await new Promise(r => setTimeout(r, 1500));
    }
  }
}
const q = async <T extends pg.QueryResultRow>(sql: string, args: unknown[] = []) => (await pool.query<T>(sql, args)).rows;

/** fresh - игрок появился только что. */
export interface User { id: number; login: string; pass_hash: string; fresh?: boolean }
export const loginKey = (l: string) => cleanNick(l).toLowerCase();
export const userByLogin = async (l: string) => l.includes('\0') ? undefined : (await q<User>(`select id, login, pass_hash, created_at > now() - interval '10 minutes' as fresh from users where login_key = $1`, [loginKey(l)]))[0];
export const addUser = async (l: string, hash: string) =>
  (await q<User>('insert into users(login, login_key, pass_hash) values($1, $2, $3) on conflict do nothing returning id, login, pass_hash', [cleanNick(l), loginKey(l), hash]))[0];
/** Новый пароль. Войти заново придётся везде, кроме сессии keep. */
export const setPassword = async (id: number, hash: string, keep: Buffer | null = null) => { await q('update users set pass_hash = $2 where id = $1', [id, hash]); await q('delete from sessions where user_id = $1 and token_hash is distinct from $2', [id, keep]); };
/** Новое имя. false - оно уже занято. Заглушённые и записки хозяевам хранятся по имени, поэтому переходят на новое. */
export async function rename(id: number, from: string, to: string): Promise<boolean> {
  try { await q('update users set login = $2, login_key = $3 where id = $1', [id, to, loginKey(to)]); } catch (e) { if ((e as { code?: string }).code === '23505') return false; throw e; }
  await q(`update farms set state = jsonb_set(state, '{opts,mute}', (select jsonb_agg(case when m = to_jsonb($1::text) then to_jsonb($2::text) else m end) from jsonb_array_elements(state->'opts'->'mute') m))
    where jsonb_typeof(state->'opts'->'mute') = 'array' and state->'opts'->'mute' ? $1::text`, [from, to]);
  await q('update guest_notes set guest = $2 where guest = $1', [from, to]);
  return true;
}
export const users = () => q<{ login: string; created_at: Date; saved_at: Date | null; archived_at: Date | null; level: number | null }>(
  `select login, created_at, saved_at, archived_at, (state->>'level')::int as level from users left join farms on user_id = id order by id`);

export const addSession = (h: Buffer, user: number, until: Date) => q('insert into sessions values($1, $2, $3)', [h, user, until]);
export const session = async (h: Buffer) => (await q<{ user_id: number; login: string; expires_at: Date }>(
  'select user_id, login, expires_at from sessions join users on users.id = user_id where token_hash = $1 and expires_at > now()', [h]))[0];
export const prolong = (h: Buffer, until: Date) => q('update sessions set expires_at = $2 where token_hash = $1', [h, until]);
export const dropSession = (h: Buffer) => q('delete from sessions where token_hash = $1', [h]);

/** Помощь гостя, о которой открытая вкладка хозяина ещё не знает. since - до какого момента ферма выросла перед ней. */
export interface Aided { who: string; act: string; x: number; y: number; since: number }
export interface FarmRow { state: Save; version: number; lease: string | null; aids: Aided[]; saved_at: Date; archived_at: Date | null }
export const farm = async (user: number) => (await q<FarmRow>('select state, version, lease, aids, saved_at, archived_at from farms where user_id = $1', [user]))[0];
export const createFarm = (user: number, state: Save) => q('insert into farms(user_id, state) values($1, $2) on conflict do nothing', [user, JSON.stringify(state)]);
/** Вкладка получает ферму целиком, вся помощь гостей в ней уже есть. Хозяин вернулся, значит, ферма больше не в архиве. */
export const setLease = (user: number, lease: string) => q(`update farms set lease = $2, aids = '[]', archived_at = null where user_id = $1`, [user, lease]);
/** Хозяин не заходил ARCHIVE дней: ферма уходит в архив, и другие игроки её не видят. Ничего не стирается: вернётся хозяин, вернётся и ферма. */
export const ARCHIVE = 7;
export const archive = async () => (await q(`update farms set archived_at = now() where archived_at is null and saved_at < now() - make_interval(days => $1) returning user_id`, [ARCHIVE])).length;

/** Записывает ферму, только если её никто не изменил и устройство всё ещё главное. Возвращает новую версию или null. keep - вкладка о помощи гостей так и не узнала. */
export async function saveFarm(user: number, state: Save, lease: string, version: number, keep = false): Promise<number | null> {
  const r = await q<{ version: number }>(`update farms set state = $2, version = version + 1, saved_at = now(), archived_at = null, aids = case when $5 then aids else '[]' end where user_id = $1 and lease = $3 and version = $4 returning version`, [user, JSON.stringify(state), lease, version, keep]);
  return r[0]?.version ?? null;
}

/** Гость помог, пока хозяина нет в игре. Если ферму успели сохранить, ничего не меняет. */
export async function patchFarm(user: number, state: Save, version: number, aid: Aided): Promise<boolean> {
  return (await q(`update farms set state = $2, version = version + 1, aids = case when jsonb_array_length(aids) < 200 then aids || $4::jsonb else aids end where user_id = $1 and version = $3 returning version`, [user, JSON.stringify(state), version, JSON.stringify([aid])])).length > 0;
}

/** Игроки, которые пускают гостей: сначала те, кто играл недавно. */
export const players = () => q<{ id: number; login: string; level: number | null; look: unknown; saved_at: Date }>(
  `select id, login, (state->>'level')::numeric::int as level, state->'look' as look, saved_at from users join farms on user_id = id
   where archived_at is null and coalesce(state->'opts'->>'guests', 'true') <> 'false' order by saved_at desc limit 81`);
/** Записка хозяину: кто заходил без него и сколько раз помог. Хозяин увидит её, когда откроет ферму. */
export const note = (user: number, guest: string, helped: number) => q('insert into guest_notes(user_id, guest, helped) values($1, $2, $3) on conflict (user_id, guest) do update set helped = guest_notes.helped + excluded.helped, at = now()', [user, guest, helped]);
export const takeNotes = (user: number) => q<{ guest: string; helped: number }>('delete from guest_notes where user_id = $1 returning guest, helped', [user]);

/** Последние сообщения чата, старые впереди. */
export const said = async (n: number) => (await q<Say>('select c.id, u.login as who, c.text, extract(epoch from c.at)::float8 as at from chat c join users u on u.id = c.user_id order by c.id desc limit $1', [n])).reverse();
/** Номера для будущих сообщений: их берут заранее, чтобы слова уходили игрокам, не дожидаясь базы. */
export const chatIds = async (n: number) => (await q<{ id: number }>(`select nextval('chat_id_seq')::int as id from generate_series(1, $1)`, [n])).map(r => r.id);
export async function say(id: number, user: number, text: string, at: number) {
  await q('insert into chat(id, user_id, text, at) values($1, $2, $3, to_timestamp($4))', [id, user, text, at]);
  if (id % 50 === 0) await q('delete from chat where id <= $1', [id - 1000]);
}

/** Кладёт нынешнюю ферму в снимки, если последний снимок старше часа (или force), и убирает лишние. */
export async function backup(user: number, force = false) {
  await q(`insert into farm_backups(user_id, saved_at, state) select user_id, saved_at, state from farms f where user_id = $1
    and ($2 or not exists(select 1 from farm_backups b where b.user_id = f.user_id and b.saved_at > now() - interval '1 hour'))`, [user, force]);
  // последние 12 часовых снимков и по одному за каждый из последних 14 дней
  await q(`delete from farm_backups where user_id = $1 and id not in (select id from farm_backups where user_id = $1 order by saved_at desc limit 12)
    and id not in (select distinct on (saved_at::date) id from farm_backups where user_id = $1 and saved_at > now() - interval '14 days' order by saved_at::date, saved_at desc)`, [user]);
}
export const backups = (user: number) => q<{ id: string; saved_at: Date; level: number; gold: number }>(
  `select id, saved_at, (state->>'level')::int as level, (state->>'gold')::numeric::int as gold from farm_backups where user_id = $1 order by saved_at desc`, [user]);
export const backupState = async (user: number, id: string) => (await q<{ state: Save }>('select state from farm_backups where user_id = $1 and id = $2', [user, id]))[0]?.state;
/** Заменяет ферму целиком. Прежняя уходит в снимки, открытые вкладки увидят, что версия изменилась. */
export async function replaceFarm(user: number, state: Save) {
  await backup(user, true);
  await q(`insert into farms(user_id, state) values($1, $2) on conflict (user_id) do update set state = excluded.state, version = farms.version + 1, saved_at = now(), lease = null, aids = '[]', archived_at = null`, [user, JSON.stringify(state)]);
}

/** Откладывает на время перезапуска то, что живёт в памяти. Забрать это можно один раз. */
export const keep = (key: string, value: unknown) => q('insert into kept values($1, $2) on conflict (key) do update set value = excluded.value', [key, JSON.stringify(value)]);
export const kept = async (key: string) => (await q<{ value: unknown }>('select value from kept where key = $1', [key]))[0]?.value;

export const marks = () => q<{ id: string; note: string }>('select id, note from sound_marks order by id');
export const mark = (id: string, note: string) => q('insert into sound_marks(id, note) values($1, $2) on conflict (id) do update set note = excluded.note, marked_at = now()', [id, note]);
export const unmark = (id: string) => q('delete from sound_marks where id = $1', [id]);
