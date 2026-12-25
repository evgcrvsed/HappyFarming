#!/usr/bin/env bash
# «Любимая ферма» на своём сервере: поставить, обновить, перезапустить. Нужны только bash и Docker.
#
#   bash ferma.sh                  скачать последнюю версию с GitHub и запустить или перезапустить игру
#   bash ferma.sh ferma.site.ru    то же и открыть игру по https на этом домене
#   bash ferma.sh http             вернуться с домена на обычный адрес с портом
#   bash ferma.sh ferma.dump       вернуть фермы из копии базы
#
# Игра ложится в папку HappyFarming рядом с этим файлом. Перед каждым обновлением туда же, в папку backups, сохраняется база.
# Сами фермы живут внутри Docker, в томе ferma_db: обновление и даже удаление папки их не трогают.
[ -n "${BASH_VERSION:-}" ] || exec bash "$0" "$@"                 # запустили как sh ferma.sh
set -Eeuo pipefail

REPO="${FERMA_REPO:-https://github.com/evgcrvsed/HappyFarming.git}"
BRANCH="${FERMA_BRANCH:-main}"
unset PORT DOMAIN HTTPS DB_PASSWORD COMPOSE_PROJECT_NAME COMPOSE_FILE COMPOSE_PROFILES        # настройки берём только из файла .env: переменные сервера с такими именами их подменяли бы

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
install_docker() {                                             # ставит docker, compose и всё нужное. Новый сервер первые минуты занят своими обновлениями, тогда ждём
  local i; for i in $(seq 15); do
    page https://get.docker.com | root env LC_ALL=C sh 2>&1 | tee "$log" && return
    grep -q "Could not get lock" "$log" || return 1
    warn "Сервер сейчас сам ставит обновления, на новом сервере это обычное дело. Подожду минуту и повторю…"; sleep 60
  done; return 1
}
find_docker() {
  if ! command -v docker >/dev/null; then
    ask "Docker не установлен. Поставить его официальным скриптом get.docker.com?" || fail "Без Docker игра не запустится. Запустите скрипт прямо в консоли сервера и ответьте «да», он поставит Docker сам."
    install_docker || fail "Docker не поставился. Посмотрите сообщения выше."
  fi
  D=(docker)
  docker info >/dev/null 2>&1 && return
  if [ "$(id -u)" != 0 ]; then
    sudo true || fail "Нужны права администратора: войдите на сервер как root или запустите sudo bash ferma.sh"
    D=(sudo docker); sudo docker info >/dev/null 2>&1 && return
  fi
  if command -v systemctl >/dev/null; then root systemctl enable --now docker >/dev/null 2>&1 || true; sleep 3; fi
  "${D[@]}" info >/dev/null 2>&1 || fail "Docker не отвечает. Проверьте: sudo systemctl status docker"
}
find_compose() {                                               # Docker из пакетов Ubuntu и Debian приходит без compose
  "${D[@]}" compose version >/dev/null 2>&1 && return
  if ask "К Docker нужен docker compose, а его нет. Поставить?"; then
    { root apt-get update -qq; root apt-get install -y docker-compose-v2 || root apt-get install -y docker-compose-plugin; } >"$log" 2>&1 \
    || install_docker || true                                  # в Debian такого пакета нет: официальный установщик ставит свежий Docker вместо старого, контейнеры и тома остаются
  fi
  "${D[@]}" compose version >/dev/null 2>&1 || fail "Нет docker compose. Поставьте его: https://docs.docker.com/compose/install/linux"
}
compose() {
  local more=(); [ -n "$(get DOMAIN)" ] && more=(--profile https)
  "${D[@]}" compose -f "$(base)/compose.server.yaml" ${more[@]+"${more[@]}"} "$@"
}

