#!/usr/bin/env bash
# «Любимая ферма» на своём сервере: поставить, обновить, перезапустить. Нужны только bash и Docker.
#
#   bash ferma.sh                  скачать последнюю версию с GitHub и запустить или перезапустить игру
#   bash ferma.sh ferma.site.ru    то же и открыть игру по https на этом домене
#   bash ferma.sh http             вернуться с домена на обычный адрес с портом
#   bash ferma.sh ferma.dump       вернуть фермы из копии базы
#
# Игра ложится в папку HappyFarming рядом с этим файлом. Перед каждым обновлением туда же, в папку «копии», сохраняется база.
# Сами фермы живут внутри Docker, в томе ferma_db: обновление и даже удаление папки их не трогают.
set -Eeuo pipefail

REPO="${FERMA_REPO:-https://github.com/evgcrvsed/HappyFarming.git}"
BRANCH="${FERMA_BRANCH:-main}"
unset PORT DOMAIN HTTPS DB_PASSWORD COMPOSE_PROJECT_NAME        # настройки берём только из web/.env: переменные сервера с такими именами их подменяли бы

# печать не должна останавливать работу: окно могли закрыть, а игру надо доделать
say()  { printf '\033[1;32m%s\033[0m\n' "$*" 2>/dev/null || true; }
warn() { printf '\033[1;33m%s\033[0m\n' "$*" 2>/dev/null || true; }
note() { printf '%s\n' "$*" 2>/dev/null || true; }
fail() { printf '\n\033[1;31m%s\033[0m\n' "$*" >&2 2>/dev/null || true; exit 1; }
quiet() { "$@" >"$log" 2>&1 || { tail -n 30 "$log" || true; return 1; }; }                                                # подробности показываем, только если что-то не вышло
retry() {                                                      # три попытки, а если первая и так тянулась долго, то одна
  local i t=$SECONDS
  for i in 1 2 3; do
    "$@" >"$log" 2>&1 && return 0
    [ "$i" != 3 ] && [ $((SECONDS - t)) -lt 90 ] || break
    sleep $((i * 4))
  done
  tail -n 5 "$log" || true; return 1
}
ask() {                                                        # спросить можно, только если за терминалом кто-то есть
  local a=""; [ -r /dev/tty ] && { printf '%s (да/нет) ' "$1" >/dev/tty; read -r a </dev/tty; } 2>/dev/null || true
  case "$a" in y*|Y*|д*|Д*) return 0;; *) return 1;; esac
}
root() { if [ "$(id -u)" = 0 ]; then "$@"; else sudo "$@"; fi; }

# ------------------------------------------------------------ Docker
page() {                                                       # на голом сервере бывает только wget, а бывает, что нет ничего
  if ! command -v curl >/dev/null && ! command -v wget >/dev/null; then root apt-get update -qq >/dev/null 2>&1 || true; root apt-get install -y -qq curl >/dev/null 2>&1 || true; fi
  if command -v curl >/dev/null; then curl -fsSL "$1"; else wget -qO- "$1"; fi
}
find_docker() {
  if ! command -v docker >/dev/null; then
    ask "Docker не установлен. Поставить его официальным скриптом get.docker.com?" || fail "Сначала поставьте Docker: https://docs.docker.com/engine/install"
    page https://get.docker.com | root sh || fail "Docker не поставился. Посмотрите сообщения выше."
  fi
  D=(docker)
  docker info >/dev/null 2>&1 && return
  if [ "$(id -u)" != 0 ] && command -v sudo >/dev/null; then D=(sudo docker); sudo docker info >/dev/null 2>&1 && return; fi
  if command -v systemctl >/dev/null; then root systemctl enable --now docker >/dev/null 2>&1 || true; sleep 3; fi
  "${D[@]}" info >/dev/null 2>&1 || fail "Docker не отвечает. Проверьте: sudo systemctl status docker"
}
find_compose() {                                               # Docker из пакетов Ubuntu и Debian приходит без compose
  "${D[@]}" compose version >/dev/null 2>&1 && return
  if command -v apt-get >/dev/null && ask "К Docker нужен docker compose, а его нет. Поставить?"; then
    root apt-get update -qq >/dev/null 2>&1 || true
    quiet root apt-get install -y docker-compose-v2 || quiet root apt-get install -y docker-compose-plugin || true
  fi
  "${D[@]}" compose version >/dev/null 2>&1 || fail "Нет docker compose. Поставьте его: https://docs.docker.com/compose/install/linux"
}
compose() {
  local more=(); [ -n "$(get DOMAIN)" ] && more=(--profile https)
  "${D[@]}" compose -f "$dir/web/compose.server.yaml" ${more[@]+"${more[@]}"} "$@"
}

