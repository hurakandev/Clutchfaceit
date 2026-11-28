# CLUTCH.GG — Telegram bot (transport)

Бот из архива `clutchggbot-main`, подключённый к платформе. Работает в двух режимах.

## Integrated (основной)

`BACKEND_INTERNAL_URL` задан — бот является транспортом платформы:

- входящие сообщения и нажатия inline-кнопок → `POST /api/v1/bot/update`;
- исходящие сообщения платформы забираются из `GET /api/v1/bot/outbox`
  и доставляются в Telegram, затем помечаются `POST /api/v1/bot/outbox/:id/sent`;
- авторизация внутреннего API — заголовок `x-service-key: $BOT_SERVICE_KEY`.

Так бот получает приглашения матчей, veto, коды комнат, результаты, заявки в друзья и ЛС.

## Standalone

Без `BACKEND_INTERNAL_URL` бот отвечает сам: `/start`, `/help`, `/contact`, `/healthz`, `/`.

## Запуск

```powershell
pip install -r bot/requirements.txt
$env:TELEGRAM_BOT_TOKEN="123:ABC"
$env:BACKEND_INTERNAL_URL="http://127.0.0.1:8787"
$env:BOT_SERVICE_KEY="change-me"
python bot/main.py
```

Вместе с платформой: `npm run dev:all` (поднимет API, веб и бота, если задан токен).
Только бот: `npm run bot`.

Порт по умолчанию `8000` (`BOT_PORT`, затем `SERVER_PORT`/`PORT`).

## Mini App

Запуск приложения из бота — `docs/MINIAPP_TELEGRAM.md`. Кратко:

- задайте `BOT_WEBAPP_URL=https://<домен>` (telegram открывает Mini App только по HTTPS);
- бот сам ставит кнопку мини-приложения рядом с полем ввода (`setChatMenuButton`);
- команда `/app` присылает кнопку запуска в чат;
- на стороне API должен быть тот же `TELEGRAM_BOT_TOKEN` — им проверяется `initData`.

## BotHost

```powershell
npm run bot:bundle        # build/bothost/clutchgg-bot.zip, main.py в корне
```

Пошагово: `docs/DEPLOY_BOTHOST.md`.

## Важно

- Один токен — один процесс. Встроенный long polling Node-сервера отключается
  автоматически (`BOT_TRANSPORT=python`), иначе Telegram вернёт `Conflict`.
- Бот сам снимает webhook при старте и публикует список команд.

## Docker

```bash
docker build -t clutch-bot bot/
docker run --env-file .env clutch-bot
```