# ------------------------------------------------------------ где что лежит
base() { if [ ! -f "$dir/compose.server.yaml" ] && [ -f "$dir/web/compose.server.yaml" ]; then echo "$dir/web"; else echo "$dir"; fi; }      # в прежних версиях игра лежала в папке web
settle() {                                                     # настройки всегда лежат рядом с compose.server.yaml: сменилась раскладка папок, переезжают и они
  local b f; b="$(base)"
  for f in "$dir/.env" "$dir/web/.env"; do [ "$f" = "$b/.env" ] || [ ! -f "$f" ] || [ -f "$b/.env" ] || mv "$f" "$b/.env" || fail "Не могу перенести настройки $f. $(why)"; done
  if [ -d "$dir/копии" ]; then                                 # так папка с копиями базы называлась раньше
    mkdir -p "$dir/backups"; for f in "$dir/копии"/*; do [ ! -e "$f" ] || [ -e "$dir/backups/${f##*/}" ] || mv "$f" "$dir/backups/" || true; done
    rmdir "$dir/копии" 2>/dev/null || true
    case "$arg" in "$dir/копии/"*) [ -f "$arg" ] || arg="$dir/backups/${arg##*/}";; esac
  fi
  rmdir "$dir/web" 2>/dev/null || true
  [ ! -f "$b/.env" ] || sed -i "1s/^$(printf '\357\273\277')//; s/$(printf '\r')\$//" "$b/.env" 2>/dev/null || true       # .env правили в Windows: метка в начале и чужие концы строк здесь мешают
}

# ------------------------------------------------------------ настройки в .env: их обновление не трогает
get() {                                                        # строки правят и руками: пробелы вокруг =, кавычки и пояснение после # понимаем так же, как docker compose
  local f; f="$(base)/.env"; [ -f "$f" ] || return 0
  sed -n "s/^[[:space:]]*$1[[:space:]]*=[[:space:]]*//p" "$f" | tail -n 1 | sed 's/[[:space:]]#.*//; s/[[:space:]]*$//' | tr -d "\r\"'"
}
put() {
  local f; f="$(base)/.env"; touch "$f"
  { grep -v "^[[:space:]]*$1[[:space:]]*=" "$f" || true; [ -z "$2" ] || echo "$1=$2"; } >"$f.new" 2>/dev/null && mv "$f.new" "$f" || { rm -f "$f.new"; fail "Не могу записать настройки в $f. $(why)"; }
  [ "$1" != DOMAIN ] || put COMPOSE_PROFILES "${2:+https}"     # вместе с доменом включается и контейнер https
}