# ------------------------------------------------------------ настройки в web/.env: их обновление не трогает
get() { [ -f "$dir/web/.env" ] && sed -n "s/^$1=//p" "$dir/web/.env" | tail -n 1 | tr -d '\r"' || true; }
put() {
  local f="$dir/web/.env"; touch "$f"
  { grep -v "^$1=" "$f" || true; [ -z "$2" ] || echo "$1=$2"; } >"$f.new" 2>/dev/null && mv "$f.new" "$f" || { rm -f "$f.new"; fail "Не могу записать настройки в $f. $(why)"; }
}

# ------------------------------------------------------------ скачать игру
g() {                                                          # git с сервера, а если его нет, то из маленького контейнера
  local o=(-c safe.directory='*' -c http.lowSpeedLimit=1000 -c http.lowSpeedTime=60)                              # замолчавшее соединение рвём через минуту: сам git ждёт вечно
  if command -v git >/dev/null; then GIT_TERMINAL_PROMPT=0 git "${o[@]}" "$@"
  else "${D[@]}" run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -e GIT_TERMINAL_PROMPT=0 -v "$(dirname "$dir"):$(dirname "$dir")" -w "$(dirname "$dir")" alpine/git "${o[@]}" "$@"; fi
}
r() { g -C "$dir" --git-dir=.git "$@"; }                       # только эта папка: без --git-dir при сломанном .git git берётся за чужой репозиторий вокруг
why() {                                                        # почему не вышло записать или скачать: чаще всего кончилось место
  local free; free="$(df -Pk "$here" 2>/dev/null | awk 'NR == 2 { print int($4 / 1024) }')"
  if [ "${free:-9999}" -lt 500 ]; then echo "На диске сервера осталось $free МБ, а нужно хотя бы 500. Освободите место и запустите скрипт ещё раз."
  else echo "Проверьте интернет на сервере и запустите скрипт ещё раз."; fi
}
clone() { rm -rf "$dir.new"; g clone --quiet --depth 1 --branch "$BRANCH" "$REPO" "$dir.new"; }
unpack() {
  if ! r diff --quiet HEAD 2>/dev/null; then                   # кто-то правил файлы игры: правки не выбрасываем, а откладываем
    quiet r -c user.name=ferma -c user.email=ferma@localhost stash push --quiet -m "до обновления $(date '+%F %T')" || return 1
    warn "Файлы игры были изменены. Изменения отложены, вернуть их: git -C \"$dir\" stash pop"
  fi
  quiet r reset --quiet --hard FETCH_HEAD
}
download() {
  old=""
  if [ -d "$dir/.git" ]; then
    find "$dir/.git" -name '*.lock' -type f -delete 2>/dev/null || true                                            # остались от прерванного запуска: с ними git отказывается работать
    old="$(r rev-parse -q --verify refs/ferma/good 2>/dev/null || r rev-parse -q --verify HEAD 2>/dev/null || true)"   # к чему возвращаться: последняя версия, которая точно работала
    if retry r fetch --quiet --depth 1 "$REPO" "$BRANCH" && unpack; then return; fi
  fi
  if ! retry clone; then
    rm -rf "$dir.new"
    [ -n "$old" ] && [ -f "$dir/web/compose.server.yaml" ] || fail "Не получилось скачать игру с GitHub. $(why)"
    warn "Не получилось скачать новую версию с GitHub, запускаю ту, что уже стоит. $(why)"; return
  fi
  if [ -e "$dir" ]; then                                       # прежняя папка сломана: берём из неё настройки и копии, остальное оставляем рядом
    [ ! -f "$dir/web/.env" ] || cp -p "$dir/web/.env" "$dir.new/web/.env"
    [ ! -d "$dir/копии" ] || cp -Rp "$dir/копии" "$dir.new/копии"
    local aside; aside="$dir.прежняя-$(date +%F-%H%M%S)"; mv "$dir" "$aside"; warn "Прежняя папка игры лежит в $aside"
  fi
  mv "$dir.new" "$dir"
  if [ -n "$old" ]; then r fetch --quiet --depth 1 "$aside" "$old:refs/ferma/good" >/dev/null 2>&1 || old=""; fi
}

