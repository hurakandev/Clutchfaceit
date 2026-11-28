# Развёртывание бота на BotHost

Комплект собирается одной командой:

```powershell
npm run bot:bundle
```

Результат: `build/bothost/clutchgg-bot.zip` (и распакованная папка `build/bothost/clutchgg-bot/`).
Внутри: `server.py`, `main.py`, `requirements.txt`, `Procfile`, `.env.example`, `README.md`.
Секретов в архиве нет.

BotHost по умолчанию запускает `python server.py` — именно этот файл лежит в корне архива.
`main.py` содержит всю логику, `server.py` — тонкая обёртка, поведение одинаковое.

## Вариант A — бот работает транспортом платформы (рекомендуется)

Так бот получает приглашения матчей, veto, коды комнат, результаты, заявки в друзья и ЛС.

**На стороне API** (`C:\tgpoject\.env` на сервере платформы):

```ini
DEV_MODE=0
ADMIN_KEY=<сильный ключ>
UPLOAD_SECRET=<сильный ключ>
DB_DRIVER=mysql
DATABASE_URL="mysql://user:pass@127.0.0.1:3306/clutch_app"
BOT_TRANSPORT=python      # API не опрашивает Telegram, это делает бот
BOT_SERVICE_KEY=<общий ключ с ботом>
PORT=8787
```

API должен быть доступен боту по **публичному HTTPS**, например `https://api.clutch.gg`.

**На стороне BotHost** (Application → Environment):

| Переменная | Значение |
| --- | --- |
| `TELEGRAM_BOT_TOKEN` | токен от @BotFather |
| `BACKEND_INTERNAL_URL` | `https://api.clutch.gg` |
| `BOT_SERVICE_KEY` | тот же ключ, что на API |
| `BOT_WEBAPP_URL` | `https://clutch.gg` (адрес Mini App) |
| `SUPPORT_URL` | ссылка поддержки (необязательно) |
| `LOG_LEVEL` | `INFO` |

Команда установки: `pip install -r requirements.txt`
Команда запуска: `python server.py` (по умолчанию у BotHost) или `python main.py`.

Порт задаёт платформа (`SERVER_PORT` / `PORT`), вручную ничего выставлять не нужно.

## Вариант B — автономный бот

Без `BACKEND_INTERNAL_URL` бот отвечает сам: `/start`, `/help`, `/contact`, `/healthz`.
Полезно как быстрая проверка токена и хостинга.

## Порядок действий

1. `@BotFather` → `/newbot` (или `/token` для существующего) → скопируйте токен.
2. `npm run bot:bundle` локально.
3. BotHost → **Application** → Python 3.11+.
4. Загрузите ZIP и распакуйте в корень приложения — `main.py` должен лежать в корне.
5. Пропишите переменные окружения из таблицы выше.
6. Команды: установка `pip install -r requirements.txt`, запуск `python main.py`.
7. Запустите приложение и проверьте логи (см. ниже).

## Проверка

Успешный старт в логах:

```
INFO ... Integrated with backend: https://api.clutch.gg
INFO ... Authenticated Telegram bot: @clutchggcfbot
INFO ... Telegram polling started (integrated=True)
```

Проверки процесса: `GET /` → `{"service":"clutch-telegram-bot","status":"running","mode":"integrated"}`,
`GET /healthz` → `{"status":"ok"}`.

Затем в Telegram: **/start** боту. В приложении — «Подключить Telegram» (вход по 2-значному коду).

## Диагностика

| Симптом | Причина и решение |
| --- | --- |
| `can't open file '/app/server.py'` | в приложении нет точки входа: распакуйте ZIP так, чтобы `server.py` и `main.py` оказались в корне |
| `Authenticated Telegram bot` не появляется | токен неверный/отозван, либо у хостинга нет доступа в интернет |
| `mode: standalone` в `GET /` | не задан `BACKEND_INTERNAL_URL` |
| `Outbox polling failed` | API недоступен по указанному адресу или неверный `BOT_SERVICE_KEY` |
| `Conflict: terminated by other getUpdates request` | запущена вторая копия бота или на API остался `BOT_TRANSPORT=node`/`BOT_POLLING=1` |
| Бот отвечает, но матчи не приходят | на API `BOT_SERVICE_KEY` пустой (тогда работает только `DEV_MODE=1`) |

## Обновление версии

```powershell
npm run bot:bundle      # пересобрать ZIP после правок bot/main.py
```

Залейте новый ZIP в приложение BotHost и перезапустите его.

## Безопасность

- Токен храните только в панели BotHost (и в локальном `.env`, который в `.gitignore`).
- При утечке токена: `@BotFather` → `/revoke` → обновите переменную на API и в боте.
- `BOT_SERVICE_KEY` — отдельный секрет, не равен `ADMIN_KEY`.
- `DEV_MODE=0` в продакшене закрывает dev-вход и демо-эндпоинты; внутренний API бота
  остаётся доступен только по сервисному ключу.