# ------------------------------------------------------------ скачать игру
g() {                                                          # git с сервера, а если его нет, то из маленького контейнера
  # замолчавшее соединение рвём через минуту: сам git ждёт вечно. Уборку git делает сразу, а не в фоне: фоновая держит замок скрипта
  local o=(-c safe.directory='*' -c http.lowSpeedLimit=1000 -c http.lowSpeedTime=60 -c maintenance.autoDetach=false -c gc.autoDetach=false)
  if command -v git >/dev/null; then GIT_TERMINAL_PROMPT=0 git "${o[@]}" "$@"
  else "${D[@]}" run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -e GIT_TERMINAL_PROMPT=0 -v "$(dirname "$dir"):$(dirname "$dir")" -w "$(dirname "$dir")" alpine/git "${o[@]}" "$@"; fi
}
r() { g -C "$dir" --git-dir=.git "$@"; }                       # только эта папка: без --git-dir при сломанном .git git берётся за чужой репозиторий вокруг
why() {                                                        # почему не вышло записать или скачать: чаще всего кончилось место
  local free; free="$(df -Pk "$here" 2>/dev/null | awk 'NR == 2 { print int($4 / 1024) }')"
  if [ "${free:-9999}" -lt 1000 ]; then echo "На диске сервера осталось $free МБ, а нужно хотя бы 1000. Освободите место и запустите скрипт ещё раз."
  else echo "Проверьте интернет на сервере и запустите скрипт ещё раз."; fi
}
clone() { rm -rf "$dir.new"; g clone --quiet --depth 1 --branch "$BRANCH" "$REPO" "$dir.new"; }
unpack() {
  local half="$dir/.git/ferma-half"                            # остался с прошлого раза: тогда распаковка оборвалась на середине, и отличия в файлах не от человека
  if [ ! -e "$half" ] && ! r diff --quiet HEAD 2>/dev/null; then                                                   # кто-то правил файлы игры: правки не выбрасываем, а откладываем
    quiet r -c user.name=ferma -c user.email=ferma@localhost stash push --quiet -m "до обновления $(date '+%F %T')" || return 1
    warn "Файлы игры были изменены. Изменения отложены, вернуть их: git -C \"$dir\" stash pop"
  fi
  # свой файл хозяина с таким же именем, как у нового файла игры, не затираем, а оставляем рядом
  r ls-files -o --exclude-standard -z 2>/dev/null | while IFS= read -r -d '' f; do
    if r cat-file -e "FETCH_HEAD:$f" 2>/dev/null; then mv "$dir/$f" "$dir/$f.мой" && warn "Ваш файл $f теперь называется $f.мой: под прежним именем пришёл файл игры"; fi
  done || true
  : >"$half"; quiet r reset --quiet --hard FETCH_HEAD && rm -f "$half"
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
    [ -n "$old" ] && [ -f "$(base)/compose.server.yaml" ] || fail "Не получилось скачать игру с GitHub. $(why)"
    warn "Не получилось скачать новую версию с GitHub, запускаю ту, что уже стоит. $(why)"; return
  fi
  if [ -e "$dir" ]; then                                       # прежняя папка сломана: берём из неё настройки и копии, остальное оставляем рядом
    local k; for k in .env web/.env; do [ ! -f "$dir/$k" ] || { mkdir -p "$(dirname "$dir.new/$k")"; cp -p "$dir/$k" "$dir.new/$k"; }; done
    for k in backups копии; do [ ! -d "$dir/$k" ] || cp -Rp "$dir/$k" "$dir.new/$k"; done
    local aside; aside="$dir.прежняя-$(date +%F-%H%M%S)"; mv "$dir" "$aside"; warn "Прежняя папка игры лежит в $aside"
  fi
  mv "$dir.new" "$dir"
  if [ -n "$old" ]; then r fetch --quiet --depth 1 "$aside" "$old:refs/ferma/good" >/dev/null 2>&1 || old=""; fi
}