# ------------------------------------------------------------ база
wait_db() { local i; for i in $(seq 60); do compose exec -T db pg_isready -q -h 127.0.0.1 -U ferma -d ferma </dev/null >/dev/null 2>&1 && return 0; [ "$i" -gt "${1:-60}" ] && break; sleep 1; done; return 1; }
backup() {
  copy=""
  if ! wait_db 1; then                                         # база остановлена: поднимаем, иначе обновление пройдёт без копии
    "${D[@]}" volume inspect ferma_db >/dev/null 2>&1 || return 0                                                  # первая установка, ферм ещё нет
    quiet compose rm -sf db app || true
    if ! { quiet compose up -d db && wait_db; }; then warn "База не запускается, поэтому копию ферм снять не вышло."; return 0; fi
  fi
  mkdir -p "$dir/копии"
  local f; f="$dir/копии/ferma-$(date +%F-%H%M%S).dump"
  if ! compose exec -T db pg_dump -U ferma -Fc ferma >"$f.part" </dev/null || [ ! -s "$f.part" ]; then rm -f "$f.part"; fail "Не получилось сохранить копию базы, поэтому дальше не иду. Хватает ли места на диске? Проверьте: df -h"; fi
  mv "$f.part" "$f"; copy="$f"; say "Копия ферм: $f"
  [ ! -f "$arg" ] || return 0                                  # сейчас будем возвращать фермы из файла: он сам может быть самой старой копией, поэтому ничего не стираем
  rm -f "$dir/копии/"*.part                                    # храним десять последних и ещё по первой копии за каждый из 14 последних дней с обновлениями
  (cd "$dir/копии" && ls | grep -E '^ferma-[0-9]{4}(-[0-9]{2}){2}-[0-9]{6}\.dump$' | sort | awk '{ d = substr($0, 7, 10); f[NR] = $0; if (!(d in was)) { was[d]; first[NR] = ++days } }
    END { for (i = 1; i <= NR - 10; i++) if (!first[i] || first[i] <= days - 14) print f[i] }' | while IFS= read -r f; do rm -f "$f"; done) || true
}
restore() {
  quiet compose up -d db && wait_db || fail "База не запускается, поэтому ничего не меняю."
  if [ "$(compose exec -T db psql -U ferma -d ferma -Atc 'select count(*) from users' 2>/dev/null </dev/null || echo 0)" -gt 0 ]; then
    ask "На сервере уже есть фермы. Заменить их фермами из файла? Нынешние сохранены в папке «копии»." || fail "Ничего не меняю."
  fi
  quiet compose stop app || true
  # файл разворачиваем в отдельную базу и только потом меняем их местами: испорченный файл не навредит, а новые таблицы игры не помешают
  if ! compose exec -T db sh -c 'dropdb -U ferma --if-exists ferma_new && createdb -U ferma ferma_new && pg_restore -U ferma -d ferma_new --no-owner --exit-on-error' <"$1" >"$log" 2>&1 \
  || ! compose exec -T db psql -q -U ferma -d postgres -v ON_ERROR_STOP=1 -c 'drop database if exists ferma_old' -c 'alter database ferma rename to ferma_old; alter database ferma_new rename to ferma' -c 'drop database ferma_old' </dev/null >"$log" 2>&1; then
    tail -n 5 "$log" || true; quiet compose start app || true
    fail "Файл с копией испорчен или сохранён не до конца, фермы из него не восстановились. На сервере всё осталось как было."
  fi
  say "Фермы из файла на месте."
}

# ------------------------------------------------------------ запуск
busy() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }
choose_port() {
  [ -z "$(get PORT)" ] || return 0
  local p; p="$(compose port app 8080 2>/dev/null | sed 's/.*://' || true)"                                     # игра уже работает: адрес не меняем
  if [ -z "$p" ]; then for p in $(seq 8080 8180); do busy "$p" || break; done; fi
  put PORT "$p"
}
healthy() {
  local i s; for i in $(seq 60); do
    s="$("${D[@]}" inspect -f '{{.State.Health.Status}} {{.RestartCount}}' "$(compose ps -qa app 2>/dev/null)" 2>/dev/null || true)"
    case "$s" in "healthy "*) return 0;; ""|*" "[0-4]) ;; *) return 1;; esac                                       # упала пять раз подряд: ждать больше нечего
    sleep 2
  done; return 1
}
version() { r rev-parse --short=12 HEAD; }
start() {
  local i p now; now="ferma-app:$(version)"
  if ! "${D[@]}" image inspect "$now" >/dev/null 2>&1; then    # собранную версию второй раз не собираем: перезапуск и возврат прежней не зависят от интернета
    say "Собираю игру. Первый раз это минута или две, потом быстрее…"
    quiet compose build && "${D[@]}" tag ferma-app "$now" || return 1
  fi
  "${D[@]}" tag "$now" ferma-app || return 1
  say "Перезапускаю…"
  for i in $(seq 20); do
    quiet compose rm -sf db app || true                        # всегда с чистого места: прерванный перезапуск оставляет полуготовые контейнеры, и следующий о них спотыкается
    if compose up -d --remove-orphans db app >"$log" 2>&1; then healthy; return; fi
    grep -qE "port is already allocated|address already in use" "$log" || { tail -n 30 "$log" || true; return 1; }
    [ $((i % 2)) = 1 ] || { p="$(get PORT)"; p="${p##*:}"; put PORT "$((p + 1))"; warn "Порт $p занят другой программой, беру $((p + 1))."; }      # занят: ждём, потом берём следующий
    sleep 3
  done; return 1
}
address() { ip -4 route get 1.1.1.1 2>/dev/null | sed -n 's/.* src \([0-9.]*\).*/\1/p' | grep . || hostname -I 2>/dev/null | awk '{print $1}' | grep . || echo localhost; }
where() {
  local p d; p="$(get PORT)"; d="$(get DOMAIN)"
  case "$p" in 127.0.0.1:*) if [ -n "$d" ]; then echo "https://$d"; else echo "http://$p (только на самом сервере)"; fi;; *) echo "http://$(address):$p";; esac
}

