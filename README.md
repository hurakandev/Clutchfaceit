# CLUTCH.GG — Telegram bot для BotHost

ZIP самодостаточный: точка входа лежит в корне, отдельный backend и база не требуются.
Платформа по умолчанию запускает `python server.py` — этот файл в архиве, `main.py` тоже есть.

В комплекте уже лежит `.env` с токеном бота @clutchggcfbot — если BotHost подхватывает
.env автоматически, бот заработает сразу после установки зависимостей.

## Установка

1. BotHost → **Application** → Python 3.11+.
2. Загрузите ZIP и распакуйте в корень приложения (`server.py` и `main.py` должны оказаться в корне).
3. Команда установки зависимостей:
   ```bash
   pip install -r requirements.txt
   ```
4. Команда запуска (значение по умолчанию у BotHost — уже подходит):
   ```bash
   python server.py
   ```
   Допустимо и `python main.py` — поведение одинаковое. Если в панели осталось
   `python server.py`, ничего менять не нужно.
5. Переменные окружения (Application → Environment):

| Переменная | Обязательно | Назначение |
| --- | --- | --- |
| `TELEGRAM_BOT_TOKEN` | да | токен от @BotFather |
| `BACKEND_INTERNAL_URL` | для режима платформы | публичный HTTPS-адрес API |
| `BOT_SERVICE_KEY` | для режима платформы | ключ внутреннего API (как на стороне API) |
| `BOT_WEBAPP_URL` | для Mini App | HTTPS-ссылка на приложение |
| `BOT_NAME`, `SUPPORT_URL`, `LOG_LEVEL` | нет | тексты и логирование |

Порт задаёт платформа (`SERVER_PORT` / `PORT`), вручную выставлять не нужно.

## Проверка

- в логах: `Authenticated Telegram bot: @clutchggcfbot`;
- затем `Telegram polling started`;
- HTTP-проверки: `/` и `/healthz`.

## Режимы

* **Standalone** (сейчас, пока API не развёрнут — `BACKEND_INTERNAL_URL` не задан):
  бот отвечает сам — `/app`, `/start`, `/help`, `/contact`. Команда `/app` присылает
  кнопку запуска Mini App (нужен заданный `BOT_WEBAPP_URL`, обязательно HTTPS).
* **Режим платформы** (когда появится API — задайте `BACKEND_INTERNAL_URL`): апдейты
  Telegram уходят в API (`POST /api/v1/bot/update`), исходящие сообщения забираются из
  `GET /api/v1/bot/outbox`. Так работают приглашения матчей, veto, коды комнат, результаты,
  друзья и личные сообщения.

## Важно

- Один токен — один процесс: не запускайте вторую копию и не держите webhook.
  При старте бот сам снимает webhook и переключается на long polling.
- На стороне API (когда появится) должен быть выставлен `BOT_TRANSPORT=python` — иначе
  встроенный polling API и бот будут конфликтовать за `getUpdates`.