# ------------------------------------------------------------ база
wait_db() { local i; for i in $(seq 60); do compose exec -T db pg_isready -q -h 127.0.0.1 -U ferma -d ferma </dev/null >/dev/null 2>&1 && return 0; [ "$i" -gt "${1:-60}" ] && break; sleep 1; done; return 1; }
db_up() {                                                      # поднимаем базу, даже если всё было остановлено
  wait_db 1 && return 0
  quiet compose rm -sf db app || true
  quiet compose up -d db && wait_db
}
backup() {                                                     # игра уже остановлена, поэтому в копию попадает всё до последней минуты
  mkdir -p "$dir/backups"
  local f; f="$dir/backups/ferma-$(date +%F-%H%M%S).dump"
  if ! compose exec -T db pg_dump -U ferma -Fc ferma >"$f.part" </dev/null || [ ! -s "$f.part" ]; then
    rm -f "$f.part"; quiet compose start app || true; fail "Не получилось сохранить копию базы, поэтому дальше не иду. Хватает ли места на диске? Проверьте: df -h"
  fi
  mv "$f.part" "$f"; copy="$f"; say "Копия ферм: $f"
  [ ! -f "$arg" ] || return 0                                  # сейчас будем возвращать фермы из файла: он сам может быть самой старой копией, поэтому ничего не стираем
  rm -f "$dir/backups/"*.part                                    # храним десять последних и ещё по первой копии за каждый из 14 последних дней с обновлениями
  (cd "$dir/backups" && ls | grep -E '^ferma-[0-9]{4}(-[0-9]{2}){2}-[0-9]{6}\.dump$' | sort | awk '{ d = substr($0, 7, 10); f[NR] = $0; if (!(d in was)) { was[d]; first[NR] = ++days } }
    END { for (i = 1; i <= NR - 10; i++) if (!first[i] || first[i] <= days - 14) print f[i] }' | while IFS= read -r f; do rm -f "$f"; done) || true
}
load() {                                                       # файл разворачиваем в отдельную базу и только потом меняем их местами: испорченный файл не навредит, а новые таблицы игры не помешают
  local sql="psql -q -U ferma -d postgres -v ON_ERROR_STOP=1"
  compose exec -T db sh -c 'dropdb -U ferma --if-exists ferma_new && createdb -U ferma ferma_new && pg_restore -U ferma -d ferma_new --no-owner --exit-on-error' <"$1" >"$log" 2>&1 \
  && compose exec -T db $sql -c 'drop database if exists ferma_old' -c 'alter database ferma rename to ferma_old; alter database ferma_new rename to ferma' -c 'drop database ferma_old' </dev/null >"$log" 2>&1 \
  || { tail -n 5 "$log" || true; compose exec -T db dropdb -U ferma --if-exists ferma_new </dev/null >/dev/null 2>&1 || true; return 1; }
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
room() { local m; m="$(df -Pm "$("${D[@]}" info -f '{{.DockerRootDir}}' 2>/dev/null)" 2>/dev/null | awk 'NR == 2 { print $4 }')"; echo "${m:-9999}"; }      # сколько мегабайт осталось у Docker
tidy() { [ "$(room)" -ge 1000 ] || "${D[@]}" builder prune -f >/dev/null 2>&1 || true; }                                   # мало места: убираем остатки прежних сборок, иначе базе некуда писать и она не запустится
alive() { [ "$("${D[@]}" inspect -f '{{.State.Health.Status}}' "$(compose ps -q app 2>/dev/null)" 2>/dev/null)" = healthy ]; }
version() { r rev-parse --short=12 HEAD; }
lock() { local i; for i in $(seq 90); do ! flock -n 9 || return 0; [ "$i" != 1 ] || note "Скрипт ещё работает в другом окне, жду его…"; sleep 1; done; return 1; }
build() {                                                      # собранную версию второй раз не собираем: перезапуск и возврат прежней не зависят от интернета
  local now; now="ferma-app:$(version)"
  if ! "${D[@]}" image inspect "$now" >/dev/null 2>&1; then
    say "Собираю игру. Первый раз это минута или две, потом быстрее…"
    if ! compose build >"$log" 2>&1; then
      if grep -q "no space left" "$log"; then
        warn "Кончилось место на диске. Убираю остатки прежних сборок и пробую ещё раз…"
        "${D[@]}" builder prune -f >/dev/null 2>&1 || true
        compose build >"$log" 2>&1 && "${D[@]}" tag ferma-app "$now" && return
        "${D[@]}" builder prune -f >/dev/null 2>&1 || true
      fi
      tail -n 30 "$log" || true; return 1
    fi
    "${D[@]}" tag ferma-app "$now" || return 1
  fi
  "${D[@]}" tag "$now" ferma-app
}
start() {
  local i p
  say "Перезапускаю…"
  for i in $(seq 20); do
    quiet compose rm -sf db app || true                        # всегда с чистого места: прерванный перезапуск оставляет полуготовые контейнеры, и следующий о них спотыкается
    if compose up -d --remove-orphans db app >"$log" 2>&1; then healthy; return; fi
    grep -qE "port is already allocated|address already in use" "$log" || { tail -n 30 "$log" || true; return 1; }
    [ $((i % 2)) = 1 ] || { p="$(get PORT)"; p="${p##*:}"; put PORT "$((p + 1))"; warn "Порт $p занят другой программой, беру $((p + 1))."; }      # занят: ждём, потом берём следующий
    sleep 3
  done; return 1
}
undo() {                                                       # прежняя версия и фермы, какими они были перед обновлением: новая могла успеть переделать таблицы
  local from="$copy"; [ ! -f "$arg" ] || from="$arg"           # фермы просили взять из файла: берём их и с прежней версией
  quiet compose rm -sf app || true                             # сначала останавливаем новую версию: она перезапускается по кругу и снова испортила бы вернувшиеся фермы
  quiet r reset --quiet --hard "$old" && settle && build || return 1
  if [ -n "$from" ]; then db_up && load "$from" || warn "Фермы из копии не вернулись. Верните их сами: bash ferma.sh \"$from\""; fi
  start
}
inner() { ip -4 route get 1.1.1.1 2>/dev/null | sed -n 's/.* src \([0-9.]*\).*/\1/p' | grep . || hostname -I 2>/dev/null | awk '{print $1}' | grep . || echo localhost; }
address() {                                                    # у облачного сервера свой адрес внутренний, а внешний знает только сайт снаружи
  case "$(inner)" in 10.*|192.168.*|172.1[6-9].*|172.2?.*|172.3[01].*|100.*|localhost)
    compose exec -T app node -e 'fetch("https://api.ipify.org", { signal: AbortSignal.timeout(5000) }).then(r => r.text()).then(t => { if (!/^[0-9.]+$/.test(t)) throw 0; console.log(t); }).catch(() => process.exit(1))' 2>/dev/null </dev/null && return;; esac
  inner
}
where() {
  local p d; p="$(get PORT)"; d="$(get DOMAIN)"
  case "$p" in 127.0.0.1:*) if [ -n "$d" ]; then echo "https://$d"; else echo "http://$p (только на самом сервере)"; fi;; *) echo "http://$(address):$p";; esac
}

