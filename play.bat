@echo off
rem Запуск игры: включает её и открывает в браузере. Нужен Docker Desktop.
chcp 65001 >nul
cd /d "%~dp0"
docker info >nul 2>&1 || (echo Сначала запустите Docker Desktop и подождите, пока он загрузится. Потом откройте этот файл ещё раз.& pause & exit /b 1)
echo Запускаю Любимую ферму. Первый раз это несколько минут, потом сразу.
rem --build: если код в папке обновился, соберётся новая версия. Без интернета сборка может не выйти, тогда включаем прошлую.
rem Без подписи со временем: если в папке ничего не менялось, работающая игра не перезапускается.
set BUILDX_NO_DEFAULT_ATTESTATIONS=1
docker compose up -d --build --wait || docker compose up -d --wait || (echo Игра не запустилась, причина написана выше.& pause & exit /b 1)
set PORT=8080
for /f "tokens=2 delims=:" %%p in ('docker compose port app 8080') do set PORT=%%p
start "" http://localhost:%PORT%
