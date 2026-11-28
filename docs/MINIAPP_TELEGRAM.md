# Запуск Mini App через Telegram-бота

Telegram открывает мини-приложения только по **HTTPS** с валидным сертификатом.
`http://localhost` в WebView не откроется, поэтому локально нужен HTTPS-туннель,
а в продакшене — домен с сертификатом.

## Как это устроено в проекте

| Механизм | Где реализовано |
| --- | --- |
| Кнопка Mini App рядом с полем ввода (`setChatMenuButton`) | `bot/main.py`, при старте, если `BOT_WEBAPP_URL` начинается с `https://` |
| Команда `/app` и `/diag` | обрабатывает сам бот (кнопка собирается из `BOT_WEBAPP_URL`) |
| Кнопка запуска в сообщении от платформы (`web_app`) | команда `/app` в API, кнопка `action: "open"` |
| Приём `initData` и автологин | `index.html` подключает SDK, `src/App.tsx` → `POST /api/v1/auth/telegram` (проверка HMAC) |
| Ссылка вида `t.me/<bot>/<short_name>` | BotFather → `/newapp` |

## Быстрый старт (локально, через туннель)

1. Поднимите платформу:

   ```powershell
   npm run dev:all
   ```

2. Во втором окне поднимите HTTPS-туннель на Vite (5173 — вместе с прокси `/api`):

   ```powershell
   # вариант A: cloudflared
   cloudflared tunnel --url http://localhost:5173
   # вариант B: ngrok
   ngrok http 5173
   ```

   Получите адрес вида `https://random-words.trycloudflare.com`.

3. Пропишите его в `.env` и перезапустите `npm run dev:all`:

   ```ini
   BOT_WEBAPP_URL=https://random-words.trycloudflare.com
   ```

   В логе бота появится `Кнопка Mini App настроена: https://...`.

4. В Telegram отправьте боту **`/app`** либо нажмите кнопку мини-приложения слева
   от поля ввода (она появилась после шага 3).

   `/app` обрабатывает сам бот, API для этого не нужен. Проверить состояние связи можно
   командой `/diag` — она покажет режим, backend, адрес Mini App и наличие токена.

5. Приложение откроется внутри Telegram и авторизуется автоматически: клиент берёт
   `window.Telegram.WebApp.initData` и отправляет его в API.

> Туннель на порт 5173 покрывает и API: Vite проксирует `/api` на `127.0.0.1:8787`.
> Поэтому Mini App и API оказываются на одном origin — это обязательное условие,
> SPA обращается к `/api/v1` относительным путём.

## Важно про токен на стороне API

Проверка `initData` (HMAC-SHA256) выполняется на API, значит **API тоже должен знать
`TELEGRAM_BOT_TOKEN`** — тот же, что у бота. При этом опрашивать Telegram API должен
только бот:

```ini
# .env на стороне API
TELEGRAM_BOT_TOKEN=<тот же токен>   # нужен только для проверки initData
BOT_TRANSPORT=python                # API не делает getUpdates, это делает бот
BOT_SERVICE_KEY=<общий секрет с ботом>
```

Если токена на API нет, `/auth/telegram` вернёт 401 «Не удалось проверить данные Telegram».

## Продакшен

1. Соберите статику: `npm run build` → папка `dist/`.
2. Отдайте её по HTTPS и проксируйте API на том же домене, например nginx:

   ```nginx
   server {
     listen 443 ssl;
     server_name clutch.gg;
     ssl_certificate     /etc/letsencrypt/live/clutch.gg/fullchain.pem;
     ssl_certificate_key /etc/letsencrypt/live/clutch.gg/privkey.pem;

     root /srv/clutch/dist;
     index index.html;

     location / {
       try_files $uri $uri/ /index.html;   # SPA
     }

     location /api/ {
       proxy_pass http://127.0.0.1:8787;
       proxy_set_header Host $host;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       proxy_set_header X-Forwarded-Proto $scheme;
       proxy_buffering off;                # для SSE /api/v1/events
     }
   }
   ```

   Для SSE-потока (`/api/v1/events`) обязательно `proxy_buffering off` и увеличенный
   `proxy_read_timeout`, иначе живые обновления буферизуются.

3. `.env` платформы: `DEV_MODE=0`, `BOT_WEBAPP_URL=https://clutch.gg`, `BOT_TRANSPORT=python`.
4. BotHost: `BOT_WEBAPP_URL=https://clutch.gg` (тогда бот сам настроит кнопку меню).
5. BotFather → `/newapp`: выберите бота, укажите `https://clutch.gg`, задайте
   short name (например `play`) — появится ссылка `t.me/clutchggcfbot/play`
   и кнопка «Launch app» в профиле бота.

## Частые ошибки

| Симптом | Причина |
| --- | --- |
| Кнопки Mini App нет рядом с полем ввода | `BOT_WEBAPP_URL` пуст или не начинается с `https://`; в логе бота будет строка про это |
| Команды `/app` нет в меню «/» | бот не перезапускался после обновления: команды публикуются при старте |
| Кнопка открывает браузер, а не Mini App | `BOT_WEBAPP_URL` не начинается с `https://` |
| В логе `… не начинается с https://` | то же: Telegram не принимает `web_app` по http |
| Белый экран в Telegram | домен не совпадает с указанным в BotFather `/newapp`, либо `try_files` не отдаёт SPA |
| Вход «Не удалось проверить данные Telegram» | на API не задан `TELEGRAM_BOT_TOKEN` или он отличается от токена бота |
| Живые обновления не приходят | nginx буферизует SSE: нужен `proxy_buffering off` |
| `Conflict: terminated by other getUpdates` | на API оставлен `BOT_TRANSPORT=node` при работающем боте |