open_https() {                                                 # домен работает: порт игры закрываем снаружи, чтобы пароли шли только по https
  local i again=(); [ -z "$arg" ] || [ -f "$arg" ] || again=(--force-recreate)                                     # домен назвали заново: пусть сертификат просит сразу, а не после своей паузы
  note "Проверяю https://$(get DOMAIN), первый раз это до двух минут: нужно получить сертификат…"
  compose up -d ${again[@]+"${again[@]}"} https >"$log" 2>&1 || return 1
  for i in $(seq 45); do
    if compose exec -T app node -e 'const d = require("url").domainToASCII(process.argv[1]); require("https").get({ host: "https", servername: d, headers: { host: d }, path: "/healthz", timeout: 5000 }, r => process.exit(r.statusCode === 200 ? 0 : 1)).on("error", () => process.exit(1)).on("timeout", () => process.exit(1))' "$(get DOMAIN)" 2>/dev/null; then
      if [ "$(get PORT)" != "127.0.0.1:$1" ]; then put PORT "127.0.0.1:$1"; quiet compose up -d app; healthy; fi
      return 0
    fi
    sleep 2
  done; return 1
}

why_not() {                                                    # почему https не включился, простыми словами
  local ip now; ip="$(address)"
  now="$(compose exec -T app node -e 'require("dns").lookup(require("url").domainToASCII(process.argv[1]), { family: 4 }, (e, a) => console.log(a || ""))' "$(get DOMAIN)" 2>/dev/null || true)"
  if grep -qE "port is already allocated|address already in use" "$log"; then echo "Порт 80 или 443 на этом сервере занят другой программой, освободите его."
  elif [ -z "$now" ]; then echo "У домена ещё нет адреса: там, где вы его покупали, создайте запись A со значением $ip."
  elif [ "$now" != "$ip" ]; then echo "Домен ведёт на $now, а адрес этого сервера $ip: поправьте запись A там, где покупали домен."
  else echo "Домен указан верно, разрешите порты 80 и 443 в панели хостинга."; fi
}