open_https() {                                                 # домен работает: порт игры закрываем снаружи, чтобы пароли шли только по https
  local i again=(); [ -z "$arg" ] || [ -f "$arg" ] || again=(--force-recreate)                                     # домен назвали заново: пусть сертификат просит сразу, а не после своей паузы
  note "Проверяю https://$(get DOMAIN), первый раз это до полутора минут: нужно получить сертификат…"
  quiet compose up -d ${again[@]+"${again[@]}"} https || return 1
  for i in $(seq 45); do
    if compose exec -T app node -e 'const d = process.argv[1]; require("https").get({ host: "https", servername: d, headers: { host: d }, path: "/healthz", timeout: 5000 }, r => process.exit(r.statusCode === 200 ? 0 : 1)).on("error", () => process.exit(1)).on("timeout", () => process.exit(1))' "$(get DOMAIN)" 2>/dev/null; then
      if [ "$(get PORT)" != "127.0.0.1:$1" ]; then put PORT "127.0.0.1:$1"; quiet compose up -d app; healthy; fi
      return 0
    fi
    sleep 2
  done; return 1
}

main() {
  local self="${BASH_SOURCE[0]:-}" arg="${1:-}" port was plain=""
  log="$(mktemp)"; trap 'rm -f "$log"' EXIT
  trap '' HUP                                                  # закрыли окно или пропала связь с сервером: доделываем без них
  trap 'echo; warn "Остановлено. Фермы целы. Чтобы игра точно работала, запустите скрипт ещё раз."; exit 130' INT TERM
  if [ -f "$self" ]; then here="$(cd "$(dirname "$self")" && pwd)"; else here="$PWD"; fi
  dir="$here/HappyFarming"
  if [ -f "$here/web/compose.server.yaml" ] && [ -d "$here/.git" ]; then dir="$here"; fi                           # скрипт запустили прямо из папки игры
  case "$arg" in http) plain=1; arg="";; http://*|https://*) arg="${arg#*://}"; arg="${arg%%/*}";; esac
  if [ -f "$arg" ]; then
    arg="$(cd "$(dirname "$arg")" && pwd)/$(basename "$arg")"
    [ "$(head -c 5 "$arg" | tr -d '\0')" = PGDMP ] || fail "Файл $arg не похож на копию базы этой игры."
  elif [[ "$arg" == */* || "$arg" == *.dump ]]; then fail "Не вижу файла $arg."
  elif [ -n "$arg" ] && ! [[ "$arg" =~ ^[A-Za-z0-9.-]+\.[A-Za-z][A-Za-z0-9-]+$ ]]; then fail "Не понял «$arg». Можно указать домен, например ferma.site.ru, или файл с копией базы."; fi
  if command -v flock >/dev/null; then exec 9<"$(dirname "$dir")"; flock -n 9 || fail "Скрипт уже работает в другом окне, подождите его."; fi

  find_docker
  find_compose

  if [ -z "${FERMA_FRESH:-}" ]; then
    say "Скачиваю последнюю версию с GitHub…"
    download
    if [ "$dir" != "$here" ] && ! cmp -s "$dir/ferma.sh" "$here/ferma.sh" && bash -n "$dir/ferma.sh" 2>/dev/null; then   # сам скрипт тоже обновляется, но только целый
      cp "$dir/ferma.sh" "$here/ferma.sh.new" && chmod +x "$here/ferma.sh.new" && mv "$here/ferma.sh.new" "$here/ferma.sh"
      rm -f "$log"; FERMA_FRESH="${old:-new}" exec bash "$here/ferma.sh" "$@"
    fi
  else old="${FERMA_FRESH#new}"; fi

  if [ -n "$plain" ]; then quiet compose rm -sf https || true; put DOMAIN ""; port="$(get PORT)"; put PORT "${port##*:}"; fi
  was="$(get DOMAIN)"; [ -z "$arg" ] || [ -f "$arg" ] || put DOMAIN "$arg"
  choose_port
  backup
  if [ -f "$arg" ]; then restore "$arg"; fi
  if ! start; then
    compose logs --tail 25 app 2>/dev/null || true
    if [ -n "$old" ] && [ "$old" != "$(r rev-parse HEAD)" ]; then
      warn "Новая версия не запустилась, возвращаю прежнюю."
      if quiet r reset --quiet --hard "$old" && start; then fail "В новой версии ошибка, поэтому игра снова работает на прежней: $(where)${copy:+
Если с фермами что-то не так, верните их из копии: bash ferma.sh \"$copy\"}"; fi
    fi
    fail "Игра не запустилась и сейчас не работает. Подробности выше. Фермы на месте${copy:+, копия: $copy}"
  fi
  r update-ref refs/ferma/good HEAD || true                    # эта версия точно работает: к ней и вернёмся, если следующая окажется плохой
  "${D[@]}" images ferma-app --format '{{.Tag}}' | grep -vxE "latest|<none>|$(version)" | while read -r i; do "${D[@]}" rmi "ferma-app:$i"; done >/dev/null 2>&1 || true
  "${D[@]}" image prune -f --filter label=app=ferma >/dev/null 2>&1 || true                                      # прежние сборки игры место не занимают

  port="$(get PORT)"; port="${port##*:}"
  note; say "Готово! Версия от $(r log -1 --format=%cd --date=format:'%d.%m.%Y %H:%M')"
  if [ -n "$(get DOMAIN)" ]; then
    if open_https "$port"; then say "Игра открыта: https://$(get DOMAIN)"; return; fi
    warn "Адрес https://$(get DOMAIN) пока не отвечает. Домен должен указывать на этот сервер, а порты 80 и 443 быть открыты и не заняты. Поправьте и запустите: bash ferma.sh $(get DOMAIN)"
    if [ "$(get PORT)" != "$port" ]; then put PORT "$port"; quiet compose up -d app || true; fi
    if [ -n "$arg" ] && [ ! -f "$arg" ]; then                  # домен указали только что, и он не заработал: не запоминаем, иначе каждый запуск ждал бы его зря
      quiet compose rm -sf https || true; put DOMAIN "$was"; [ -z "$was" ] || quiet compose up -d https || true
    fi
  fi
  say "Игра открыта: $(where)"
  case "$(get PORT)" in 127.0.0.1:*) return;; esac
  note "Не открывается снаружи? Разрешите порт $port в панели хостинга."
  [ -n "$(get DOMAIN)" ] || note "По http пароли идут без шифрования. Есть домен? Включите https: bash ferma.sh ваш-домен.ru"
}
main "$@"; exit