main() {
  local self="${BASH_SOURCE[0]:-}" arg="${1:-}" port was plain="" web=""
  log="$(mktemp)"; trap 'rm -f "$log"' EXIT
  trap '' HUP                                                  # закрыли окно или пропала связь с сервером: доделываем без них
  exec 8>&1; trap '{ echo; warn "Остановлено. Фермы целы. Чтобы игра точно работала, запустите скрипт ещё раз."; } >&8; exit 130' INT TERM
  if [ -f "$self" ]; then here="$(cd "$(dirname "$self")" && pwd)"; else here="$PWD"; fi
  dir="$here/HappyFarming"
  if [ -d "$here/.git" ] && { [ -f "$here/compose.server.yaml" ] || [ -f "$here/web/compose.server.yaml" ]; }; then dir="$here"; fi      # скрипт запустили прямо из папки игры
  case "$arg" in http) plain=1; arg="";; http://*|https://*) arg="${arg#*://}"; arg="${arg%%/*}";; esac
  if [ -f "$arg" ]; then
    arg="$(cd "$(dirname "$arg")" && pwd)/$(basename "$arg")"
    [ "$(head -c 5 "$arg" | tr -d '\0')" = PGDMP ] || fail "Файл $arg не похож на копию базы этой игры."
  elif [[ "$arg" == */* || "$arg" == *.dump ]]; then fail "Не вижу файла $arg."
  elif [ -n "$arg" ] && ! [[ "$arg" =~ ^[^[:space:]:@]+\.[^[:space:]:@.0-9][^[:space:]:@.]+$ ]]; then fail "Не понял «$arg». Можно указать домен, например ferma.site.ru, или файл с копией базы."; fi
  if command -v flock >/dev/null; then exec 9<"$(dirname "$dir")"; lock || fail "Скрипт всё ещё работает в другом окне. Запустите его, когда тот закончит."; fi

  find_docker
  find_compose

  if [ -z "${FERMA_FRESH:-}" ]; then
    if [ -d "$dir/.git" ]; then say "Скачиваю последнюю версию с GitHub…"; else say "Скачиваю игру с GitHub, это около 200 МБ…"; fi
    download
    if [ "$dir" != "$here" ] && ! cmp -s "$dir/ferma.sh" "$here/ferma.sh" && bash -n "$dir/ferma.sh" 2>/dev/null; then   # сам скрипт тоже обновляется, но только целый
      cp "$dir/ferma.sh" "$here/ferma.sh.new" && chmod +x "$here/ferma.sh.new" && mv "$here/ferma.sh.new" "$here/ferma.sh"
      rm -f "$log"; FERMA_FRESH="${old:-new}" exec bash "$here/ferma.sh" "$@"
    fi
  else old="${FERMA_FRESH#new}"; fi
  settle

  if [ -n "$plain" ]; then quiet compose rm -sf https || true; put DOMAIN ""; port="$(get PORT)"; put PORT "${port##*:}"; fi
  was="$(get DOMAIN)"
  if [ -n "$arg" ] && [ ! -f "$arg" ]; then
    put DOMAIN "$arg"; port="$(get PORT)"; port="${port##*:}"
    if [ "$port" = 80 ] || [ "$port" = 443 ]; then web="$port"; put PORT 8080; elif [ "$arg" != "$was" ]; then put PORT "$port"; fi      # пока новый домен не заработал, игра открыта по порту. Порты 80 и 443 нужны самому https
  fi
  choose_port; tidy
  put COMPOSE_FILE compose.server.yaml; put COMPOSE_PROFILES "$([ -z "$(get DOMAIN)" ] || echo https)"        # чтобы и простые команды docker compose в этой папке брали вариант для сервера
  local farms=""                                               # пусто: первая установка, ферм ещё нет
  if "${D[@]}" volume inspect ferma_db >/dev/null 2>&1; then
    if db_up; then farms="$(compose exec -T db psql -U ferma -d ferma -Atc 'select count(*) from users' 2>/dev/null </dev/null || echo 0)"
    else warn "База не запускается, поэтому копию ферм снять не вышло."; [ ! -f "$arg" ] || fail "Ничего не меняю."; fi
  elif [ -z "$arg" ]; then                                     # базы нет, а копии есть: её удалили вместе с фермами
    local last; last="$(ls "$dir/backups/"ferma-*.dump 2>/dev/null | sort | tail -n 1 || true)"
    if [ -n "$last" ]; then
      if ask "Базы с фермами на сервере нет, но есть копия: $(basename "$last"). Вернуть фермы из неё?"; then arg="$last"
      else warn "Игра начнётся с пустыми фермами. Вернуть их из копии можно так: bash ferma.sh \"$last\""; fi
    fi
  fi
  if [ -f "$arg" ] && [ "${farms:-0}" -gt 0 ]; then ask "На сервере уже есть фермы. Заменить их фермами из файла? Нынешние сохраню в папку backups." || fail "Ничего не меняю."; fi
  local ok="" new; copy=""; new="$(r rev-parse HEAD)"
  if build; then                                               # собираем, пока прежняя игра работает
    tidy; [ "$(room)" -ge 50 ] || ! alive || fail "На диске сервера почти нет места, осталось $(room) МБ, поэтому работающую игру не трогаю. Освободите место и запустите скрипт ещё раз."
    [ -z "$farms" ] || { quiet compose stop app || true; backup; }
    if [ -f "$arg" ]; then
      db_up || fail "База не запускается, поэтому ничего не меняю."
      load "$arg" || { quiet compose start app || true; fail "Файл с копией испорчен или сохранён не до конца, фермы из него не вернулись. На сервере всё осталось как было."; }
      say "Фермы из файла на месте."
    fi
    if start; then ok=1; else compose logs --tail 25 app 2>/dev/null || true; fi
  elif alive; then                                             # не собралось, а прежняя игра работает: её не трогаем
    [ -z "$old" ] || { quiet r reset --quiet --hard "$old" && settle; } || true
    fail "Новая версия не собралась, подробности выше. Игра продолжает работать на прежней: $(where)"
  fi
  if [ -z "$ok" ]; then
    if [ -n "$old" ] && [ "$old" != "$new" ]; then
      warn "Новая версия не запустилась, возвращаю прежнюю."
      if undo; then fail "В новой версии ошибка, подробности выше. Игра снова работает на прежней версии, фермы на месте: $(where)"; fi
    fi
    fail "Игра не запустилась и сейчас не работает, подробности выше. Фермы на месте${copy:+, копия: $copy}"
  fi
  r update-ref refs/ferma/good HEAD || true                    # эта версия точно работает: к ней и вернёмся, если следующая окажется плохой
  "${D[@]}" images ferma-app --format '{{.Tag}}' | grep -vxE "latest|<none>|$(version)" | while read -r i; do "${D[@]}" rmi "ferma-app:$i"; done >/dev/null 2>&1 || true
  "${D[@]}" image prune -f --filter label=app=ferma >/dev/null 2>&1 || true                                      # прежние сборки игры место не занимают
  "${D[@]}" builder prune -f --filter until=72h >/dev/null 2>&1 || true

  port="$(get PORT)"; port="${port##*:}"
  note; say "Готово! Версия от $(r log -1 --format=%cd --date=format:'%d.%m.%Y %H:%M')"
  if [ -n "$(get DOMAIN)" ]; then
    if open_https "$port"; then
      say "Игра открыта: https://$(get DOMAIN)"
      note "Не открывается? Разрешите порты 80 и 443 в панели хостинга. Вернуться на адрес с портом: bash ferma.sh http"; return
    fi
    warn "Адрес https://$(get DOMAIN) пока не работает. $(why_not) Потом запустите: bash ferma.sh $(get DOMAIN)${arg:+. А если это было имя файла, то такого файла здесь нет}"
    if [ "$(get PORT)" != "$port" ]; then put PORT "$port"; quiet compose up -d app || true; fi
    if [ -n "$arg" ] && [ ! -f "$arg" ]; then                  # домен указали только что, и он не заработал: не запоминаем, иначе каждый запуск ждал бы его зря
      quiet compose rm -sf https || true; put DOMAIN "$was"; [ -z "$was" ] || compose up -d https >/dev/null 2>&1 || true
      if [ -n "$web" ] && [ -z "$was" ]; then port="$web"; put PORT "$port"; quiet compose up -d app || true; fi               # игра снова на своём прежнем порту
    fi
  fi
  was="$(where)"; say "Игра открыта: $was"
  case "$(get PORT)" in 127.0.0.1:*) return;; esac
  [ "$was" = "http://$(inner):$port" ] || note "Из той же сети, где стоит сервер: http://$(inner):$port"
  note "Не открывается снаружи? Разрешите порт $port в панели хостинга."
  [ -n "$(get DOMAIN)" ] || note "По http пароли идут без шифрования. Есть домен? Включите https: bash ferma.sh ваш-домен.ru"
}
main "$@"; exit
